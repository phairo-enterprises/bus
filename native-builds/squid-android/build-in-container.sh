#!/usr/bin/env bash
# Review-only. Upstream source, build graph and initialization stay unchanged.
set -euo pipefail
export TERMUX_TOPDIR=/work
# Fail before the expensive toolchain and dependency build when the exact
# pinned official dash source cannot be fetched. Seed only Termux's own
# normal checksum-verified cache path; never change URL, recipe or checksum.
[[ "${TERMUX_PACKAGES_OFFLINE-false}" != true ]]
dash_recipe=packages/dash/build.sh
dash_version=0.5.13.5
dash_sha=53622e51df0fd7a2950552cfe0da0bee9bfc1510784e752b62eacc49b3776d33
grep -Fxq 'TERMUX_PKG_VERSION="0.5.13.5"' "$dash_recipe"
grep -Fxq 'TERMUX_PKG_SRCURL="https://git.kernel.org/pub/scm/utils/dash/dash.git/snapshot/dash-${TERMUX_PKG_VERSION}.tar.gz"' "$dash_recipe"
grep -Fxq "TERMUX_PKG_SHA256=$dash_sha" "$dash_recipe"
dash_url="https://git.kernel.org/pub/scm/utils/dash/dash.git/snapshot/dash-$dash_version.tar.gz"
dash_cache="$TERMUX_TOPDIR/dash/cache"
mkdir -p "$dash_cache"
dash_file="$dash_cache/dash-$dash_version.tar.gz"
if [[ -f "$dash_file" && ! -L "$dash_file" ]]; then
  printf '%s  %s\n' "$dash_sha" "$dash_file" | sha256sum --check
else
  [[ ! -e "$dash_file" && ! -L "$dash_file" ]]
  dash_tmp=$(mktemp "$dash_cache/.max-dash.XXXXXXXX")
  trap 'rm -f "$dash_tmp"' EXIT
  curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --connect-timeout 15 --max-time 90 --output "$dash_tmp" "$dash_url"
  printf '%s  %s\n' "$dash_sha" "$dash_tmp" | sha256sum --check
  mv "$dash_tmp" "$dash_file"
  trap - EXIT
fi
printf 'Exact official dash source preflight passed: %s\n' "$dash_sha"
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
