#!/usr/bin/env python3
"""Retain actual Squid cross-build packages and verify ELF properties."""
import pathlib,subprocess,sys,hashlib,json,re,shutil
src,out,arch=pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]),sys.argv[3]
out.mkdir(parents=True,exist_ok=True)
pkgs=sorted(src.glob("*.deb"))
assert pkgs,"No native packages produced"
squid=[p for p in pkgs if p.name.startswith("squid_")]
assert len(squid)==1,"Expected exactly one Squid package"
extract=out/"extract"
extract.mkdir()
for p in pkgs: subprocess.run(["dpkg-deb","-x",str(p),str(extract)],check=True)
executables=list(extract.glob("**/bin/squid"));assert len(executables)==1,"Squid ELF missing or ambiguous"
binary=executables[0]
report=subprocess.check_output(["readelf","-W","-h","-l","-d",str(binary)],text=True)
(out/"squid-readelf.txt").write_text(report)
assert "DYN (Position-Independent Executable file)" in report or "DYN (Shared object file)" in report,"ELF must be PIE"
assert ("AArch64" if arch=="aarch64" else "Advanced Micro Devices X86-64") in report,"Wrong ELF target ABI"
assert not re.search(r'\((?:RUNPATH|RPATH)\).*?/data/data/com\.termux',report),"Residual absolute Termux runtime library path"
assert not re.search(r'GNU_STACK[^\n]*RWE',report),"Executable stack"
loads=[line for line in report.splitlines() if line.strip().startswith("LOAD ")]
assert loads and all(int(line.split()[-1],16)>=0x4000 for line in loads),"16KB ELF load alignment absent"
# Keep the complete source-built package graph for later exact dependency closure.
packages=out/"packages";packages.mkdir()
for p in pkgs:shutil.copy2(p,packages/p.name)
shutil.copy2(binary,out/"libmaxsquid.so")
manifest=[{"name":p.name,"bytes":p.stat().st_size,"sha256":hashlib.sha256(p.read_bytes()).hexdigest()} for p in sorted(packages.iterdir())]
(out/"package-hashes.json").write_text(json.dumps(manifest,indent=2)+"\n")
print("Built native Squid ELF and source-built package graph:",arch,len(manifest),"packages")
