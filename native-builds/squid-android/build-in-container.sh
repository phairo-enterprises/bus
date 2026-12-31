#!/usr/bin/env bash
# Review-only. Upstream source, build graph and initialization stay unchanged.
set -euo pipefail
export TERMUX_TOPDIR=/work
base="${NDK:-$HOME/lib/android-ndk-r30}/toolchains/llvm/prebuilt/linux-x86_64"
[[ -d "$base/sysroot" && -x "$base/bin/clang" ]]
# Three independent writable copies plus a minimum build-output allowance. The
# ordinary upstream mountpoint check succeeds without FUSE or extra privileges.
need_kib=$(du -sk "$base" | cut -f1)
free_kib=$(df -Pk /work | awk 'NR==2 {print $4}')
printf 'Pinned NDK source=%s sizeKiB=%s freeKiB=%s\n' "$base" "$need_kib" "$free_kib"
(( free_kib >= 3 * need_kib + 3 * 1024 * 1024 )) || { echo 'Insufficient space for three complete NDK copies'; exit 1; }
for api in 24 28 29; do
  tc="$TERMUX_TOPDIR/_cache/android-r30-api-$api-v0"
  mountpoint -q "$tc"
  [[ -w "$tc" && -z "$(ls -A "$tc")" ]]
  cp -a --reflink=auto "$base/." "$tc/"
  diff -qr --no-dereference "$base" "$tc"
  [[ ! -e "$tc/.termux-standalone-toolchain" ]]
  printf 'Verified complete writable NDK copy for API %s\n' "$api"
done
# Let upstream create its own .termux-standalone-toolchain marker normally.
./build-package.sh --library bionic -a "$1" -F squid
