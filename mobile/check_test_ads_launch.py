"""Install the already verified demo-ad APK on one fresh emulator and cold-start it twice.

No Gradle build, login, consent action, advertising call or purchase is made.
Failure diagnostics never contain an APK; delivery gates change only on success.
"""
from pathlib import Path
from collections import Counter
import argparse
import hashlib
import io
import json
import re
import shutil
import subprocess
import tempfile
import time
import uuid
import xml.etree.ElementTree as ET
from PIL import Image

APP_ID = "com.playviralquiz.mobile"
COMPONENT = APP_ID + "/.MainActivity"
APK_NAME = "viralquiz-test-ads-10000-debug.apk"
RECEIPT = "test-ads-build-receipt.json"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check_checksums(root):
    checked = set()
    for line in (root / "SHA256SUMS.txt").read_text().splitlines():
        match = re.fullmatch(r"([0-9a-f]{64})  (.+)", line)
        require(match is not None, "Malformed artifact checksum")
        value, name = match.groups()
        require(Path(name).name == name and name not in (".", "..", "SHA256SUMS.txt") and name not in checked,
                "Unsafe or duplicate artifact filename")
        path = root / name
        require(path.is_file() and not path.is_symlink() and digest(path) == value, "Artifact checksum mismatch: " + name)
        checked.add(name)
    actual = {path.name for path in root.iterdir() if path.name != "SHA256SUMS.txt"}
    require(checked == actual and APK_NAME in checked and RECEIPT in checked, "Incomplete artifact checksums")


def read_artifact(root):
    check_checksums(root)
    receipt = json.loads((root / RECEIPT).read_text())
    require(receipt.get("phase") == "verified_test_ads_debug_apk" and receipt.get("application_id") == APP_ID
            and receipt.get("version_code") == 10000, "Unexpected test-ad artifact identity")
    require(receipt.get("installation_scope") == "dedicated_emulator_only", "Unexpected installation scope")
    for key in ("production_ads_enabled", "production_purchases_enabled", "license_test_purchases_enabled",
                "device_install_verified", "cold_start_verified", "home_visible_verified", "ads_display_acceptance_complete",
                "membership_acceptance_complete", "store_submission_ready", "store_uploaded"):
        require(receipt.get(key) is False, "Unexpected artifact gate: " + key)
    require(receipt.get("entitlement_verification_required") is True, "Missing server entitlement requirement")
    constants = receipt.get("compiled_debug_constants", {})
    require(constants.get("VQ_ADS_MODE") == "test" and constants.get("VQ_ADS_ENABLED") is True
            and constants.get("VQ_PRODUCTION_PURCHASES") is False
            and constants.get("VQ_LICENSE_TEST_PURCHASES") is False, "Unexpected compiled test mode")
    apk = root / APK_NAME
    require(receipt.get("apk", {}).get("name") == APK_NAME and receipt["apk"].get("sha256") == digest(apk),
            "APK differs from its verified build receipt")
    return receipt


def foreground_activity(dump):
    pattern = (r"(?m)^[ \t]*(?:topResumedActivity|mResumedActivity)[=:][^\n]*\b"
               r"com\.playviralquiz\.mobile/(?:\.MainActivity|com\.playviralquiz\.mobile\.MainActivity)\b[^\n]*")
    match = re.search(pattern, dump)
    return match.group(0).strip() if match else None


def check_crashes(crashes, events):
    markers = ("Process:", "Cmdline:", ">>>", "am_crash", "am_anr", "ANR in")
    bad = [line for line in (crashes + "\n" + events).splitlines()
           if APP_ID in line and any(marker in line for marker in markers)]
    require(not bad, "Application crash or ANR observed: " + " | ".join(bad)[:1000])


def bounds(node):
    match = re.fullmatch(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]", node.get("bounds", ""))
    if match:
        rectangle = tuple(map(int, match.groups()))
        if rectangle[2] > rectangle[0] and rectangle[3] > rectangle[1]:
            return rectangle
    return None


class LauncherBlocked(ValueError):
    """A system-owned launcher error must not turn into a generic app timeout."""


