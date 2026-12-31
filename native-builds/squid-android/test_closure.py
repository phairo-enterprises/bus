#!/usr/bin/env python3
"""Synthetic non-executed ELF graph and temporary package-shaped directories."""
import pathlib,subprocess,tempfile,shutil
from collect import PACKAGE_PREFIX,resolve_closure,validate_elf,elf_report

def go(args):subprocess.run(args,check=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
def reject(fn,substr):
    try:fn()
    except AssertionError as e:assert substr in str(e),str(e);return
    raise AssertionError("Expected rejection: "+substr)
with tempfile.TemporaryDirectory() as tmp:
    base=pathlib.Path(tmp)
    roots={name:base/name for name in ("squid.deb","middle.deb","leaf.deb","duplicate.deb","other.deb")}
    for root in roots.values():(root/PACKAGE_PREFIX/"lib").mkdir(parents=True)
    def lib(name):return roots[name]/PACKAGE_PREFIX/"lib"
    src=base/"fixture.c"
    src.write_text("int leaf(void){return 1;}\n")
    leaf=lib("leaf.deb")/"libfixtureleaf.so.1"
    go(["gcc","-shared","-fPIC","-nostdlib","-Wl,-z,max-page-size=0x4000","-Wl,-soname,libfixtureleaf.so.1","-o",str(leaf),str(src)])
    src.write_text("extern int leaf(void); int middle(void){return leaf();}\n")
    middle=lib("middle.deb")/"libfixturemid.so"
    go(["gcc","-shared","-fPIC","-nostdlib","-Wl,-z,max-page-size=0x4000","-Wl,-soname,libfixturemid.so","-o",str(middle),str(src),str(leaf)])
    # Executable is NEVER run; fabricated interpreter marks distinct PIE test.
    src.write_text("extern int middle(void); void _start(void){middle();}\n")
    executable=roots["squid.deb"]/PACKAGE_PREFIX/"bin/squid";executable.parent.mkdir()
    go(["gcc","-fPIE","-pie","-nostdlib","-Wl,-z,max-page-size=0x4000","-Wl,--dynamic-linker=/system/bin/linker64","-Wl,-rpath-link,"+str(leaf.parent),"-o",str(executable),str(src),str(middle)])
    selected,edges,system=resolve_closure(executable,"squid.deb",roots["squid.deb"],roots,"x86_64")
    assert set(selected)=={"libmaxsquid.so","libfixturemid.so","libfixtureleaf.so.1"} and not system
    assert edges["libmaxsquid.so"]==["libfixturemid.so"] and edges["libfixturemid.so"]==["libfixtureleaf.so.1"] and not edges["libfixtureleaf.so.1"]
    assert {item[0] for item in selected.values()}=={"squid.deb","middle.deb","leaf.deb"}
    reject(lambda:resolve_closure(executable,"squid.deb",roots["squid.deb"],roots,"aarch64"),"Wrong ELF target ABI")
    reject(lambda:validate_elf(elf_report(middle).replace("0x4000","0x1000"),"x86_64",False),"16KB")
    report=elf_report(executable)
    # The GNU display suffix is not the Android executable property.
    validate_elf(report.replace("DYN (Position-Independent Executable file)","DYN (Shared object file)"),"x86_64")
    reject(lambda:validate_elf(elf_report(middle),"x86_64"),"Not an Android native executable")
    reject(lambda:validate_elf(report.replace("/system/bin/linker64","/wrong/interpreter"),"x86_64"),"Not an Android native executable")
    reject(lambda:validate_elf(__import__('re').sub(r'Entry point address:\s+0x[0-9a-fA-F]+','Entry point address: 0x0',report),"x86_64"),"Executable entry point")
    reject(lambda:validate_elf(report.replace("DYN (Position-Independent Executable file)","EXEC (Executable file)"),"x86_64"),"ET_DYN")
    duplicate=lib("duplicate.deb")/leaf.name;shutil.copy2(leaf,duplicate)
    reject(lambda:resolve_closure(executable,"squid.deb",roots["squid.deb"],roots,"x86_64"),"Missing or ambiguous")
    duplicate.unlink()
    # Verify exact rejected provider bytes remain available. Link without
    # SONAME while retaining the existing requesting DT_NEEDED filename.
    src.write_text("int leaf(void){return 1;}\n")
    go(["gcc","-shared","-fPIC","-nostdlib","-Wl,-z,max-page-size=0x4000","-o",str(leaf),str(src)])
    retained={}
    reject(lambda:resolve_closure(executable,"squid.deb",roots["squid.deb"],roots,"x86_64",lambda name,pkg,path:retained.update({name:(pkg,path.read_bytes())})),"SONAME differs")
    assert retained[leaf.name]==("leaf.deb",leaf.read_bytes())
    # Rebuild with explicit SONAME and verify same strict collector accepts.
    go(["gcc","-shared","-fPIC","-nostdlib","-Wl,-z,max-page-size=0x4000","-Wl,-soname,"+leaf.name,"-o",str(leaf),str(src)])
    assert leaf.name in resolve_closure(executable,"squid.deb",roots["squid.deb"],roots,"x86_64")[0]
    leaf.unlink()
    reject(lambda:resolve_closure(executable,"squid.deb",roots["squid.deb"],roots,"x86_64"),"Missing or ambiguous")
    leaf.symlink_to(middle)
    reject(lambda:resolve_closure(executable,"squid.deb",roots["squid.deb"],roots,"x86_64"),"escapes")
    print("PASS non-executed synthetic ELF recursive closure, exact providers, wrong ABI/alignment, ambiguity, missing dependency, and escaped symlink")
