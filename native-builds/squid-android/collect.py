#!/usr/bin/env python3
"""Retain unmodified source-built packages, then review a relocated Squid ELF."""
import pathlib,subprocess,sys,hashlib,json,re,shutil

TERMUX_LIB="/data/data/com.termux/files/usr/lib"

def digest(p):
    h=hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""):h.update(chunk)
    return {"name":p.name,"bytes":p.stat().st_size,"sha256":h.hexdigest()}

def elf_report(binary):
    return subprocess.check_output(["readelf","-W","-h","-l","-d",str(binary)],text=True)

def needed(report):
    return re.findall(r'\(NEEDED\).*?\[([^\]]+)\]',report)

def runpaths(report):
    return re.findall(r'\((?:RUNPATH|RPATH)\).*?\[([^\]]*)\]',report)

def validate_elf(report,arch,executable=True):
    # Android's Bionic main-executable check uses ELF e_type == ET_DYN.
    # GNU readelf's human suffix may say Shared object file when DF_1_PIE
    # is absent. Independently require the interpreter and a file-backed
    # executable entry point, rather than accepting that display string alone.
    assert re.search(r'^\s*Type:\s+DYN\b',report,re.M),"ELF must be ET_DYN"
    machine="AArch64" if arch=="aarch64" else "Advanced Micro Devices X86-64"
    assert re.search(r'^\s*Machine:\s+'+re.escape(machine)+r'\s*$',report,re.M),"Wrong ELF target ABI"
    assert re.search(r'^\s*Class:\s+ELF64\s*$',report,re.M),"Wrong ELF class"
    assert re.search(r'^\s*Data:\s+2.s complement, little endian\s*$',report,re.M),"Wrong ELF byte order"
    interpreters=re.findall(r'\[Requesting program interpreter: ([^\]]+)\]',report)
    interp_headers=re.findall(r'^\s*INTERP\s+',report,re.M)
    if executable:
        assert interpreters==["/system/bin/linker64"] and len(interp_headers)==1,"Not an Android native executable"
        assert not re.search(r'\(SONAME\)',report),"Executable must not declare a shared dependency SONAME"
    else:
        assert not interpreters and not interp_headers,"Dependency must be shared object without interpreter"
    stack=[line.split() for line in report.splitlines() if line.strip().startswith("GNU_STACK ")]
    assert not any('E' in ''.join(row[6:-1]) for row in stack),"Executable stack"
    loads=[line.split() for line in report.splitlines() if line.strip().startswith("LOAD ")]
    def valid_load(row):
        off,addr,_,file_size,mem_size=map(lambda x:int(x,16),row[1:6]);align=int(row[-1],16)
        flags=''.join(row[6:-1]);return align>=0x4000 and align&(align-1)==0 and (off-addr)%align==0 and file_size<=mem_size and not ('W' in flags and 'E' in flags)
    assert loads and all(valid_load(row) for row in loads),"16KB ELF LOAD alignment/congruence or segment flags invalid"
    if executable:
        match=re.search(r'^\s*Entry point address:\s+(0x[0-9a-fA-F]+)\s*$',report,re.M)
        assert match,"Executable entry point missing"
        entry=int(match.group(1),16)
        assert entry>0 and sum('E' in ''.join(row[6:-1]) and int(row[2],16)<=entry<int(row[2],16)+int(row[4],16) for row in loads)==1,"Executable entry point is not in exactly one file-backed executable LOAD"
    assert not re.search(r'\(TEXTREL\)|\(FLAGS\).*\bTEXTREL\b',report),"Text relocations are not permitted"
    assert all(re.fullmatch(r"[A-Za-z0-9_+.-]+\.so(?:\.[A-Za-z0-9_+.-]+)?",value) for value in needed(report)),"Malformed DT_NEEDED library"
    return loads

def dynamic_string_extent(binary):
    sections=subprocess.check_output(["readelf","-W","-S",str(binary)],text=True)
    # SHT_STRTAB section address, file offset and size from actual ELF report.
    rows=re.findall(r'^\s*\[\s*\d+\]\s+\.dynstr\s+STRTAB\s+[0-9a-fA-F]+\s+([0-9a-fA-F]+)\s+([0-9a-fA-F]+)\b',sections,re.M)
    assert len(rows)==1,"Expected exactly one dynamic string table"
    start,size=map(lambda x:int(x,16),rows[0]);assert size>0
    return start,start+size