def ui_hierarchy(source):
    require(len(source.encode("utf-8")) <= 2 * 1024 * 1024
            and "<!DOCTYPE" not in source and "<!ENTITY" not in source, "Invalid UI XML size or declarations")
    try:
        tree = ET.fromstring(source)
    except ET.ParseError as error:
        raise ValueError("Invalid UI XML") from error
    require(tree.tag == "hierarchy", "Expected Android UI hierarchy")
    # API 35 run 52291732890: the launcher ANR covered a resumed MainActivity.
    # Never dismiss the dialog or use the obscured content as evidence.
    def system_node(node):
        return (node.get("package") == "android" and node.get("visible-to-user") != "false"
                and bounds(node))

    for dialog in tree.findall("node"):
        if not system_node(dialog) or dialog.get("class") != "android.widget.FrameLayout":
            continue
        system = {n.get("resource-id"): n.get("text") for n in dialog.findall("node") if system_node(n)}
        if ((system.get("android:id/alertTitle") or "").replace("’", "'") == "Pixel Launcher isn't responding"
                and "android:id/aerr_wait" in system and "android:id/aerr_close" in system):
            raise LauncherBlocked("Emulator blocked by Pixel Launcher ANR; demo probe not run")
    return tree


def check_home_tree(source):
    """Read Android accessibility evidence; never inject JS or interact with controls."""
    tree = ui_hierarchy(source)
    webviews = [node for node in tree.iter("node") if node.get("class") == "android.webkit.WebView"
                and node.get("package") == APP_ID and bounds(node)
                and node.get("visible-to-user") != "false"]
    require(webviews, "Expected a visible app WebView")
    # Android can expose both a native wrapper and its rendered accessibility
    # WebView. Accept only one ancestor chain and measure the shared viewport.
    # The last candidate in document order is its unique innermost WebView.
    parents = {child: parent for parent in tree.iter() for child in parent}
    webview, rows = webviews[-1], []
    ancestors, current = set(), webview
    while current is not None:
        ancestors.add(current)
        current = parents.get(current)
    require(all(node in ancestors for node in webviews), "App WebViews must form one ancestor chain")
    view_bounds = bounds(webview)
    if any(bounds(node) != view_bounds for node in webviews):
        # API 35 run 52287036605: an inert, single-child native wrapper
        # clipped two physical pixels off the bottom of the accessibility
        # document. Never extend the viewport to count clipped controls.
        wrapper = webviews[0]
        outer = bounds(wrapper)
        require(len(webviews) == 2 and len(wrapper) == 1 and wrapper[0] is webview
                and wrapper.get("clickable") == "false" and wrapper.get("scrollable") == "false"
                and wrapper.get("focusable") == "false" and wrapper.get("enabled") == "true"
                and not wrapper.get("text") and not wrapper.get("content-desc")
                and webview.get("enabled") == "true" and webview.get("scrollable") == "true"
                and outer[:3] == view_bounds[:3] and 0 < view_bounds[3] - outer[3] <= 2,
                "Ambiguous nested app WebView bounds")
        view_bounds = outer

    def visible_rectangle(node):
        rectangle = bounds(node)
        if rectangle and max(rectangle[0], view_bounds[0]) < min(rectangle[2], view_bounds[2]) \
                and max(rectangle[1], view_bounds[1]) < min(rectangle[3], view_bounds[3]):
            return rectangle
        return None

    def visit(node, ancestors):
        if node.get("visible-to-user") == "false" or node.get("package", APP_ID) not in ("", APP_ID):
            return
        rectangle = visible_rectangle(node)
        label = " ".join((node.get("text") or node.get("content-desc") or "").split()).casefold().rstrip(" →›»")
        path = ancestors + [node]
        if rectangle and label:
            control = next((item for item in reversed(path) if item is not webview
                            and item.get("clickable") == "true" and item.get("enabled") != "false"
                            and visible_rectangle(item)), None)
            if any(item.get("enabled") == "false" for item in path):
                control = None
            rows.append((label, rectangle, control))
        for child in node:
            visit(child, path)

    visit(webview, [])
    require("can you get all five?" in " ".join(label for label, _, _ in rows), "Home title is not visible")
    found, controls = {}, set()
    for expected in ("take the challenge", "home", "premium", "account"):
        matches = [(rectangle, control) for label, rectangle, control in rows if label == expected and control is not None]
        require(matches, "Visible home control is missing: " + expected)
        rectangle, control = matches[0]
        require(id(control) not in controls, "Home controls must be distinct clickable elements")
        controls.add(id(control))
        found[expected] = list(rectangle)
    return {"webview_bounds": list(view_bounds), "home_title_visible": True, "controls": found}


