"""Launch the unsigned app on one available iPhone simulator; no account input."""
from pathlib import Path
import argparse
import hashlib
import json
import os
import plistlib
import shutil
import subprocess
import time

import ios_app_names
from run_ios_store_screenshots import PUBLIC_LOCALES, launch_output_evidence, retain_progress, utc_now


def run(*args, **kwargs):
    try:
        return subprocess.run(args, check=True, text=True, capture_output=True, timeout=180, **kwargs).stdout.strip()
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as error:
        diagnostic = error.stderr or ""
        if isinstance(diagnostic, bytes):
            diagnostic = diagnostic.decode(errors="replace")
        if diagnostic:
            print(diagnostic[-4000:], flush=True)
        raise


def wait_report(probe: Path) -> dict:
    deadline = time.monotonic() + 180
    while not probe.is_file() and time.monotonic() < deadline:
        time.sleep(0.5)
    if not probe.is_file():
        raise RuntimeError("Simulator app did not report public runtime readiness")
    return json.loads(probe.read_text())


def retain_runtime_evidence(container: Path, evidence: Path, receipt: dict) -> None:
    retain_progress(container, evidence / "ios-simulator-smoke-progress.json", evidence, receipt)
    completed = []
    failures = []
    for locale in PUBLIC_LOCALES:
        source = container / "Documents" / ("iphone-home-" + locale + ".png")
        try:
            if not source.exists():
                continue
            if (source.is_symlink() or not source.is_file() or
                    not source.resolve().is_relative_to(container.resolve()) or source.stat().st_size > 20 * 1024 * 1024):
                raise ValueError("Unexpected completed locale snapshot")
            target = evidence / source.name
            if target.is_symlink():
                raise ValueError("Snapshot evidence target must be local")
            shutil.copy2(source, target)
            completed.append({"locale": locale, "file": target.name,
                "sha256": hashlib.sha256(target.read_bytes()).hexdigest(), "bytes": target.stat().st_size,
                "original_app_snapshot_bytes": True, "standalone_acceptance": False})
        except Exception as error:
            failures.append({"locale": locale, "failure_type": type(error).__name__})
    if completed:
        receipt["retained_locale_snapshots"] = completed
    if failures:
        receipt["locale_snapshot_retention_failures"] = failures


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
    localized_names = ios_app_names.verify(app, info)
    devices = json.loads(run("xcrun", "simctl", "list", "devices", "available", "--json"))["devices"]
    sdk = run("xcrun", "--sdk", "iphonesimulator", "--show-sdk-version")
    sdk_runtime = "com.apple.CoreSimulator.SimRuntime.iOS-" + sdk.replace(".", "-")
    candidates = [(runtime, device) for runtime, rows in devices.items() if ".iOS-27" in runtime
                  for device in rows if device.get("isAvailable") and device["name"].startswith("iPhone")
                  and "Duo" not in device["name"]]
    # This preview needs one ordinary phone screenshot, not multi-display QA.
    # SDK and runtime versions are recorded separately and need not be identical.
    candidates.sort(key=lambda pair: (pair[1]["name"] != "iPhone 17", pair[0] != sdk_runtime, pair[0], pair[1]["name"]))
    if not candidates:
        raise ValueError("No available single-screen iOS 27 iPhone simulator on this runner")
    runtime, device = candidates[0]
    udid = device["udid"]
    archive = (evidence / "ViralQuiz-iOS-simulator-not-for-store.zip").resolve()
    run("ditto", "-c", "-k", "--keepParent", str(app), str(archive))
    receipt = {"localized_app_names": localized_names, "source_commit": build["source_commit"], "app_id": app_id,
               "version": info["CFBundleShortVersionString"], "build": info["CFBundleVersion"],
               "device": device["name"], "runtime": runtime,
               "xcode": run("xcodebuild", "-version"), "simulator_sdk": sdk,
               "archive_sha256": hashlib.sha256(archive.read_bytes()).hexdigest(),
               "status": "built_not_launched", "app_launched": False,
               "public_launch_passed": False, "screenshot_captured": False,
               "authenticated_play_tested": False, "purchases_enabled": False,
               "storekit_purchase_tested": False, "signed_distribution": False,
               "store_submission_ready": False}
    receipt_file = evidence / "build-receipt.json"
    receipt_file.write_text(json.dumps(receipt, indent=2) + "\n")
    stage = "simulator_boot"
    print(json.dumps({"stage": stage, "device": device["name"], "runtime": runtime,
                      "simulator_sdk": sdk, "boot_deadline_seconds": 600}), flush=True)
    container = None
    try:
        if device["state"] != "Booted":
            run("xcrun", "simctl", "boot", udid)
        # Cold first boot includes runtime migration. Keep its progress visible,
        # with a bounded deadline; a timeout never counts as app acceptance.
        subprocess.run(["xcrun", "simctl", "bootstatus", udid, "-b"], check=True, timeout=600)
        stage = "app_install"
        run("xcrun", "simctl", "install", udid, str(app))
        container = Path(run("xcrun", "simctl", "get_app_container", udid, app_id, "data"))
        probe = container / "Documents/ios-simulator-smoke.json"
        probe.unlink(missing_ok=True)
        (container / "Documents/ios-simulator-smoke-progress.json").unlink(missing_ok=True)
        env = os.environ.copy()
        env["SIMCTL_CHILD_VQ_SIMULATOR_SMOKE"] = "1"
        stage = "app_launch"
        receipt["launch_started_at_utc"] = utc_now()
        receipt_file.write_text(json.dumps(receipt, indent=2) + "\n")
        try:
            launched = run("xcrun", "simctl", "launch", "--terminate-running-process", udid, app_id, env=env)
            receipt.update(status="app_launched", app_launched=True, launch_output=launch_output_evidence(launched, app_id))
        finally:
            receipt["launch_completed_at_utc"] = utc_now()
            receipt_file.write_text(json.dumps(receipt, indent=2) + "\n")
        stage = "public_runtime_checks"
        receipt.update(report_wait_started_at_utc=utc_now(), report_wait_deadline_seconds=180)
        receipt_file.write_text(json.dumps(receipt, indent=2) + "\n")
        try:
            report = wait_report(probe)
        finally:
            receipt["report_wait_completed_at_utc"] = utc_now()
            receipt_file.write_text(json.dumps(receipt, indent=2) + "\n")
        (evidence / "public-smoke.json").write_text(json.dumps(report, indent=2) + "\n")
        if report.get("passed") is not True or report.get("session_absent") is not True:
            raise RuntimeError("Simulator public runtime checks failed")
        homes = report.get("seven_language_home_checks", [])
        if ({row.get("locale") for row in homes} != {"en", "zh-CN", "ja", "es", "fr", "de", "pt-BR"}
                or any(row.get("illustrated_home_passed") is not True or row.get("native_safe_area_passed") is not True for row in homes)
                or report.get("illustrated_navigation_passed") is not True
                or report.get("game_back_passed") is not True or report.get("more_direct_games_back_passed") is not True):
            raise RuntimeError("Simulator illustrated shell checks are incomplete")
        focus = report.get("sign_in_focus_checks", {})
        if (any(focus.get(key) is not True for key in ("input_focus_passed", "tabbar_hidden_while_focused", "tabbar_restored_after_blur"))
                or focus.get("credentials_entered") is not False):
            raise RuntimeError("Simulator empty sign-in input focus checks are incomplete")
        receipt.update(status="public_checks_passed", public_launch_passed=True)
        receipt.update(illustrated_home_locales=sorted(row["locale"] for row in homes),
                       illustrated_navigation_passed=True, game_back_passed=True,
                       native_safe_area_passed=True,
                       sign_in_input_focus_passed=True, software_keyboard_verified=False,
                       control_activation=report["control_activation"])
        retain_runtime_evidence(container, evidence, receipt)
        receipt_file.write_text(json.dumps(receipt, indent=2) + "\n")
        stage = "public_screenshot"
        time.sleep(0.5)
        run("xcrun", "simctl", "io", udid, "screenshot", str((evidence / "iphone-home.png").resolve()))
        receipt.update(status="preview_complete", screenshot_captured=True)
        receipt_file.write_text(json.dumps(receipt, indent=2) + "\n")
        print(json.dumps(receipt, indent=2))
    except Exception as error:
        receipt.update(failure_stage=stage, failure_type=type(error).__name__)
        if container is not None:
            retain_runtime_evidence(container, evidence, receipt)
        if "launch_started_at_utc" in receipt and "diagnostic_screenshot_attempted" not in receipt:
            # Includes launch/report timeouts, before simulator cleanup.
            # Preserve the full original system frame on a failed safety check.
            # This is diagnostic evidence, never a passing preview screenshot.
            receipt["diagnostic_screenshot_attempted"] = True
            diagnostic = evidence / "iphone-home-diagnostic.png"
            try:
                run("xcrun", "simctl", "io", udid, "screenshot", "--type=png", str(diagnostic.resolve()))
                receipt["diagnostic_screenshot"] = {
                    "file": diagnostic.name, "sha256": hashlib.sha256(diagnostic.read_bytes()).hexdigest(),
                    "bytes": diagnostic.stat().st_size, "original_simctl_bytes": True,
                    "resized_or_composited": False, "purpose": "Failed public runtime check; not an accepted preview"}
            except Exception as diagnostic_error:
                receipt["diagnostic_screenshot_failure_type"] = type(diagnostic_error).__name__
        receipt_file.write_text(json.dumps(receipt, indent=2) + "\n")
        raise
    finally:
        try:
            result = subprocess.run(["xcrun", "simctl", "shutdown", udid], capture_output=True, timeout=60)
            cleanup = "completed" if result.returncode == 0 else "nonzero_exit"
        except (subprocess.TimeoutExpired, OSError) as error:
            cleanup = type(error).__name__
        receipt["simulator_cleanup"] = cleanup
        receipt_file.write_text(json.dumps(receipt, indent=2) + "\n")
        print(json.dumps({"simulator_cleanup": cleanup}), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--app", required=True, type=Path)
    parser.add_argument("--evidence", required=True, type=Path)
    args = parser.parse_args()
    main(args.app, args.evidence)
