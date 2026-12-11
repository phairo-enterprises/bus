#!/usr/bin/env python3
"""Capture the real APK UI on an adb emulator; retain app data and restore settings."""
import argparse
import json
import os
from pathlib import Path
import re
import shlex
import subprocess
import time
import xml.etree.ElementTree as ET

PACKAGE = "com.backupstrats.telemetry"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("apk", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--serial", default=os.environ.get("ANDROID_SERIAL"))
args = parser.parse_args()
if not args.apk.is_file():
    parser.error("APK does not exist")
args.output.mkdir(parents=True, exist_ok=True)
target = ["-s", args.serial] if args.serial else ["-e"]


def adb(*command, binary=False):
    result = subprocess.run(["adb", *target, *map(str, command)], check=True,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=60)
    return result.stdout if binary else result.stdout.decode("utf-8", errors="replace").strip()


def shell(*command):
    return adb("shell", shlex.join(list(map(str, command))))


if shell("getprop", "ro.kernel.qemu") != "1" and shell("getprop", "ro.boot.qemu") != "1":
    raise SystemExit("Refusing a physical device: this capture script requires an Android emulator.")
serial = adb("get-serialno")
target = ["-s", serial]
remote_xml = "/data/local/tmp/max-interface-" + str(os.getpid()) + ".xml"
captures = []
recoveries = []


def dump():
    shell("uiautomator", "dump", "--compressed", remote_xml)
    raw = adb("exec-out", "cat", remote_xml)
    return raw, ET.fromstring(raw)


def bounds(node):
    numbers = [int(n) for n in re.findall(r"-?\d+", node.get("bounds", ""))]
    return numbers if len(numbers) == 4 else [0, 0, 0, 0]


def matches(node, label):
    return " ".join(node.get("text", "").split()).startswith(label)


def locate(label, field=False):
    for _ in range(16):
        _, root = dump()
        scroll = next((n for n in root.iter() if n.get("scrollable") == "true"
                       and n.get("package") == PACKAGE), None)
        viewport = bounds(scroll) if scroll is not None else None
        guard = max(2, (viewport[3] - viewport[1]) // 40) if viewport else 0
        direction = 1
        for parent in root.iter():
            children = list(parent)
            for index, node in enumerate(children):
                if not matches(node, label):
                    continue
                if field:
                    node = children[index + 1] if index + 1 < len(children) else None
                    if node is None or node.get("class") != "android.widget.EditText":
                        continue
                left, top, right, bottom = bounds(node)
                if right > left and bottom > top:
                    if viewport and not (viewport[0] <= left < right <= viewport[2]
                                         and viewport[1] + guard < top < bottom < viewport[3] - guard):
                        direction = -1 if top <= viewport[1] + guard else 1
                        continue
                    return node
        if scroll is None:
            break
        left, top, right, bottom = bounds(scroll)
        x, margin = (left + right) // 2, max(1, (bottom - top) // 5)
        start, end = (bottom - margin, top + margin) if direction == 1 else (top + margin, bottom - margin)
        shell("input", "swipe", x, start, x, end, 350)
    raise AssertionError("Visible control not found: " + label)


def tap(node):
    left, top, right, bottom = bounds(node)
    shell("input", "tap", (left + right) // 2, (top + bottom) // 2)
    time.sleep(.3)


def launcher_anr_close(root):
    title = any(n.get("package") == "android" and n.get("resource-id") == "android:id/alertTitle"
                and n.get("text") == "Pixel Launcher isn't responding" for n in root.iter())
    return next((n for n in root.iter() if title and n.get("package") == "android"
                 and n.get("resource-id") == "android:id/aerr_close" and n.get("text") == "Close app"
                 and n.get("clickable") == "true"), None)


def capture(name, *labels):
    for _ in range(8):
        raw, root = dump()
        close = launcher_anr_close(root) if name.endswith("-recorder") and len(recoveries) < 2 else None
        if close is not None:
            evidence = "emulator-launcher-anr-" + str(len(recoveries) + 1)
            (args.output / (evidence + ".xml")).write_text(raw, encoding="utf-8")
            (args.output / (evidence + ".png")).write_bytes(adb("exec-out", "screencap", "-p", binary=True))
            recoveries.append({"kind": "Pixel Launcher ANR", "during": name, "evidence": evidence,
                               "action": "Close app; relaunch MainActivity"})
            tap(close)
            launch = shell("am", "start", "-W", "-S", "-n", PACKAGE + "/.MainActivity")
            assert "Status: ok" in launch and shell("pidof", PACKAGE), "Recovery launch failed: " + launch
            print("Closed observed Pixel Launcher ANR; relaunched MAX Traversal", flush=True)
            continue
        ready = all(any(matches(n, label) for n in root.iter()) for label in labels)
        if ready:
            break
        time.sleep(.3)
    observed = name if ready else name + "-unexpected-screen"
    (args.output / (observed + ".xml")).write_text(raw, encoding="utf-8")
    (args.output / (observed + ".png")).write_bytes(adb("exec-out", "screencap", "-p", binary=True))
    for label in labels:
        assert any(matches(n, label) for n in root.iter()), name + ": missing " + label
    captures.append({"name": name, "font_scale": shell("settings", "get", "system", "font_scale"),
                     "system_night_mode": shell("cmd", "uimode", "night"), "expected_labels": labels})
    print("Captured " + name, flush=True)
    return root


old_font = shell("settings", "get", "system", "font_scale")
old_keyboard = shell("settings", "get", "secure", "show_ime_with_hard_keyboard")
old_night = shell("cmd", "uimode", "night").split()[-1].lower()
assert old_night in ("auto", "no", "yes", "custom"), "Unknown system night mode: " + old_night
started = shell("date", "+%m-%d %H:%M:%S.000")
try:
    assert "Success" in adb("install", "-r", args.apk.resolve()), "APK install did not succeed"
    shell("cmd", "uimode", "night", "no")
    shell("settings", "put", "secure", "show_ime_with_hard_keyboard", "1")
    assert shell("cmd", "uimode", "night").split()[-1].lower() == "no", "System must be in light mode"
    for scale in ("1.0", "1.3"):
        prefix = "font-" + scale
        shell("settings", "put", "system", "font_scale", scale)
        launch = shell("am", "start", "-W", "-S", "-n", PACKAGE + "/.MainActivity")
        assert "Status: ok" in launch and shell("pidof", PACKAGE), "Activity failed to launch: " + launch
        capture(prefix + "-recorder", "MAX Traversal")
        locate("Start recording")
        capture(prefix + "-recorder-controls", "Start recording")
        tap(locate("Photos, video and local map"))
        capture(prefix + "-atlas", "Local Earth atlas", "Back to recorder")
        tap(locate("Load view A"))
        capture(prefix + "-source-picker", "Observation source", "Select local photo or video",
                "Take photo", "Record video")
        shell("input", "keyevent", "KEYCODE_BACK")
        tap(locate("Camera and local frame"))
        field = locate("Camera east (m)", field=True)
        capture(prefix + "-camera-expanded", "Camera east (m)")
        tap(field)
        for _ in range(10):
            keyboard = shell("dumpsys", "input_method")
            if (re.search(r"(?:mInputShown|isInputViewShown|mIsInputViewShown)=true", keyboard)
                    and any(int(n, 16) & 15 == 2 for n in re.findall(r"inputType=0x([0-9a-fA-F]+)", keyboard))):
                break
            time.sleep(.3)
        (args.output / (prefix + "-input-method.txt")).write_text(keyboard, encoding="utf-8")
        assert re.search(r"(?:mInputShown|isInputViewShown|mIsInputViewShown)=true", keyboard), "Keyboard is hidden"
        assert any(int(n, 16) & 15 == 2 for n in re.findall(r"inputType=0x([0-9a-fA-F]+)", keyboard)), "Numeric input not selected"
        root = capture(prefix + "-numeric-keyboard")
        assert any(n.get("class") == "android.widget.EditText" and n.get("focused") == "true"
                   and n.get("package") == PACKAGE for n in root.iter()), "No focused app input"
        shell("input", "keyevent", "KEYCODE_BACK")
finally:
    try:
        log = shell("logcat", "-d", "-v", "threadtime", "-T", started, "AndroidRuntime:E", "*:S")
        (args.output / "android-runtime.log").write_text(log, encoding="utf-8")
        (args.output / "capture-index.json").write_text(json.dumps({"serial": serial, "captures": captures,
                                                                  "emulator_recoveries": recoveries}, indent=2) + "\n")
    finally:
        for namespace, key, value in (("system", "font_scale", old_font), ("secure", "show_ime_with_hard_keyboard", old_keyboard)):
            shell("settings", "delete", namespace, key) if value == "null" else shell("settings", "put", namespace, key, value)
        shell("cmd", "uimode", "night", old_night)
        shell("rm", "-f", remote_xml)
assert not any(re.search(r"Process:\s+" + re.escape(PACKAGE) + r"(?:,|\s)", block)
               for block in log.split("FATAL EXCEPTION:")[1:]), "App FATAL EXCEPTION; see android-runtime.log"
print("Verified 12 observed UI captures under system light mode; screenshots require visual review.")
