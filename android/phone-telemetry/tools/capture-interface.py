#!/usr/bin/env python3
"""Exercise the hosted MAX game through the debug shell on an Android emulator."""
import argparse
import base64
import http.client
import json
import os
from pathlib import Path
import re
import shlex
import socket
import subprocess
import time
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET

PACKAGE = "com.backupstrats.telemetry"
URL = "https://backupstrats.com/"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("apk", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--storage-fixture", type=Path)
parser.add_argument("--serial", default=os.environ.get("ANDROID_SERIAL"))
args = parser.parse_args()
if not args.apk.is_file():
    parser.error("APK does not exist")
args.output.mkdir(parents=True, exist_ok=True)
target = ["-s", args.serial] if args.serial else ["-e"]
evidence = {"actions": [], "captures": [], "recoveries": []}


def adb(*command, binary=False):
    result = subprocess.run(["adb", *target, *map(str, command)], check=True,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=60)
    return result.stdout if binary else result.stdout.decode("utf-8", errors="replace").strip()


def shell(*command):
    return adb("shell", shlex.join(list(map(str, command))))


def screenshot(name):
    raw = adb("exec-out", "screencap", "-p", binary=True)
    assert raw.startswith(b"\x89PNG"), "No Android screen image"
    (args.output / (name + ".png")).write_bytes(raw)
    print("Captured", name, flush=True)


def launch(existing_pid=None):
    # Clearing an unrelated Pixel Launcher ANR must not create a second
    # MAX process. Only the explicit cold/warm transitions force-stop MAX.
    stop = ("-S",) if existing_pid is None else ()
    launch_result = shell("am", "start", "-W", *stop, "-n", PACKAGE + "/.MainActivity")
    assert "Status: ok" in launch_result, launch_result
    pid = shell("pidof", PACKAGE).split()[0]
    assert existing_pid is None or pid == existing_pid, "MAX restarted during launcher recovery"
    # Preserve the observed Pixel Launcher interruption before retrying. Never
    # close an app exception or a permission prompt as a launcher interruption.
    if "Application Not Responding" not in shell("dumpsys", "window", "windows"):
        return
    path = "/data/local/tmp/max-interface-" + str(os.getpid()) + ".xml"
    try:
        shell("uiautomator", "dump", "--compressed", path)
        raw = adb("exec-out", "cat", path)
    finally:
        shell("rm", "-f", path)
    root = ET.fromstring(raw)
    if not any(n.get("package") == "android" and n.get("resource-id") == "android:id/alertTitle"
               and n.get("text") == "Pixel Launcher isn't responding" for n in root.iter()):
        return
    close = next(n for n in root.iter() if n.get("package") == "android"
                 and n.get("resource-id") == "android:id/aerr_close"
                 and n.get("text") == "Close app" and n.get("clickable") == "true")
    if len(evidence["recoveries"]) >= 2:
        raise AssertionError("Repeated Pixel Launcher interruptions")
    name = "emulator-launcher-anr-" + str(len(evidence["recoveries"]) + 1)
    screenshot(name)
    (args.output / (name + ".xml")).write_text(raw, encoding="utf-8")
    evidence["recoveries"].append(name)
    l, t, r, b = map(int, re.findall(r"-?\d+", close.get("bounds")))
    shell("input", "tap", (l + r) // 2, (t + b) // 2)
    launch(pid)


def eventually(probe, message, timeout=45):
    deadline = time.monotonic() + timeout
    while True:
        result = probe()
        if result:
            return result
        if time.monotonic() >= deadline:
            raise AssertionError(message)
        time.sleep(.3)


def app_target():
    client = http.client.HTTPConnection("127.0.0.1", port, timeout=4)
    try:
        client.request("GET", "/json/list")
        pages = json.loads(client.getresponse().read())
        # The detached storage view briefly has the same base URL. Prefer an
        # attached target and prove the title DOM before binding the session.
        candidates = [p for p in pages if p.get("url") in (URL, "chrome-error://chromewebdata/")
                      and p.get("webSocketDebuggerUrl")]
        return next((p for p in candidates if not re.search(r'"attached"\s*:\s*false', p.get("description", ""))), None)
    except (OSError, http.client.HTTPException, json.JSONDecodeError):
        return None  # WebView may not have started the debug socket yet.
    finally:
        client.close()


class Page:
    """Minimal synchronous CDP client for the single forwarded debug WebView."""
    def __init__(self, address):
        self.counter = 0
        self.sock = socket.create_connection(("127.0.0.1", port), timeout=30)
        self.reader = self.sock.makefile("rb")
        path = urlsplit(address).path
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall((f"GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n"
                           "Upgrade: websocket\r\nConnection: Upgrade\r\n"
                           f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        if b" 101 " not in self.reader.readline():
            self.close()
            raise ConnectionError("WebView target closed during handshake")
        while self.reader.readline() not in (b"\r\n", b""):
            pass

    def send(self, data, opcode=1):
        mask = os.urandom(4)
        n = len(data)
        assert n < 65536
        header = bytes([128 | opcode, 128 | (n if n < 126 else 126)])
        self.sock.sendall(header + (n.to_bytes(2, "big") if n >= 126 else b"") + mask +
                          bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def receive(self, length):
        data = self.reader.read(length)
        if len(data) != length:
            raise ConnectionError("WebView target disconnected")
        return data

    def call(self, method, **params):
        self.counter += 1
        self.send(json.dumps(dict(id=self.counter, method=method, params=params)).encode())
        data = bytearray()
        while True:
            tag, n = self.receive(2)
            if tag & 15 == 8:
                raise ConnectionError("WebView target closed")
            assert not n & 128, "Unexpected masked server frame"
            if n >= 126:
                n = int.from_bytes(self.receive(2 if n == 126 else 8), "big")
            assert n <= 8 * 1024 * 1024
            part = self.receive(n)
            if tag & 15 == 9:
                self.send(part, 10)
                continue
            if tag & 15 == 10:
                continue
            data.extend(part)
            if tag & 128:
                result = json.loads(data)
                if result.get("id") == self.counter:
                    assert "error" not in result, result.get("error")
                    return result["result"]
                data.clear()

    def read(self, expr, *, await_promise=False):
        started = time.monotonic()
        reply = self.call("Runtime.evaluate", expression=expr, returnByValue=True, awaitPromise=await_promise)
        elapsed = time.monotonic() - started
        if elapsed >= 30:
            print(f"Slow WebView evaluation #{self.counter}: {elapsed:.1f}s", flush=True)
        assert "exceptionDetails" not in reply, reply
        return reply["result"].get("value")

    def close(self):
        self.reader.close()
        self.sock.close()


def state():
    return page.read("""(() => {
        const board=document.querySelector('.command-board');
        return {url:location.href, title:document.body?.dataset.titleBuild,
          networkError:location.protocol==='chrome-error:' ?
            document.body?.innerText.match(/(?:net::)?ERR_[A-Z_]+/)?.[0] ?? 'chrome-error' : undefined,
          build:document.querySelector('#plate')?.dataset.titleBuild,
          loading:document.querySelector('#entry-status')?.textContent,
          playing:document.body?.classList.contains('playing') && document.querySelector('#plate')?.hidden === false,
          screen:board?.dataset.view, keyboard:board?.getAttribute('aria-label'),
          world:document.querySelector('[data-android-world]')?.dataset.androidWorld,
          overlays:document.querySelectorAll('.plate-feature-content, dialog[open]').length,
          keys:[...document.querySelectorAll('.command-board:not([hidden]) button[data-command]:enabled:not([data-concealed])')]
            .map(key=>key.dataset.command),
          native:window.maxAndroid?.directCar === true,
          privateViews:Object.keys(window.maxAndroid?.state ?? {}),
          recording:window.maxAndroid?.state?.recorder?.active};
        })()""")


def wait_for(label, check, timeout=45):
    current = {}

    def matches():
        nonlocal current
        current = state()
        return current if check(current) else None

    try:
        return eventually(matches, "Missing " + label, timeout=timeout)
    except AssertionError:
        print("Last visible state:", current, flush=True)
        raise


def activate(selector, *, command_key=False):
    # Accessibility activation goes through the actual mounted command button
    # even when the user's saved keyboard dock clips a key off the viewport.
    query = json.dumps(selector)
    # A separate state() scan and click can straddle another expensive
    # software frame. Check the exact enabled board key in the click turn.
    expression = f"""(() => {{
        const selector={query};
        if({json.dumps(command_key)} && !document.querySelector(selector+':enabled:not([data-concealed])'))
            return {{pending:true}};
        const key=document.querySelector(selector);
        if(!key || key.disabled || key.hidden || key.hasAttribute('data-concealed')) return false;
        const cap=key.dataset.code||key.id||key.className;
        key.click();
        return cap;
    }})()"""

    def press():
        reply = page.read(expression)
        # Only this explicit pre-click outcome is safe to poll. A lost or
        # malformed acknowledgement must fail without repeating the input.
        if command_key and reply == {"pending": True}:
            return None
        assert isinstance(reply, str) and reply, "Missing mounted key " + selector
        return reply

    command = eventually(press, "Missing " + selector) if command_key else press()
    evidence["actions"].append([selector, command])
    print("Activated", command, selector, flush=True)


def key(command):
    activate('.command-board:not([hidden]) button[data-command="' + command + '"]', command_key=True)


def capture(name, world, *commands):
    view = "atlas" if world.startswith("android-atlas") else "recorder"
    observed = wait_for(name, lambda s: s.get("world") == world and s.get("privateViews") == [view]
                        and set(commands).issubset(s["keys"]))
    assert observed.get("title") and observed["title"] == observed.get("build"), observed
    assert observed["url"] == URL and not observed["overlays"], observed
    # The compositor can lag behind the JS scene on a software GPU.
    settle()
    screenshot(name)
    prior = evidence["captures"][-1] if evidence["captures"] else None
    if prior and prior["world"] != world:
        # The DOM and two animation callbacks can lead the software compositor.
        # Keep the original image and repeat only the screenshot.
        frame = args.output / (name + ".png")
        previous = (args.output / (prior["name"] + ".png")).read_bytes()
        if frame.read_bytes() == previous:
            observed["duplicate"] = name + "-duplicate.png"
            observed["sameAs"] = prior["name"]
            (args.output / observed["duplicate"]).write_bytes(previous)
            print("Waiting for compositor after identical captures:", prior["name"], name, flush=True)
            for attempt, delay in enumerate((1, 4, 20), 1):
                observed["resamples"] = attempt
                time.sleep(delay)
                screenshot(name)
                if frame.read_bytes() != previous:
                    observed["visual"] = "resampled"
                    break
            else:
                # Off-screen controls can change without a visible pixel change.
                # Keep the visual result separate from strict state and storage checks.
                observed["visual"] = "inconclusive"
                print("::warning::Inconclusive visual evidence for " + name +
                      " after repeated matches with " + prior["name"], flush=True)
    evidence["captures"].append({"name": name, **observed})


def settle(label=None):
    # The game sets imageRendering only after claiming a drawing context.
    # Probe the displayed layer after two frames, never an uninitialized canvas.
    report = """(() => {
        const surface = document.querySelector('#scene + canvas.plate-world-fallback') || document.querySelector('#scene');
        if (surface?.style.imageRendering !== 'auto') return null;
        try {
            const ctx = surface.getContext('2d') || surface.getContext('webgl2') || surface.getContext('webgl');
            return ctx && {context:ctx.constructor.name, width:surface.width, height:surface.height};
        } catch { return null; }
    })()""" if label else "true"
    result = page.call("Runtime.evaluate",
                       expression="new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(" + report + "))))",
                       awaitPromise=True, returnByValue=True)
    if label:
        evidence[label]["surface"] = result["result"].get("value")
        print("Mounted scene surface", label, evidence[label]["surface"], flush=True)


def check_car_title():
    # The emulator has no physical Comma. Feed one protocol fixture to the
    # hosted title, check the touch target and expiry, then clear the fixture.
    eventually(lambda: page.read("Boolean(window.maxAndroid?.directCar && document.querySelector('#live-car-entry'))"),
               "Missing local vehicle bridge")
    result = page.read("""(() => {
        const entry = document.querySelector('#live-car-entry');
        const button = entry.querySelector('button');
        const emit = detail => window.dispatchEvent(new CustomEvent('max-android-car', {detail}));
        const observedAtMs = Date.now();
        const frame = {schema:'wf.comma.live.v1',state:'live',next:1,
          chunk:{schema:'wf.comma.trail.v1',trip:'0a'.repeat(16),segment:0,start:0,
            samples:[{tMs:10,xMm:0,yMm:0,zMm:0,yawMrad:0}]}};
        const empty = entry.hidden && !button.offsetWidth;
        emit({state:'frame',observedAtMs,frame});
        const box=button.getBoundingClientRect();
        const touch=box.height>=44 && document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)===button;
        const ready=button.textContent==='View Car' && entry.textContent.includes('Local origin');
        emit({state:'frame',observedAtMs:observedAtMs-2000,frame});
        const expired=entry.textContent.includes('Stale') && !button.offsetWidth;
        emit({state:'disconnected'});
        const lost=entry.textContent.includes('disconnected') && !button.offsetWidth;
        for(const enabled of [false,true])
          document.dispatchEvent(new CustomEvent('wf-comma-config',{detail:{enabled,details:false}}));
        return {empty,ready,touch,expired,lost,reset:entry.hidden};
    })()""")
    evidence["carTitleFixture"] = result
    assert result and all(result.values()), result
    print("Verified the local View Car action with fixture input. Physical network verification remains separate.")


def exercise():
    wait_for("native bridge", lambda s: s.get("title") and s.get("native") and s.get("privateViews") == [])
    screenshot("01-title")
    check_car_title()
    # Resume clicks and Export state reads can queue behind slow courtyard
    # frames on a software GPU. Use the two-frame allowance for in-flight
    # evaluations from launch onward. Never retry an unacknowledged click.
    page.sock.settimeout(120)
    check_title("cold")
    activate("#immersion-prompt")
    keyboard = wait_for("MAX keyboard", lambda s: s.get("playing") and s.get("build") and
                        s.get("screen") in ("apps", "play"), timeout=120)
    verify_release("cold", keyboard)
    if keyboard["screen"] == "apps":
        key("app.resume")
    wait_for("game controls", lambda s: s.get("screen") == "play")
    settle("cold")
    screenshot("02-game")
    activate(".bumper-handle")
    key("app.vector-traversal")
    key("android")
    capture("03-recorder", "android-recorder", "start", "atlas", "options", "export")
    key("options")
    capture("04-options", "android-options", "gps", "wifi")
    key("board.back")
    key("start")
    capture("05-recording", "android-recorder", "stop", "corrections")
    assert state()["recording"] is True, "Foreground service did not start"
    key("corrections")
    capture("06-corrections", "android-corrections", "heading", "position", "copy", "patrol")
    key("heading")
    capture("07-field", "android-field", "board.back")
    key("board.back")
    key("board.back")
    key("stop")
    wait_for("stopped recording", lambda s: s.get("recording") is False and "start" in s["keys"])
    key("atlas")
    capture("08-atlas", "android-atlas", "view-0", "view-1", "maps")
    key("view-0")
    capture("09-photo-video", "android-atlas-view-0", "pick", "photo", "video")
    key("board.back")
    key("board.back")
    key("export")
    capture("10-export", "android-export", "board.back")
    key("board.back")
    capture("11-return", "android-recorder", "start", "atlas")
    key("board.back")
    wait_for("private state release", lambda s: s.get("privateViews") == [])


def check_title(label):
    # Fetch on the idle title. Once the game starts, a software-rendered
    # frame can delay the fetch callback beyond the existing CDP deadline.
    marker = URL + "map-stream-version.js?release-check=" + os.urandom(12).hex()
    response = page.read("""(async url => {
        const result = await fetch(url, {cache:'no-store', redirect:'error', credentials:'omit',
                                         mode:'same-origin'});
        return {status:result.status, redirected:result.redirected, url:result.url,
                source:(await result.text()).slice(0,4096), page:location.href,
                title:document.body?.dataset.titleBuild};
    })(""" + json.dumps(marker) + ")", await_promise=True)
    assert response["status"] == 200 and response["redirected"] is False and response["url"] == marker, \
        "Release marker unavailable or redirected"
    build = re.search(r'export const titleBuild="([0-9a-f]{12})";', response["source"])
    version = re.search(r'export const version="([0-9a-f]{64})";', response["source"])
    assert build and version, "Missing hosted release or title identifier"
    evidence[label] = {"published": build[1], "version": version[1], "before": response.get("title"),
                       "entry": response.get("page")}
    assert response["page"] == URL and response.get("title") == build[1], evidence[label]
    if label == "warm":
        assert evidence["cold"]["published"] == build[1] and evidence["cold"]["version"] == version[1], \
            "Hosted release changed between cold and warm launches"
    print(f"Verified {label} title before Initiate at {build[1]}", flush=True)


def verify_release(label, snapshot):
    release = evidence[label]
    release.update(title=snapshot.get("title"), mounted=snapshot.get("build"), url=snapshot.get("url"))
    assert snapshot["url"] == URL and snapshot["title"] == snapshot["build"] == release["published"], release
    print(f"Verified {label} title and Start at {release['published']}", flush=True)


def mounted_title():
    # Discovery is read-only. Never reconnect or replay an action after the
    # title has been acquired, including the first unacknowledged activation.
    endpoint = app_target()
    if not endpoint:
        return None
    candidate = None
    try:
        candidate = Page(endpoint["webSocketDebuggerUrl"])
        status = candidate.read("""(() => ({
            url:location.href,
            title:document.body?.dataset.titleBuild,
            prompt:!!document.querySelector('#immersion-prompt'),
            error:location.protocol === 'chrome-error:' ?
              document.body?.innerText.match(/(?:net::)?ERR_[A-Z_]+/)?.[0] ?? 'chrome-error' : undefined
        }))()""")
        if status.get("error"):
            evidence["load_error"] = status["error"]
        if status.get("url") == URL and status.get("title") and status.get("prompt"):
            return candidate
    except OSError:
        evidence["closed_before_title"] = evidence.get("closed_before_title", 0) + 1
    if candidate:
        candidate.close()
    return None


def open_page():
    global port, page
    launch()
    pid = shell("pidof", PACKAGE).split()[0]
    port = int(adb("forward", "tcp:0", "localabstract:webview_devtools_remote_" + pid))
    page = eventually(mounted_title, "No mounted hosted MAX debug WebView", timeout=90)


def close_page():
    global port, page
    if page:
        page.close()
        page = None
    if port:
        adb("forward", "--remove", "tcp:" + str(port))
        port = None


def check_storage(mode):
    result = shell("am", "instrument", "-w", "-e", "mode", mode,
                   PACKAGE + ".test/" + PACKAGE + ".StorageUpgradeCheck")
    assert "storage_check=" + mode + "_passed" in result and "INSTRUMENTATION_CODE: -1" in result, result
    evidence["storage_" + mode] = "passed"
    print("Verified fixture storage:", mode, flush=True)


def hosted_storage(label):
    if not args.storage_fixture:
        return
    checks = page.read("""({
        progress: localStorage.getItem('max.plate.race-best.v1/upgrade-test/123') === '1',
        conflict: localStorage.getItem('max.world.graphics-edition.v1') === '5.0',
        private: localStorage.getItem('max.spacetime.identity.v1:upgrade-test') === null
    })""")
    evidence["storage_" + label] = checks
    print("Hosted storage", label, checks, flush=True)
    assert checks == {"progress": True, "conflict": True, "private": True}, checks


def configure_ci_display():
    # This workflow creates a fresh Pixel 7 Pro emulator on SwiftShader. Halve
    # both axes and dpi together to retain the same dp layout and aspect ratio.
    if os.environ.get("GITHUB_ACTIONS") != "true":
        return
    size, density = shell("wm", "size"), shell("wm", "density")
    if size != "Physical size: 1440x3120" or density != "Physical density: 560":
        print("Preserving existing emulator display:", size, density, flush=True)
        return
    shell("wm", "size", "720x1560")
    shell("wm", "density", "280")
    assert "Override size: 720x1560" in shell("wm", "size").splitlines()
    assert "Override density: 280" in shell("wm", "density").splitlines()
    evidence["display"] = {"width": 720, "height": 1560, "dpi": 280}
    print("CI emulator display:", evidence["display"], flush=True)


def network_ready(label):
    if not args.storage_fixture:
        return
    result = shell("am", "instrument", "-w", "-e", "mode", "network",
                   PACKAGE + ".test/" + PACKAGE + ".StorageUpgradeCheck")
    summary = dict(re.findall(r"INSTRUMENTATION_RESULT: network_(\w+)=([\w-]+)", result))
    print(f"Android network before {label}: {summary}", flush=True)
    evidence[label + "_network"] = summary
    assert summary.get("check") == "passed" and "INSTRUMENTATION_CODE: -1" in result, \
        "Android default network, DNS and verified title TLS handshake required"


if shell("getprop", "ro.kernel.qemu") != "1" and shell("getprop", "ro.boot.qemu") != "1":
    raise SystemExit("An emulator is required.")
target = ["-s", adb("get-serialno")]
started = shell("date", "+%m-%d %H:%M:%S.000")
page = port = None
try:
    if args.storage_fixture:
        assert args.storage_fixture.is_file(), "Storage companion missing"
        assert not shell("pm", "list", "packages", "-u", PACKAGE), "Fresh emulator required for seeded check"
        configure_ci_display()
        assert "Success" in adb("install", args.apk.resolve()), "Initial debug install failed"
        assert "Success" in adb("install", args.storage_fixture.resolve()), "Storage companion install failed"
        check_storage("seed")
    assert "Success" in adb("install", "-r", args.apk.resolve()), "APK install failed"
    assert "DEBUGGABLE" in shell("dumpsys", "package", PACKAGE), "Debug APK required"
    if args.storage_fixture:
        check_storage("before")
    for permission in ("ACTIVITY_RECOGNITION", "POST_NOTIFICATIONS"):
        shell("pm", "grant", PACKAGE, "android.permission." + permission)
    network_ready("cold")
    open_page()
    hosted_storage("cold")
    exercise()
    close_page()
    # Force-stop and relaunch the same emulator package with the existing
    # WebView cache and the recorder stopped. A fresh port must reconnect.
    if args.storage_fixture:
        check_storage("pending")
    network_ready("warm")
    open_page()
    hosted_storage("warm")
    page.sock.settimeout(120)
    wait_for("reconnected Android port", lambda s: s.get("title") and s.get("native") and s.get("privateViews") == [])
    check_title("warm")
    activate("#immersion-prompt")
    warm = wait_for("warm mounted MAX", lambda s: s.get("playing") and s.get("build"), timeout=120)
    verify_release("warm", warm)
    settle("warm")
    screenshot("12-warm")
    if args.storage_fixture:
        close_page()
        check_storage("verify")
        print("Verified original storage, progress copy, destination conflict and private identity isolation.")
except Exception:
    screenshot("failure")
    if page:
        try:
            evidence["last_state"] = state()
        except Exception:
            pass
    raise
finally:
    close_page()
    log = shell("logcat", "-d", "-v", "threadtime", "-T", started, "AndroidRuntime:E", "chromium:E", "MAX-WebView:W", "*:S")
    (args.output / "android-runtime.log").write_text(log, encoding="utf-8")
    (args.output / "capture-index.json").write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf-8")
assert not any(re.search(r"Process:\s+" + re.escape(PACKAGE) + r"(?:,|\s)", block)
               for block in log.split("FATAL EXCEPTION:")[1:]), "Fatal app exception in android-runtime.log"
print("Verified the hosted game, mounted keyboard, world pages, and Android recorder start/stop.")