def check_home_pixels(png):
    require(png.startswith(b"\x89PNG\r\n\x1a\n") and 128 < len(png) < 16 * 1024 * 1024,
            "Invalid emulator screenshot")
    try:
        with Image.open(io.BytesIO(png)) as picture:
            width, height = picture.size
            require(picture.format == "PNG" and 320 <= width <= 4096 and 480 <= height <= 8192,
                    "Unexpected emulator screenshot dimensions")
            # The middle two-thirds exclude status/navigation bars and their
            # icons. This is a blank-frame guard, not a pixel-perfect UI oracle.
            crop = (width // 20, height // 6, width - width // 20, height * 5 // 6)
            sample = picture.convert("RGB").crop(crop).resize((120, 200), Image.Resampling.BILINEAR)
            colors = Counter(tuple(channel >> 4 for channel in pixel) for pixel in sample.getdata())
            dominant = max(colors.values()) / (120 * 200)
            contrast = max(high - low for low, high in sample.getextrema())
    except (OSError, Image.DecompressionBombError) as error:
        raise ValueError("Unreadable emulator screenshot") from error
    require(len(colors) >= 16 and dominant < 0.98 and contrast >= 40,
            "Home screenshot is blank or lacks visible content")
    return {"crop": list(crop), "quantized_colors": len(colors),
            "dominant_color_fraction": round(dominant, 4), "channel_range": contrast}


def remaining_timeout(deadline, maximum):
    remaining = deadline - time.monotonic()
    require(remaining > 0, "Home visibility did not become ready within sixty seconds")
    return min(maximum, remaining)


def read_fresh_ui_tree(name, diagnostics, deadline):
    # A unique path for every observation makes a failed dump unable to reuse
    # an older tree. The disposable emulator owns these temporary public files.
    remote = "/sdcard/vq-home-" + uuid.uuid4().hex + ".xml"
    result = adb("shell", "uiautomator", "dump", "--compressed", remote,
                 allow_failure=True, timeout=remaining_timeout(deadline, 12))
    output = (result.stdout + result.stderr).decode("utf-8", errors="replace")
    (diagnostics / (name + "-ui-dump.txt")).write_text(output[-10000:] + "\n")
    require(result.returncode == 0 and remote in output and "ERROR:" not in output, "UI hierarchy dump did not complete")
    raw = adb("shell", "cat", remote, timeout=remaining_timeout(deadline, 5)).stdout
    require(0 < len(raw) <= 2 * 1024 * 1024, "Missing or oversized fresh UI hierarchy")
    source = raw.decode("utf-8")
    (diagnostics / (name + "-ui.xml")).write_text(source)
    return source


def wait_for_launcher(diagnostics, *, allow_restart=False):
    """Observe a stable API 35 launcher window before installation, without sending input."""
    deadline = time.monotonic() + 45
    stable_since, previous = None, None
    restarted = False
    with tempfile.TemporaryDirectory(prefix="vq-launcher-") as temporary:
        folder = Path(temporary)
        while time.monotonic() < deadline:
            try:
                source = read_fresh_ui_tree("launcher", folder, deadline)
                tree = ui_hierarchy(source)
                root = tree.find("node")
                package = root.get("package") if root is not None else None
                if (package in ("com.google.android.apps.nexuslauncher", "com.android.launcher3")
                        and len(tree) == 1 and bounds(root) and root.get("visible-to-user") != "false"
                        and root.get("enabled") == "true"
                        and not any(n.get("package") == "android" and n.get("resource-id", "").startswith("android:id/aerr_")
                                    for n in tree.iter("node"))):
                    now = time.monotonic()
                    if previous != package:
                        stable_since, previous = now, package
                    if now - stable_since >= 8 and now <= deadline:
                        return
                else:
                    stable_since, previous = None, None
            except LauncherBlocked:
                # Only the clean CI emulator, before the application exists.
                # Restart the verified default launcher once, never the app
                # under test. Never dismiss dialogs or suppress Android ANRs.
                if not allow_restart or restarted:
                    (diagnostics / "launcher-blocked.xml").write_text(source)
                    raise
                home = adb_text("shell", "cmd", "package", "resolve-activity", "--brief", "-a",
                                "android.intent.action.MAIN", "-c", "android.intent.category.HOME",
                                timeout=remaining_timeout(deadline, 5)).splitlines()
                if home[-1:] != ["com.google.android.apps.nexuslauncher/.NexusLauncherActivity"]:
                    (diagnostics / "launcher-blocked.xml").write_text(source)
                    raise
                print("Pixel Launcher ANR before installation. Restarting the disposable emulator launcher once.")
                adb("shell", "am", "start", "-S", "-W", "-n", home[-1],
                    "-a", "android.intent.action.MAIN", "-c", "android.intent.category.HOME",
                    timeout=remaining_timeout(deadline, 15))
                restarted = True
                stable_since, previous = None, None
            except (ValueError, OSError, subprocess.SubprocessError):
                stable_since, previous = None, None
            time.sleep(min(3, max(0, deadline - time.monotonic())))
        for filename in ("launcher-ui.xml", "launcher-ui-dump.txt"):
            if (folder / filename).is_file():
                shutil.copyfile(folder / filename, diagnostics / filename)
    raise ValueError("API 35 launcher did not stabilize before APK installation within 45 seconds")


def preserve_failure_diagnostics(diagnostics):
    # A failed assertion must still retain the actual Android format/crash
    # evidence. These are public logs from a fresh emulator with no login.
    for name, args in (
        ("failure-activity.txt", ("shell", "dumpsys", "activity", "activities")),
        ("failure-crash.txt", ("logcat", "-b", "crash", "-d", "-v", "threadtime")),
        ("failure-events.txt", ("logcat", "-b", "events", "-d", "-v", "threadtime")),
        ("failure-main-system.txt", ("logcat", "-b", "main", "-b", "system", "-d", "-v", "threadtime", "-t", "2000")),
    ):
        try:
            result = adb(*args, allow_failure=True, timeout=10)
            value = result.stdout.decode("utf-8", errors="replace")
            (diagnostics / name).write_text(value[-100000:] + "\n")
        except (OSError, subprocess.SubprocessError):
            pass


def adb(*args, allow_failure=False, timeout=60):
    result = subprocess.run(["adb", "-e", *map(str, args)], capture_output=True, timeout=timeout)
    if result.returncode and not allow_failure:
        detail = (result.stderr or result.stdout).decode("utf-8", errors="replace").strip()[:1500]
        raise ValueError("Emulator command failed: " + detail)
    return result


def adb_text(*args, **kwargs):
    return adb(*args, **kwargs).stdout.decode("utf-8", errors="replace").strip()


def process_id(timeout=60):
    result = adb("shell", "pidof", APP_ID, allow_failure=True, timeout=timeout)
    raw = result.stdout.decode("utf-8").strip()
    if result.returncode == 1 and not raw:
        return None
    require(result.returncode == 0 and re.fullmatch(r"[1-9][0-9]*", raw), "Unable to identify one application process")
    return int(raw)


def launch_phase(name, diagnostics):
    adb("shell", "am", "force-stop", APP_ID)
    require(process_id() is None, "Application did not stop before a cold start")
    started = adb_text("shell", "am", "start", "-W", "-n", COMPONENT)
    launch_returned = time.monotonic()
    (diagnostics / (name + "-start.txt")).write_text(started[:10000] + "\n")
    require(re.search(r"(?m)^Status: ok\s*$", started), "Activity launch did not report success")
    deadline, stable_since, observed_pid, foreground = launch_returned + 60, None, None, None
    home_tree, home_pixels, last_reason = None, None, "Main activity is not ready"
    ready_seconds = None
    while time.monotonic() < deadline:
        pid = process_id(timeout=remaining_timeout(deadline, 5))
        if observed_pid is not None:
            require(pid == observed_pid, "Application process exited or restarted during cold launch")
        elif pid is not None:
            observed_pid = pid
        foreground = foreground_activity(adb_text("shell", "dumpsys", "activity", "activities",
                                                  timeout=remaining_timeout(deadline, 5)))
        if pid is not None and foreground:
            stable_since = stable_since or time.monotonic()
            if time.monotonic() - stable_since >= 10:
                source, screenshot = None, None
                try:
                    source = read_fresh_ui_tree(name, diagnostics, deadline)
                except (ValueError, OSError, subprocess.SubprocessError) as error:
                    last_reason = str(error)
                # Capture even when the UI tree is unavailable, so a failed
                # attempt retains actual pixels instead of only a timeout.
                try:
                    screenshot = adb("exec-out", "screencap", "-p", timeout=remaining_timeout(deadline, 8)).stdout
                    (diagnostics / (name + ".png")).write_bytes(screenshot)
                except (ValueError, OSError, subprocess.SubprocessError) as error:
                    last_reason, screenshot = str(error), None
                try:
                    require(source is not None, last_reason)
                    tree = check_home_tree(source)
                    require(screenshot is not None, last_reason)
                    pixels = check_home_pixels(screenshot)
                    require(process_id(timeout=remaining_timeout(deadline, 5)) == observed_pid,
                            "Application process changed during home capture")
                    require(foreground_activity(adb_text("shell", "dumpsys", "activity", "activities",
                                                        timeout=remaining_timeout(deadline, 5))),
                            "Application left the foreground during home capture")
                    home_tree, home_pixels = tree, pixels
                    ready_seconds = round(time.monotonic() - launch_returned, 3)
                    break
                except LauncherBlocked:
                    raise
                except (ValueError, OSError, subprocess.SubprocessError) as error:
                    last_reason = str(error)
        else:
            stable_since = None
        time.sleep(min(1, max(0, deadline - time.monotonic())))
    require(observed_pid is not None and foreground and stable_since is not None
            and time.monotonic() - stable_since >= 10, "Main activity did not remain foreground for ten seconds")
    require(home_tree is not None and home_pixels is not None, "Home visibility check failed: " + last_reason[:1000])
    crashes = adb_text("logcat", "-b", "crash", "-d", "-v", "threadtime")
    events = adb_text("logcat", "-b", "events", "-d", "-v", "threadtime")
    (diagnostics / (name + "-crash.txt")).write_text(crashes[-100000:] + "\n")
    (diagnostics / (name + "-events.txt")).write_text(events[-100000:] + "\n")
    runtime = adb_text("logcat", "-b", "main", "-b", "system", "-d", "-v", "threadtime", "-t", "2000")
    (diagnostics / (name + "-main-system.txt")).write_text(runtime[-200000:] + "\n")
    check_crashes(crashes, events)
    require(process_id(timeout=10) == observed_pid and foreground_activity(adb_text("shell", "dumpsys", "activity", "activities", timeout=10)),
            "Application was no longer foreground after capture")
    return {"phase": name, "pid": observed_pid, "foreground_activity": foreground,
            "stable_seconds": 10, "crash_free": True, "screenshot": name + ".png",
            "home_visible_verified": True, "ready_seconds": ready_seconds, "ui_tree": name + "-ui.xml",
            "home_accessibility": home_tree, "home_pixels": home_pixels}


def check_device(expected_api):
    require(expected_api in ("35", "37"), "Unsupported emulator API")
    require(adb_text("get-serialno").startswith("emulator-"), "A dedicated emulator is required")
    qemu = [adb_text("shell", "getprop", prop) for prop in ("ro.kernel.qemu", "ro.boot.qemu")]
    actual_api = adb_text("shell", "getprop", "ro.build.version.sdk")
    require("1" in qemu and actual_api == expected_api
            and adb_text("shell", "getprop", "ro.product.cpu.abi") == "x86_64", "Unexpected emulator image")
    return actual_api


def finish_artifact(root, diagnostics, installed_hash, phases, api="37"):
    require(api in ("35", "37"), "Unsupported emulator API")
    receipt = read_artifact(root)
    require(installed_hash == receipt["apk"]["sha256"], "Installed APK hash differs from verified artifact")
    require(len(phases) == 2 and [item.get("phase") for item in phases] == ["first-cold-start", "second-cold-start"],
            "Both cold-start phases are required")
    require(all(type(item.get("pid")) is int and item["pid"] > 0 and item.get("crash_free") is True
                and item.get("home_visible_verified") is True
                and type(item.get("ready_seconds")) in (int, float) and 10 <= item["ready_seconds"] <= 60
                and item.get("stable_seconds", 0) >= 10
                and foreground_activity(item.get("foreground_activity", "")) for item in phases)
            and phases[0]["pid"] != phases[1]["pid"], "Two distinct stable processes are required")
    required_evidence = set()
    for item in phases:
        name = item["phase"]
        require(item.get("screenshot") == name + ".png", "Unexpected screenshot evidence")
        require(item.get("ui_tree") == name + "-ui.xml", "Unexpected UI tree evidence")
        png = diagnostics / item["screenshot"]
        require(png.is_file() and png.read_bytes().startswith(b"\x89PNG\r\n\x1a\n"), "Missing startup screenshot")
        check_home_pixels(png.read_bytes())
        check_home_tree((diagnostics / item["ui_tree"]).read_text())
        required_evidence.update(name + suffix for suffix in ("-start.txt", "-crash.txt", "-events.txt", ".png",
                                                             "-ui.xml", "-ui-dump.txt", "-main-system.txt"))
    require({path.name for path in diagnostics.iterdir()} == required_evidence, "Incomplete startup evidence")
    startup = {"source_commit": receipt["source_commit"], "workflow_run_id": receipt["workflow_run_id"],
               "workflow_run_attempt": receipt["workflow_run_attempt"], "application_id": APP_ID,
               "installed_apk_sha256": installed_hash, "device": f"disposable_api{api}_google_apis_x86_64_emulator",
               "device_install_verified": True, "cold_start_verified": True, "home_visible_verified": True, "phases": phases,
               "credentials_used": False, "ad_display_exercised": False, "purchase_exercised": False,
               "dom_or_membership_acceptance": False}
    for path in diagnostics.iterdir():
        require(path.is_file() and not path.is_symlink() and path.suffix in (".txt", ".png", ".xml"), "Unexpected startup evidence")
        require(not (root / path.name).exists(), "Startup evidence already exists")
        shutil.copyfile(path, root / path.name)
    (root / "test-ads-startup-receipt.json").write_text(json.dumps(startup, indent=2) + "\n")
    receipt.update({"device_install_verified": True, "cold_start_verified": True, "home_visible_verified": True,
                    "installed_apk_sha256": installed_hash, "startup_evidence": "test-ads-startup-receipt.json"})
    (root / RECEIPT).write_text(json.dumps(receipt, indent=2) + "\n")
    checksums = [f"{digest(path)}  {path.name}\n" for path in sorted(root.iterdir()) if path.name != "SHA256SUMS.txt"]
    (root / "SHA256SUMS.txt").write_text("".join(checksums))
    check_checksums(root)
    return startup


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--artifact", type=Path, required=True)
    parser.add_argument("--diagnostics", type=Path, required=True)
    parser.add_argument("--expected-api", choices=("35", "37"), default="37")
    args = parser.parse_args()
    root, diagnostics = args.artifact.resolve(), args.diagnostics.resolve()
    require(root != diagnostics and root not in diagnostics.parents and diagnostics not in root.parents,
            "Startup diagnostics must be separate from the APK artifact")
    diagnostics.mkdir(parents=True, exist_ok=False)
    emulator_verified = False
    try:
        receipt = read_artifact(root)
        device_api = check_device(args.expected_api)
        emulator_verified = True
        require(not adb_text("shell", "pm", "list", "packages", APP_ID), "Use a fresh emulator; never replace an installed app")
        if device_api == "35":
            wait_for_launcher(diagnostics, allow_restart=True)
        installed = adb_text("install", root / APK_NAME, timeout=90)
        require(installed.splitlines()[-1:] == ["Success"], "APK installation failed")
        packages = adb_text("shell", "pm", "path", APP_ID).splitlines()
        require(len(packages) == 1 and re.fullmatch(r"package:/data/app/[A-Za-z0-9_./=+~-]+/base\.apk", packages[0]),
                "Expected one installed base APK")
        with tempfile.TemporaryDirectory(prefix="vq-installed-test-ads-") as temporary:
            pulled = Path(temporary) / "base.apk"
            adb("pull", packages[0][len("package:"):], pulled)
            installed_hash = digest(pulled)
        require(installed_hash == receipt["apk"]["sha256"], "Installed base APK is not the verified APK")
        adb("logcat", "-b", "main", "-b", "system", "-b", "crash", "-b", "events", "-c")
        phases = [launch_phase(name, diagnostics) for name in ("first-cold-start", "second-cold-start")]
        result = finish_artifact(root, diagnostics, installed_hash, phases, device_api)
        print(json.dumps(result, indent=2))
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        if emulator_verified:
            preserve_failure_diagnostics(diagnostics)
        failure = {"stage": "test_ad_apk_startup_failed", "device_install_verified": False,
                   "cold_start_verified": False, "home_visible_verified": False, "reason": str(error)[:2000]}
        (diagnostics / "failure.json").write_text(json.dumps(failure, indent=2) + "\n")
        print(json.dumps(failure))
        raise SystemExit(1) from error


if __name__ == "__main__":
    main()
