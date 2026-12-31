#!/usr/bin/env bash
# Disposable hosted emulator only; no physical device, public APK or retained key.
set -euo pipefail
root="$1"
test "$(adb devices | awk '$2=="device"{print $1}' | wc -l)" -eq 1
serial="$(adb devices | awk '$2=="device"{print $1}')"
[[ "$serial" == emulator-* ]]
hardware="$(adb -s "$serial" shell getprop ro.hardware | tr -d '\r')"
[[ "$hardware" == ranchu || "$hardware" == goldfish ]]
adb -s "$serial" install "$root/review-project/app/build/outputs/apk/debug/app-debug.apk"
adb -s "$serial" install "$root/review-project/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk"
set +e
adb -s "$serial" shell am instrument -w -r com.backupstrats.telemetry.test/com.backupstrats.telemetry.SquidCacheInstrumentation | tee "$root/instrumentation.txt"
status=${PIPESTATUS[0]}
set -e
# On failure report only the unique test directory's bounded process log.
if [[ "$status" != 0 ]] || ! grep -Fq 'INSTRUMENTATION_RESULT: status=actual_squid_ufs_restart_passed' "$root/instrumentation.txt" || ! grep -Fq 'INSTRUMENTATION_CODE: -1' "$root/instrumentation.txt"; then
  path="$(adb -s "$serial" shell run-as com.backupstrats.telemetry ls no_backup | tr -d '\r' | grep -E '^squid-review-[0-9a-f]{32}$' | head -1 || true)"
  if [[ "$path" =~ ^squid-review-[0-9a-f]{32}$ ]]; then
    for log in process.log cache.log access.log; do
      echo "Review log: $log"; adb -s "$serial" shell run-as com.backupstrats.telemetry tail -n 60 "no_backup/$path/$log" || true
    done
  fi
  exit 1
fi
