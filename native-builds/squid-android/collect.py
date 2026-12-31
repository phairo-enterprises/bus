#!/usr/bin/env python3
"""Retain unmodified source-built packages, then review a relocated Squid ELF."""
import pathlib,subprocess,sys,hashlib,json,re,shutil

TERMUX_LIB="/data/data/com.termux/files/usr/lib"

def digest(p):
    return {"name":p.name,"bytes":p.stat().st_size,"sha256":hashlib.sha256(p.read_bytes()).hexdigest()}

def elf_report(binary):
    return subprocess.check_output(["readelf","-W","-h","-l","-d",str(binary)],text=True)

def needed(report):
    return re.findall(r'\(NEEDED\).*?\[([^\]]+)\]',report)

def runpaths(report):
    return re.findall(r'\((?:RUNPATH|RPATH)\).*?\[([^\]]*)\]',report)

def validate_elf(report,arch):
    assert "DYN (Position-Independent Executable file)" in report or "DYN (Shared object file)" in report,"ELF must be PIE"
    assert ("AArch64" if arch=="aarch64" else "Advanced Micro Devices X86-64") in report,"Wrong ELF target ABI"
    assert "[Requesting program interpreter: /system/bin/linker64]" in report,"Not an Android native executable"
    assert not re.search(r'GNU_STACK[^\n]*RWE',report),"Executable stack"
    loads=[line.split() for line in report.splitlines() if line.strip().startswith("LOAD ")]
    assert loads and all(int(row[-1],16)>=0x4000 and (int(row[1],16)-int(row[2],16))%int(row[-1],16)==0 for row in loads),"16KB ELF LOAD alignment/congruence absent"
    assert all('/' not in value for value in needed(report)),"Absolute DT_NEEDED library"
    return loads

def dynamic_string_extent(binary):
    sections=subprocess.check_output(["readelf","-W","-S",str(binary)],text=True)
    # SHT_STRTAB section address, file offset and size from actual ELF report.
    rows=re.findall(r'^\s*\[\s*\d+\]\s+\.dynstr\s+STRTAB\s+[0-9a-fA-F]+\s+([0-9a-fA-F]+)\s+([0-9a-fA-F]+)\b',sections,re.M)
    assert len(rows)==1,"Expected exactly one dynamic string table"
    start,size=map(lambda x:int(x,16),rows[0]);assert size>0
    return start,start+size

def validate_relocation(raw,relocated,before,after,arch):
    # Do not accept a structural rewrite or relaxed security property. In this
    # case the only required edit is replacing an existing longer string with
    # $ORIGIN. Keep program headers and every byte outside .dynstr identical.
    assert validate_elf(before,arch)==validate_elf(after,arch),"Relocation changed the program LOAD table"
    assert needed(before)==needed(after),"Relocation changed DT_NEEDED entries"
    tags=lambda report:[line for line in report.splitlines() if not re.search(r'\((?:RUNPATH|RPATH)\)',line)]
    assert tags(before)==tags(after),"Relocation changed ELF metadata beyond runtime path"
    assert runpaths(after)==["$ORIGIN"],"Relocated runtime path not exactly $ORIGIN"
    a,b=raw.read_bytes(),relocated.read_bytes()
    start,end=dynamic_string_extent(raw)
    assert dynamic_string_extent(relocated)==(start,end),"Relocation moved dynamic string table"
    assert end<=len(a)==len(b) and a[:start]==b[:start] and a[end:]==b[end:],"Relocation changed bytes outside existing dynamic strings"
    # Preserve all dynamic symbols and their fields, not only shared libraries.
    def symbols(f):return subprocess.check_output(["readelf","-W","--dyn-syms",str(f)],text=True)
    assert symbols(raw)==symbols(relocated),"Relocation changed dynamic symbols"
    def versions(f):return subprocess.check_output(["readelf","-W","--version-info",str(f)],text=True)
    assert versions(raw)==versions(relocated),"Relocation changed ELF symbol-version metadata"
    assert not re.search(r'\((?:RUNPATH|RPATH)\).*?/data/data/com\.termux',after),"Residual absolute Termux runtime library path"

def main(src,out,arch):
    assert arch in ('aarch64','x86_64')
    out.mkdir(parents=True,exist_ok=True)
    pkgs=sorted(src.glob("*.deb"));assert pkgs,"No native packages produced"
    # Preserve raw artifacts BEFORE validation. A later relocation or ABI failure
    # must not erase the expensive source-built graph and original executable.
    packages=out/"packages";packages.mkdir()
    for p in pkgs:shutil.copy2(p,packages/p.name)
    (out/"package-hashes.json").write_text(json.dumps([digest(p) for p in sorted(packages.iterdir())],indent=2)+"\n")
    squid=[p for p in pkgs if p.name.startswith("squid_")];assert len(squid)==1,"Expected exactly one Squid package"
    extract=out/"extract";extract.mkdir()
    for p in pkgs: subprocess.run(["dpkg-deb","-x",str(p),str(extract)],check=True)
    executables=list(extract.glob("**/bin/squid"));assert len(executables)==1,"Squid ELF missing or ambiguous"
    raw=out/"squid-raw.elf";shutil.copy2(executables[0],raw)
    before=elf_report(raw);(out/"squid-readelf.txt").write_text(before)
    (out/"squid-raw-hash.json").write_text(json.dumps(digest(raw),indent=2)+"\n")
    validate_elf(before,arch)
    paths=runpaths(before)
    assert len(paths)==1 and paths[0] and all(p==TERMUX_LIB for p in paths[0].split(':')),"Unexpected raw runtime library path; preserve for review"
    # Relocate exactly this known Termux RUNPATH; never touch the original .deb
    # or raw ELF. No dynamic dependency names are rewritten in this review step.
    tool=subprocess.check_output(["patchelf","--version"],text=True).strip()
    (out/"patchelf-version.txt").write_text(tool+"\n")
    candidate=out/"squid-relocation-candidate.elf";shutil.copy2(raw,candidate)
    subprocess.run(["patchelf","--page-size","16384","--set-rpath","$ORIGIN",str(candidate)],check=True)
    after=elf_report(candidate);(out/"squid-relocated-readelf.txt").write_text(after)
    validate_relocation(raw,candidate,before,after,arch)
    ready=out/"libmaxsquid.so";shutil.copy2(candidate,ready)
    receipt={"raw":digest(raw),"candidate":digest(ready),"rawRunpath":paths,"relocatedRunpath":runpaths(after),"needed":needed(after),"tool":tool,"status":"relocated-executable-only; dependency closure/runtime/cache unverified"}
    (out/"squid-relocation.json").write_text(json.dumps(receipt,indent=2)+"\n")
    print("Built and structurally reviewed relocated Squid ELF; raw source-built package graph retained:",arch,len(pkgs),"packages")

if __name__=='__main__':main(pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]),sys.argv[3])
