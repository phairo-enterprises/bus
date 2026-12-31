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
# Configure must actually honor the explicit Blocking/UFS list before compiling.
# Fail early if upstream discovery silently repopulates unsupported modules.
replace('termux_step_post_massage() {','termux_step_post_configure() {\n\tlocal log="$TERMUX_PKG_BUILDDIR/config.log"\n\tgrep -Eq \'^configure:[0-9]+: DiskIO modules built: Blocking[[:space:]]*$\' "$log" || termux_error_exit "Squid did not select only Blocking DiskIO"\n\tgrep -Eq \'^configure:[0-9]+: IO Modules built:[[:space:]]+Blocking[[:space:]]*$\' "$log" || termux_error_exit "Unexpected compiled DiskIO modules"\n\tgrep -Eq \'^configure:[0-9]+: Store modules built: ufs[[:space:]]*$\' "$log" || termux_error_exit "Squid did not select only UFS storage"\n}\n\ntermux_step_post_massage() {')
recipe.write_text(text,encoding="utf-8",newline="\n")
patch=root/"packages/squid/posix-shm-support.patch"
assert patch.is_file() and patch.parent==recipe.parent
patch.unlink()
# Squid 7.8 resets explicit module candidates during auto-discovery.
# Scope the source patch to the two exact configure calls, preserving the
# upstream omitted-option/default path. The official tag tarball is pinned.
selection_patch=recipe.parent/"max-explicit-modules.patch"
assert not selection_patch.exists()
selection_patch.write_text((Path(__file__).parent/"max-explicit-modules.patch").read_text(),encoding="utf-8",newline="\n")
toolchain=root/"scripts/build/toolchain/termux_setup_toolchain_30.sh"
s=toolchain.read_text()
line='\t\tLDFLAGS+=" -Wl,-rpath=$TERMUX__PREFIX__LIB_DIR"\n'
assert s.count(line)==1
toolchain.write_text(s.replace(line,""),encoding="utf-8",newline="\n")
# The actual retained ARM64/x86_64 build stopped at libandroid-support.so.
# Pinned Termux recipe links this shared object without an explicit SONAME;
# modern Bionic does not permit relying on the old basename fallback.
# Fix the source link, not the collector's exact SONAME requirement.
support=root/"packages/libandroid-support/build.sh"
assert subprocess.check_output(["git","-C",str(root),"hash-object",str(support)],text=True).strip()=="71f45beabeb021f21ec172b0db002ae0aa926542"
support_text=support.read_text()
old='\t$CC $LDFLAGS -shared -o ../libandroid-support.so *.o\n'
new='\t$CC $LDFLAGS -shared -Wl,-soname,libandroid-support.so -o ../libandroid-support.so *.o\n'
assert support_text.count(old)==1
support.write_text(support_text.replace(old,new),encoding="utf-8",newline="\n")
diff=subprocess.check_output(["git","-C",str(root),"diff","--name-only"],text=True).splitlines()
assert set(diff)=={"packages/squid/build.sh","packages/squid/posix-shm-support.patch","scripts/build/toolchain/termux_setup_toolchain_30.sh","packages/libandroid-support/build.sh"}
subprocess.run(["git","-C",str(root),"diff","--check"],check=True)
print("Pinned Squid 7.8 + explicit Blocking/UFS selection experiment; four tracked paths and one new exact source patch; explicit libandroid-support SONAME.")
