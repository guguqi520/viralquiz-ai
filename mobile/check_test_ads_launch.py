"""Install the already verified demo-ad APK on one fresh emulator and cold-start it twice.

No Gradle build, login, consent action, advertising call or purchase is made.
Failure diagnostics never contain an APK; delivery gates change only on success.
"""
from pathlib import Path
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
import time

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
                "device_install_verified", "cold_start_verified", "ads_display_acceptance_complete",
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


def preserve_failure_diagnostics(diagnostics):
    # A failed assertion must still retain the actual Android format/crash
    # evidence. These are public logs from a fresh emulator with no login.
    for name, args in (
        ("failure-activity.txt", ("shell", "dumpsys", "activity", "activities")),
        ("failure-crash.txt", ("logcat", "-b", "crash", "-d", "-v", "threadtime")),
        ("failure-events.txt", ("logcat", "-b", "events", "-d", "-v", "threadtime")),
    ):
        try:
            result = adb(*args, allow_failure=True, timeout=10)
            value = result.stdout.decode("utf-8", errors="replace")
            if name == "failure-events.txt":
                value = "\n".join(line for line in value.splitlines() if APP_ID in line)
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


def process_id():
    result = adb("shell", "pidof", APP_ID, allow_failure=True)
    raw = result.stdout.decode("utf-8").strip()
    if result.returncode == 1 and not raw:
        return None
    require(result.returncode == 0 and re.fullmatch(r"[1-9][0-9]*", raw), "Unable to identify one application process")
    return int(raw)


def launch_phase(name, diagnostics):
    adb("shell", "am", "force-stop", APP_ID)
    require(process_id() is None, "Application did not stop before a cold start")
    started = adb_text("shell", "am", "start", "-W", "-n", COMPONENT)
    (diagnostics / (name + "-start.txt")).write_text(started[:10000] + "\n")
    require(re.search(r"(?m)^Status: ok\s*$", started), "Activity launch did not report success")
    deadline, stable_since, observed_pid, foreground = time.monotonic() + 40, None, None, None
    while time.monotonic() < deadline:
        pid = process_id()
        if observed_pid is not None:
            require(pid == observed_pid, "Application process exited or restarted during cold launch")
        elif pid is not None:
            observed_pid = pid
        foreground = foreground_activity(adb_text("shell", "dumpsys", "activity", "activities"))
        if pid is not None and foreground:
            stable_since = stable_since or time.monotonic()
            if time.monotonic() - stable_since >= 10:
                break
        else:
            stable_since = None
        time.sleep(1)
    require(observed_pid is not None and foreground and stable_since is not None
            and time.monotonic() - stable_since >= 10, "Main activity did not remain foreground for ten seconds")
    crashes = adb_text("logcat", "-b", "crash", "-d", "-v", "threadtime")
    events = adb_text("logcat", "-b", "events", "-d", "-v", "threadtime")
    (diagnostics / (name + "-crash.txt")).write_text(crashes[-100000:] + "\n")
    (diagnostics / (name + "-events.txt")).write_text("\n".join(line for line in events.splitlines() if APP_ID in line)[-100000:] + "\n")
    check_crashes(crashes, events)
    screenshot = adb("exec-out", "screencap", "-p").stdout
    require(screenshot.startswith(b"\x89PNG\r\n\x1a\n") and 128 < len(screenshot) < 16 * 1024 * 1024,
            "Invalid emulator screenshot")
    (diagnostics / (name + ".png")).write_bytes(screenshot)
    require(process_id() == observed_pid and foreground_activity(adb_text("shell", "dumpsys", "activity", "activities")),
            "Application was no longer foreground after capture")
    return {"phase": name, "pid": observed_pid, "foreground_activity": foreground,
            "stable_seconds": 10, "crash_free": True, "screenshot": name + ".png"}


