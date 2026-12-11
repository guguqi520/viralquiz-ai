"""Launch the unsigned app on one available iPhone simulator; no account input."""
from pathlib import Path
import argparse
import hashlib
import json
import os
import plistlib
import subprocess
import time


def run(*args, **kwargs):
    return subprocess.run(args, check=True, text=True, capture_output=True, timeout=180, **kwargs).stdout.strip()


def main(app: Path, evidence: Path):
    app = app.resolve()
    evidence.mkdir(parents=True, exist_ok=True)
    info = plistlib.loads((app / "Info.plist").read_bytes())
    app_id = info["CFBundleIdentifier"]
    if app_id != "com.playviralquiz.mobile" or info.get("CFBundleSupportedPlatforms") != ["iPhoneSimulator"]:
        raise ValueError("Expected the simulator app, not an installable signed iPhone release")
    build = json.loads((app / "public/native-build.json").read_text())
    if build["status"] != "IOS_SIMULATOR_PREVIEW_GATED" or build["paid_access_enabled"] is not False:
        raise ValueError("Expected the purchase-disabled iOS bundle")
    devices = json.loads(run("xcrun", "simctl", "list", "devices", "available", "--json"))["devices"]
    candidates = [(runtime, device) for runtime, rows in devices.items() if ".iOS-27" in runtime
                  for device in rows if device.get("isAvailable") and device["name"].startswith("iPhone")]
    candidates.sort(key=lambda pair: (pair[1]["name"] != "iPhone 17", pair[0], pair[1]["name"]))
    if not candidates:
        raise ValueError("No available iOS 27 iPhone simulator on this runner")
    runtime, device = candidates[0]
    udid = device["udid"]
    try:
        if device["state"] != "Booted":
            run("xcrun", "simctl", "boot", udid)
        run("xcrun", "simctl", "bootstatus", udid, "-b")
        run("xcrun", "simctl", "install", udid, str(app))
        container = Path(run("xcrun", "simctl", "get_app_container", udid, app_id, "data"))
        probe = container / "Documents/ios-simulator-smoke.json"
        probe.unlink(missing_ok=True)
        env = os.environ.copy()
        env["SIMCTL_CHILD_VQ_SIMULATOR_SMOKE"] = "1"
        run("xcrun", "simctl", "launch", "--terminate-running-process", udid, app_id, env=env)
        deadline = time.monotonic() + 90
        while not probe.is_file() and time.monotonic() < deadline:
            time.sleep(0.5)
        if not probe.is_file():
            raise RuntimeError("Simulator app did not report public runtime readiness")
        report = json.loads(probe.read_text())
        (evidence / "public-smoke.json").write_text(json.dumps(report, indent=2) + "\n")
        if report.get("passed") is not True or report.get("session_absent") is not True:
            raise RuntimeError("Simulator public runtime checks failed")
        time.sleep(0.5)
        run("xcrun", "simctl", "io", udid, "screenshot", str((evidence / "iphone-home.png").resolve()))
        archive = (evidence / "ViralQuiz-iOS-simulator-not-for-store.zip").resolve()
        run("ditto", "-c", "-k", "--keepParent", str(app), str(archive))
        receipt = {"source_commit": build["source_commit"], "app_id": app_id,
                   "version": info["CFBundleShortVersionString"], "build": info["CFBundleVersion"],
                   "device": device["name"], "runtime": runtime,
                   "xcode": run("xcodebuild", "-version"),
                   "simulator_sdk": run("xcrun", "--sdk", "iphonesimulator", "--show-sdk-version"),
                   "archive_sha256": hashlib.sha256(archive.read_bytes()).hexdigest(),
                   "public_launch_passed": True, "authenticated_play_tested": False,
                   "purchases_enabled": False, "storekit_purchase_tested": False,
                   "signed_distribution": False, "store_submission_ready": False}
        (evidence / "build-receipt.json").write_text(json.dumps(receipt, indent=2) + "\n")
        print(json.dumps(receipt, indent=2))
    finally:
        subprocess.run(["xcrun", "simctl", "shutdown", udid], capture_output=True, timeout=60)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--app", required=True, type=Path)
    parser.add_argument("--evidence", required=True, type=Path)
    args = parser.parse_args()
    main(args.app, args.evidence)
