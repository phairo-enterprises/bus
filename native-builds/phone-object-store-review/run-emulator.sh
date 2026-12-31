#!/bin/bash
set -euo pipefail
root="$1"
test "$(adb devices | awk '$2=="device"{print $1}' | wc -l)" -eq 1
serial="$(adb devices | awk '$2=="device"{print $1}')"
[[ "$serial" == emulator-* ]]
hardware="$(adb -s "$serial" shell getprop ro.hardware | tr -d '\r')"
[[ "$hardware" == ranchu || "$hardware" == goldfish ]]
adb -s "$serial" install "$root/app/build/outputs/apk/debug/app-debug.apk"
adb -s "$serial" install "$root/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk"
for phase in seed reopen; do
  adb -s "$serial" shell am instrument -w -r -e phase "$phase" com.backupstrats.telemetry.test/com.backupstrats.telemetry.ObjectStoreInstrumentation | tee "$root/$phase.txt"
  grep -Fq "INSTRUMENTATION_RESULT: status=actual_object_store_${phase}_passed" "$root/$phase.txt"
  grep -Fq 'INSTRUMENTATION_CODE: -1' "$root/$phase.txt"
  grep -Fq 'INSTRUMENTATION_RESULT: object_bytes=73333' "$root/$phase.txt"
  adb -s "$serial" shell am force-stop com.backupstrats.telemetry
done
first=$(sed -n 's/^INSTRUMENTATION_RESULT: pid=\([0-9]*\)\r*$/\1/p' "$root/seed.txt")
second=$(sed -n 's/^INSTRUMENTATION_RESULT: pid=\([0-9]*\)\r*$/\1/p' "$root/reopen.txt")
[[ "$first" =~ ^[0-9]+$ && "$second" =~ ^[0-9]+$ && "$first" != "$second" ]]
printf 'actual_object_store_process_restart_passed first_pid=%s second_pid=%s\n' "$first" "$second"