def finish_artifact(root, diagnostics, installed_hash, phases):
    receipt = read_artifact(root)
    require(installed_hash == receipt["apk"]["sha256"], "Installed APK hash differs from verified artifact")
    require(len(phases) == 2 and [item.get("phase") for item in phases] == ["first-cold-start", "second-cold-start"],
            "Both cold-start phases are required")
    require(all(type(item.get("pid")) is int and item["pid"] > 0 and item.get("crash_free") is True
                and item.get("stable_seconds", 0) >= 10
                and foreground_activity(item.get("foreground_activity", "")) for item in phases)
            and phases[0]["pid"] != phases[1]["pid"], "Two distinct stable processes are required")
    required_evidence = set()
    for item in phases:
        name = item["phase"]
        require(item.get("screenshot") == name + ".png", "Unexpected screenshot evidence")
        png = diagnostics / item["screenshot"]
        require(png.is_file() and png.read_bytes().startswith(b"\x89PNG\r\n\x1a\n"), "Missing startup screenshot")
        required_evidence.update(name + suffix for suffix in ("-start.txt", "-crash.txt", "-events.txt", ".png"))
    require({path.name for path in diagnostics.iterdir()} == required_evidence, "Incomplete startup evidence")
    startup = {"source_commit": receipt["source_commit"], "workflow_run_id": receipt["workflow_run_id"],
               "workflow_run_attempt": receipt["workflow_run_attempt"], "application_id": APP_ID,
               "installed_apk_sha256": installed_hash, "device": "disposable_api37_google_apis_x86_64_emulator",
               "device_install_verified": True, "cold_start_verified": True, "phases": phases,
               "credentials_used": False, "ad_display_exercised": False, "purchase_exercised": False,
               "dom_or_membership_acceptance": False}
    for path in diagnostics.iterdir():
        require(path.is_file() and not path.is_symlink() and path.suffix in (".txt", ".png"), "Unexpected startup evidence")
        require(not (root / path.name).exists(), "Startup evidence already exists")
        shutil.copyfile(path, root / path.name)
    (root / "test-ads-startup-receipt.json").write_text(json.dumps(startup, indent=2) + "\n")
    receipt.update({"device_install_verified": True, "cold_start_verified": True,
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
    args = parser.parse_args()
    root, diagnostics = args.artifact.resolve(), args.diagnostics.resolve()
    require(root != diagnostics and root not in diagnostics.parents and diagnostics not in root.parents,
            "Startup diagnostics must be separate from the APK artifact")
    diagnostics.mkdir(parents=True, exist_ok=False)
    emulator_verified = False
    try:
        receipt = read_artifact(root)
        require(adb_text("get-serialno").startswith("emulator-"), "A dedicated emulator is required")
        qemu = [adb_text("shell", "getprop", prop) for prop in ("ro.kernel.qemu", "ro.boot.qemu")]
        require("1" in qemu and adb_text("shell", "getprop", "ro.build.version.sdk") == "37"
                and adb_text("shell", "getprop", "ro.product.cpu.abi") == "x86_64", "Unexpected emulator image")
        emulator_verified = True
        require(not adb_text("shell", "pm", "list", "packages", APP_ID), "Use a fresh emulator; never replace an installed app")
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
        adb("logcat", "-b", "crash", "-b", "events", "-c")
        phases = [launch_phase(name, diagnostics) for name in ("first-cold-start", "second-cold-start")]
        result = finish_artifact(root, diagnostics, installed_hash, phases)
        print(json.dumps(result, indent=2))
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        if emulator_verified:
            preserve_failure_diagnostics(diagnostics)
        failure = {"stage": "test_ad_apk_startup_failed", "device_install_verified": False,
                   "cold_start_verified": False, "reason": str(error)[:2000]}
        (diagnostics / "failure.json").write_text(json.dumps(failure, indent=2) + "\n")
        print(json.dumps(failure))
        raise SystemExit(1) from error


if __name__ == "__main__":
    main()