def validate_relocation(raw,relocated,before,after,arch,executable=True):
    # Do not accept a structural rewrite or relaxed security property. In this
    # case the only required edit is replacing an existing longer string with
    # $ORIGIN. Keep program headers and every byte outside .dynstr identical.
    assert validate_elf(before,arch,executable)==validate_elf(after,arch,executable),"Relocation changed the program LOAD table"
    assert needed(before)==needed(after),"Relocation changed DT_NEEDED entries"
    tags=lambda report:[line for line in report.splitlines() if not re.search(r'\((?:RUNPATH|RPATH)\)',line)]
    assert tags(before)==tags(after),"Relocation changed ELF metadata beyond runtime path"
    assert runpaths(after)==["$ORIGIN"],"Relocated runtime path not exactly $ORIGIN"
    old=runpaths(before)
    assert len(old)==1 and all(x==TERMUX_LIB for x in old[0].split(":")) and len(old[0])>len("$ORIGIN"),"Unexpected source RUNPATH"
    assert "(RUNPATH)" in before and "(RPATH)" not in before,"Only known RUNPATH may be relocated"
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

# Public Android NDK system libraries only. Do not assume arbitrary unresolved
# names are Bionic. A produced package of the exact requested name takes
# precedence except for core Bionic, whose local replacement is rejected.
SYSTEM_LIBS=frozenset(("libc.so","libm.so","libdl.so","liblog.so","libandroid.so","libz.so"))
CORE_BIONIC=frozenset(("libc.so","libm.so","libdl.so"))
PACKAGE_PREFIX=pathlib.Path("data/data/com.termux/files/usr")
def checked_file(path,root):
    resolved=path.resolve(strict=True)
    assert resolved.is_relative_to(root.resolve()) and resolved.is_file(),"Package member escapes or is not a file"
    return resolved
def provider_index(roots):
    index={}
    for package,root in roots.items():
        lib=root/PACKAGE_PREFIX/"lib"
        if not lib.is_dir():continue
        assert lib.resolve().is_relative_to(root.resolve()),"Package library root escapes"
        for entry in sorted(lib.iterdir()):
            if re.fullmatch(r"[A-Za-z0-9_+.-]+\.so(?:\.[A-Za-z0-9_+.-]+)?",entry.name):
                index.setdefault(entry.name,[]).append((package,root,entry))
    return index

def resolve_closure(executable,root_package,root_dir,roots,arch,retain=lambda *args:None):
    index=provider_index(roots)
    selected={"libmaxsquid.so":(root_package,checked_file(executable,root_dir),elf_report(executable))}
    queue=["libmaxsquid.so"];system=set();edges={}
    while queue:
        name=queue.pop(0)
        package,path,report=selected[name]
        validate_elf(report,arch,name=="libmaxsquid.so")
        deps=needed(report);edges[name]=deps
        for dep in deps:
            matches=index.get(dep,[])
            if dep in CORE_BIONIC:
                assert not matches,"Core Bionic library must not be replaced"
                system.add(dep);continue
            if not matches and dep in SYSTEM_LIBS:system.add(dep);continue
            assert len(matches)==1,"Missing or ambiguous exact dependency: "+dep
            pkg,r,entry=matches[0];target=checked_file(entry,r)
            if dep in selected:
                assert selected[dep][0]==pkg and selected[dep][1]==target,"Conflicting dependency provider"
                continue
            # Retain even the failing exact candidate before asking readelf
            # or checking SONAME. A rejected provider must remain inspectable.
            retain(dep,pkg,target)
            dep_report=elf_report(target)
            soname=re.findall(r'\(SONAME\).*?\[([^\]]+)\]',dep_report)
            assert soname==[dep],"Dependency SONAME differs from exact requested filename: "+dep
            selected[dep]=(pkg,target,dep_report);queue.append(dep)
    return selected,edges,system

