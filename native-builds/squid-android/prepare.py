#!/usr/bin/env python3
"""Review-only Android Squid cross-build. Exact pinned source; no APK or signing."""
from pathlib import Path
import subprocess,sys
root=Path(sys.argv[1]).resolve()
pin="cf263f833188fc7421eded4149fee617c0aad55b"
assert subprocess.check_output(["git","-C",str(root),"rev-parse","HEAD"],text=True).strip()==pin
recipe=root/"packages/squid/build.sh"
assert subprocess.check_output(["git","-C",str(root),"hash-object",str(recipe)],text=True).strip()=="90dd81b45aaadef825eb4c6f99d65f2646bfa4c5"
text=recipe.read_text()
def replace(a,b):
    global text
    assert text.count(a)==1,a
    text=text.replace(a,b)
replace("ac_cv_search_shm_open=\n","ac_cv_search_shm_open=no\n")
replace("--enable-auth\n--enable-auth-basic\n--enable-auth-digest\n--enable-auth-negotiate\n--enable-auth-ntlm\n","--disable-auth\n")
replace("--enable-linux-netfilter\n","--disable-linux-netfilter\n")
replace("--enable-snmp\n","--disable-snmp\n")
replace('--enable-removal-policies="lru,heap"\n','--enable-removal-policies=lru\n')
replace("--disable-disk-io\n--disable-storeio\n","--enable-disk-io=Blocking\n--enable-storeio=ufs\n--disable-icmp\n--disable-unlinkd\n--disable-icap-client\n--disable-ecap\n--disable-htcp\n--disable-wccp\n--disable-wccpv2\n--disable-shared\n--enable-static\n")
replace('TERMUX_PKG_VERSION="7.8"\n','TERMUX_PKG_VERSION="7.8"\nTERMUX_PKG_API_LEVEL=29\n')
recipe.write_text(text,encoding="utf-8",newline="\n")
patch=root/"packages/squid/posix-shm-support.patch"
assert patch.is_file() and patch.parent==recipe.parent
patch.unlink()
toolchain=root/"scripts/build/toolchain/termux_setup_toolchain_30.sh"
s=toolchain.read_text()
line='\t\tLDFLAGS+=" -Wl,-rpath=$TERMUX__PREFIX__LIB_DIR"\n'
assert s.count(line)==1
toolchain.write_text(s.replace(line,""),encoding="utf-8",newline="\n")
diff=subprocess.check_output(["git","-C",str(root),"diff","--name-only"],text=True).splitlines()
assert set(diff)=={"packages/squid/build.sh","packages/squid/posix-shm-support.patch","scripts/build/toolchain/termux_setup_toolchain_30.sh"}
subprocess.run(["git","-C",str(root),"diff","--check"],check=True)
print("Pinned SqUID 7.8 + Blocking/UFS build experiment, exact three upstream paths patched.")
