#!/usr/bin/env python3
"""Verify the two published APKs and optionally exercise update-in-place on a fresh emulator."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import runpy
import subprocess
import time

PACKAGE = "com.backupstrats.telemetry"
OLD_SHA256 = "a2a432161b09455d15d7da36d38dffebe96d6c444ad4361a48471390116a67bd"
PROJECT = Path(__file__).resolve().parents[1]
DOWNLOADS = PROJECT.parents[1] / "downloads"
SDK = Path(os.environ.get("ANDROID_HOME") or os.environ["ANDROID_SDK_ROOT"])
TOOLS = SDK / "build-tools" / "35.0.0"


def run(*command):
    return subprocess.check_output([str(part) for part in command], timeout=100, text=True,
                                   encoding="utf-8", errors="replace").strip()


def require(value, message):
    if not value:
        raise RuntimeError(message)


def verify(apk, code):
    digest = hashlib.sha256(apk.read_bytes()).hexdigest()
    if code == 3:
        require(digest == OLD_SHA256, "Prior public installer bytes changed")
    expected = (PROJECT / "signing-certificate.sha256").read_text().strip().lower()
    require(re.fullmatch("[a-f0-9]{64}", expected), "Invalid retained certificate pin")
    report = run(TOOLS / ("apksigner.bat" if os.name == "nt" else "apksigner"),
                 "verify", "--verbose", "--print-certs", apk)
    signers = re.findall(r"^Signer #\d+ certificate SHA-256 digest: (\w+)$", report, re.MULTILINE)
    require([signer.lower() for signer in signers] == [expected], "Unexpected signing identity")
    info = run(TOOLS / ("aapt.exe" if os.name == "nt" else "aapt"), "dump", "badging", apk)
    require(info.startswith(f"package: name='{PACKAGE}' versionCode='{code}' versionName='0.{code}' "),
            "Unexpected package or version")
    require("application-debuggable" not in info, "Public package must be a release build")
    if code == 5:
        runpy.run_path(str(PROJECT / "tools" / "check-shell.py"))["inspect"](apk)
    print(f"{apk.name} · SHA-256 {digest} · retained certificate {expected}", flush=True)


def upgrade(old, new):
    adb = SDK / "platform-tools" / ("adb.exe" if os.name == "nt" else "adb")
    serial = run(adb, "-e", "get-serialno")
    require(re.fullmatch(r"emulator-\d+", serial), "A disposable Android emulator is required")

    def device(*args):
        return run(adb, "-s", serial, *args)

    def shell(*args):
        return device("shell", *args)

    require("1" in [shell("getprop", name) for name in ("ro.kernel.qemu", "ro.boot.qemu")],
            "A disposable Android emulator is required")
    require(not shell("pm", "list", "packages", "-u", PACKAGE), "Fresh emulator required")

    def installed(code):
        package = shell("dumpsys", "package", PACKAGE)
        uid = re.search(r"uid:(\d+)", shell("pm", "list", "packages", "-U", PACKAGE))
        first = re.search(r"firstInstallTime=([^\r\n]+)", package)
        require(uid and first and re.search(fr"\bversionCode={code}\b", package), "Package metadata mismatch")
        result = shell("am", "start", "-W", "-S", "-n", PACKAGE + "/.MainActivity")
        require("Status: ok" in result, "Activity start failed")
        pid = shell("pidof", PACKAGE)
        time.sleep(5)
        require(pid and shell("pidof", PACKAGE) == pid, "Activity process changed during launch")
        return uid[1], first[1]

    require("Success" in device("install", old), "Prior release installation failed")
    before = installed(3)
    require("Success" in device("install", "-r", new), "In-place installation failed")
    require(installed(5) == before, "Application UID or first-install time changed")
    print("Verified signed 0.3 → 0.5 launch with unchanged application UID and first-install time.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--emulator", action="store_true")
    parser.add_argument("--candidate", type=Path, default=DOWNLOADS / "MAX-Android-0.5.apk")
    args = parser.parse_args()
    prior = DOWNLOADS / "MAX-Android-0.3.apk"
    verify(prior, 3)
    verify(args.candidate, 5)
    if args.emulator:
        upgrade(prior, args.candidate)
