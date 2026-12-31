#!/usr/bin/env python3
"""Synthetic non-executed host ELF proves only collection/relocation guards."""
import pathlib,subprocess,tempfile,shutil
from collect import elf_report,validate_elf,validate_relocation,runpaths,TERMUX_LIB

def reject(fn):
    try:fn()
    except AssertionError:return
    raise AssertionError('Expected verification failure')

with tempfile.TemporaryDirectory() as tmp:
    root=pathlib.Path(tmp);source=root/'fixture.c';source.write_text('int main(void){return 0;}\n')
    raw=root/'raw.elf';candidate=root/'candidate.elf'
    # Construct matching program interpreter and page alignment, not Android code.
    # Never execute this host fixture, which references an Android linker path.
    subprocess.run(['gcc','-fPIE','-pie','-Wl,-z,max-page-size=0x4000','-Wl,--dynamic-linker=/system/bin/linker64','-Wl,-rpath,'+TERMUX_LIB+':'+TERMUX_LIB,'-o',str(raw),str(source)],check=True)
    shutil.copy2(raw,candidate)
    subprocess.run(['patchelf','--page-size','16384','--set-rpath','$ORIGIN',str(candidate)],check=True)
    before,after=elf_report(raw),elf_report(candidate)
    assert runpaths(before)==[TERMUX_LIB+':'+TERMUX_LIB]
    validate_relocation(raw,candidate,before,after,'x86_64')
    reject(lambda:validate_relocation(raw,candidate,before,before,'x86_64'))
    reject(lambda:validate_elf(before,'aarch64'))
    reject(lambda:validate_elf(before.replace('0x4000','0x1000'),'x86_64'))
    damaged=root/'damaged';data=bytearray(candidate.read_bytes());data[0x2000]^=1;damaged.write_bytes(data)
    reject(lambda:validate_relocation(raw,damaged,before,after,'x86_64'))
    print('PASS in-place ELF relocation fixture and wrong-path/ABI/alignment/header rejections (not an Android runtime test).')