def main(src,out,arch):
    assert arch in ('aarch64','x86_64')
    assert __debug__,"Validation requires Python assertions"
    out.mkdir(parents=True,exist_ok=True)
    pkgs=sorted(src.glob("*.deb"));assert pkgs,"No native packages produced"
    # Hash every produced package even if extraction or closure validation fails.
    (out/"package-hashes.json").write_text(json.dumps([digest(p) for p in pkgs],indent=2)+"\n")
    squid=[p for p in pkgs if p.name.startswith("squid_")];assert len(squid)==1,"Expected exactly one Squid package"
    extract=out/"extract";extract.mkdir()
    roots={}
    for i,p in enumerate(pkgs):
        root=extract/str(i);root.mkdir()
        subprocess.run(["dpkg-deb","-x",str(p),str(root)],check=True)
        roots[p]=root
    squid_pkg=squid[0];root=roots[squid_pkg]
    executable=root/PACKAGE_PREFIX/"bin/squid"
    # Preserve the original executable and its package first, even if closure fails.
    raw_dir=out/"runtime-raw";raw_dir.mkdir()
    selected_dir=out/"selected-packages";selected_dir.mkdir()
    raw=raw_dir/"libmaxsquid.so";shutil.copy2(checked_file(executable,root),raw)
    shutil.copy2(squid_pkg,selected_dir/squid_pkg.name)
    before=elf_report(raw);(out/"squid-readelf.txt").write_text(before)
    (out/"squid-raw-hash.json").write_text(json.dumps(digest(raw),indent=2)+"\n")
    # Retain each real discovered library/provider before validating its full
    # transitive closure. An interrupted/failed run does not falsely claim
    # closure, but leaves the actual candidate bytes for inspection.
    def retain(name,pkg,path):
        shutil.copy2(path,raw_dir/name)
        if not (selected_dir/pkg.name).exists():shutil.copy2(pkg,selected_dir/pkg.name)
    selected,edges,system=resolve_closure(executable,squid_pkg,root,roots,arch,retain)
    closure={"status":"exact recursive DT_NEEDED structural closure; not Android runtime or dlopen proof",
        "architecture":arch,"edges":edges,"systemAllowlistUsed":sorted(system),
        "raw":[dict(digest(raw_dir/name),package=pkg.name,source=str(path.relative_to(roots[pkg]))) for name,(pkg,path,report) in sorted(selected.items())],
        "selectedPackages":[digest(p) for p in sorted(selected_dir.iterdir())]}
    (out/"runtime-closure.json").write_text(json.dumps(closure,indent=2)+"\n")
    tool=subprocess.check_output(["patchelf","--version"],text=True).strip()
    (out/"patchelf-version.txt").write_text(tool+"\n")
    ready_dir=out/"runtime-relocated";ready_dir.mkdir()
    receipts=[]
    for name,(pkg,path,report) in sorted(selected.items()):
        raw=raw_dir/name;candidate=ready_dir/name;paths=runpaths(report)
        assert not paths or (paths==["$ORIGIN"] and "(RUNPATH)" in report and "(RPATH)" not in report) or (len(paths)==1 and all(x==TERMUX_LIB for x in paths[0].split(":")) and "(RUNPATH)" in report and "(RPATH)" not in report),"Unknown runtime path: "+name
        # Work in non-uploaded temporary location until validated.
        work=extract/("candidate-"+name);shutil.copy2(raw,work)
        if paths and paths!=["$ORIGIN"]:
            subprocess.run(["patchelf","--page-size","16384","--set-rpath","$ORIGIN",str(work)],check=True)
            after=elf_report(work)
            validate_relocation(raw,work,report,after,arch,name=="libmaxsquid.so")
        else:
            after=elf_report(work);assert digest(raw)["sha256"]==digest(work)["sha256"],"Unchanged dependency altered"
            validate_elf(after,arch,name=="libmaxsquid.so")
        shutil.copy2(work,candidate)
        receipts.append({"raw":digest(raw),"candidate":digest(candidate),"rawRunpath":paths,"relocatedRunpath":runpaths(after),"needed":needed(after)})
        if name=="libmaxsquid.so":(out/"squid-relocated-readelf.txt").write_text(after)
    (out/"squid-relocation.json").write_text(json.dumps({"files":receipts,"tool":tool,"status":"structural dependency closure only; device load/cache/dlopen unverified"},indent=2)+"\n")
    print("Built and structurally reviewed dependency closure:",arch,len(selected),"ELF files",len(list(selected_dir.iterdir())),"provider packages of",len(pkgs))
if __name__=='__main__':main(pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]),sys.argv[3])
