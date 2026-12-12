"""Capture actual signed-out homepage JPEG candidates on disposable simulators.

This lane does not sign, archive, upload an app, enter accounts, or enable IAP.
Every captured image is the original simctl JPEG, with a source/runtime receipt.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
import math
import os
from pathlib import Path
import plistlib
import re
import struct
import subprocess
import time
import uuid

BUNDLE_ID = "com.playviralquiz.mobile"
LOCALES = {"en": "en-US", "zh-CN": "zh-Hans"}
SIZES = {"iphone": {(1179, 2556), (1206, 2622)}, "ipad": {(2064, 2752), (2048, 2732)}}
# Exact ordinary/medium models exclude SE, e, Air, Plus, Max and multi-display devices.
IPHONES = ("iPhone 17", "iPhone 16", "iPhone 15", "iPhone 17 Pro", "iPhone 16 Pro", "iPhone 15 Pro", "iPhone 14 Pro")
REQUIRED_CHECKS = ("passed", "session_absent", "no_horizontal_overflow", "native_purchase_gate_closed",
                   "local_routes_valid", "native_navigation_boundary_passed", "home_localized",
                   "illustrated_home_passed", "native_safe_area_passed")
REPORT_FIELDS = REQUIRED_CHECKS + ("locale", "requested_locale", "document_locale", "page_path", "scheme", "host",
                                  "screen_width", "screen_height", "device_pixel_ratio", "origin", "url_origin",
                                  "inspection_mode", "failure", "control_activation", "viewport_width", "header_top",
                                  "tab_content_bottom", "safe_area_top", "safe_area_bottom", "native_safe_area_measurement",
                                  "layout_diagnostics", "before_locale_selection_layout_diagnostics", "locale_document",
                                  "document_time_origin", "document_ready_state", "web_view_loading", "layout_stable_samples")
GEOMETRY_FIELDS = {"native_safe_area_measurement", "layout_diagnostics", "before_locale_selection_layout_diagnostics"}


def geometry_evidence(value):
    """Keep only numeric layout observations, never DOM text, URLs or account fields."""
    if not isinstance(value, dict):
        return None
    numbers = {"schema_version", "x", "y", "width", "height", "top", "left", "bottom", "right", "scroll_y",
               "inner_height", "document_client_height", "offset_top", "page_top", "scale",
               "header_top_in_window", "tab_content_bottom_in_window", "css_to_native_scale"}
    containers = {"web", "native", "controller", "web_view", "window", "visual_viewport", "main_bounds",
                  "header_bounds", "brand_bounds", "frame", "bounds", "safe_area_insets", "scroll_view",
                  "content_inset", "adjusted_content_inset", "content_offset", "frame_in_window"}
    clean = {}
    for key, item in value.items():
        if key in numbers and type(item) in (int, float) and math.isfinite(item):
            clean[key] = item
        elif key in containers and (item is None or isinstance(item, dict)):
            clean[key] = geometry_evidence(item)
        elif key == "units" and item in ("points", "css_pixels"):
            clean[key] = item
        elif key == "adjustment_mode" and item in ("automatic", "scrollableAxes", "never", "always", "unknown"):
            clean[key] = item
        elif key == "main_padding_top" and isinstance(item, str) and re.fullmatch(r"\d+(?:\.\d+)?px", item):
            clean[key] = item
        elif key == "unavailable" and item is True:
            clean[key] = True
    return clean


def report_evidence(report: dict) -> dict:
    if not isinstance(report, dict):
        return {"passed": False, "failure": "invalid_runtime_report"}
    clean = {key: geometry_evidence(report[key]) if key in GEOMETRY_FIELDS else report[key]
             for key in REPORT_FIELDS if key in report}
    if "locale_document" in clean:
        observed = clean["locale_document"]
        clean["locale_document"] = {key: value for key, value in observed.items()
            if (key in ("reload_requested", "new_document_observed") and type(value) is bool) or
               (key in ("before_time_origin", "time_origin") and type(value) in (int, float) and math.isfinite(value)) or
               (key == "document_ready_state" and value == "complete")} if isinstance(observed, dict) else {}
    return clean


def run(*args: str, timeout: int = 180, **kwargs) -> str:
    try:
        return subprocess.run(args, check=True, text=True, capture_output=True, timeout=timeout, **kwargs).stdout.strip()
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as error:
        diagnostic = error.stderr or ""
        if isinstance(diagnostic, bytes):
            diagnostic = diagnostic.decode(errors="replace")
        if diagnostic:
            print(diagnostic[-2000:], flush=True)
        raise


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def write_json(path: Path, value: dict) -> None:
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False, sort_keys=True) + "\n")


def encoded_version(value: str) -> int:
    if not isinstance(value, str) or not re.fullmatch(r"\d+(?:\.\d+){0,2}", value):
        raise ValueError("Expected a numeric runtime version")
    parts = [int(part) for part in value.split(".")]
    if any(part > 255 for part in parts):
        raise ValueError("Runtime version component is out of range")
    parts += [0] * (3 - len(parts))
    return (parts[0] << 16) | (parts[1] << 8) | parts[2]


def select_devices(runtimes: list[dict], device_types: list[dict], installed_devices: dict,
                   minimum_ios: str, simulator_sdk: str) -> list[dict]:
    minimum = encoded_version(minimum_ios)
    maximum = encoded_version(simulator_sdk)
    if not isinstance(installed_devices, dict):
        raise ValueError("Missing actual installed device pair inventory")
    observed_pairs = {(runtime, row["deviceTypeIdentifier"])
                      for runtime, rows in installed_devices.items()
                      if isinstance(runtime, str) and isinstance(rows, list)
                      for row in rows if isinstance(row, dict) and row.get("isAvailable") is True and
                      isinstance(row.get("deviceTypeIdentifier"), str) and
                      row["deviceTypeIdentifier"].startswith("com.apple.CoreSimulator.SimDeviceType.")}
    available = [row for row in runtimes if row.get("isAvailable") is True and
                 # Hardware-specific runtimes (for example ...iOS-27-2-iPhone19-4)
                 # cannot host an ordinary iPhone or iPad even when version bounds match.
                 re.fullmatch(r"com\.apple\.CoreSimulator\.SimRuntime\.iOS-\d+(?:-\d+){0,2}",
                              str(row.get("identifier", ""))) and
                 minimum <= encoded_version(row.get("version")) <= maximum]
    available.sort(key=lambda row: encoded_version(row["version"]), reverse=True)
    selected = []
    for display in SIZES:
        candidates = []
        for device in device_types:
            name, identifier = device.get("name", ""), device.get("identifier", "")
            if not isinstance(identifier, str) or not identifier.startswith("com.apple.CoreSimulator.SimDeviceType."):
                continue
            if display == "iphone":
                if name not in IPHONES:
                    continue
                rank = IPHONES.index(name)
            else:
                match = re.fullmatch(r"iPad (Pro|Air) 13-inch \(M(\d+)\)", name)
                if not match:
                    continue
                rank = (0 if match[1] == "Pro" else 100) - int(match[2])
            lower, upper = device.get("minRuntimeVersion", 0), device.get("maxRuntimeVersion", 0xffffffff)
            if type(lower) is not int or type(upper) is not int or not 0 <= lower <= upper:
                raise ValueError("Invalid installed device type compatibility bounds")
            for runtime in available:
                if (runtime["identifier"], identifier) in observed_pairs and lower <= encoded_version(runtime["version"]) <= upper:
                    candidates.append((rank, -encoded_version(runtime["version"]), identifier, device, runtime))
                    break
        if not candidates:
            raise ValueError("No observed available simulator type/runtime pair within capture bounds for " + display)
        _, _, _, device, runtime = min(candidates, key=lambda item: item[:3])
        selected.append({"display": display, "device_name": device["name"], "device_type": device["identifier"],
                         "runtime_identifier": runtime["identifier"], "runtime_version": runtime["version"],
                         "runtime_build": runtime.get("buildversion"), "available_installed_pair_observed": True,
                         "ephemeral": True})
    return selected


def inspect_app(app: Path, expected_commit: str) -> dict:
    if not re.fullmatch(r"[a-f0-9]{40}", expected_commit):
        raise ValueError("An exact expected source commit is required")
    info = plistlib.loads((app / "Info.plist").read_bytes())
    build = json.loads((app / "public/native-build.json").read_text())
    if (info.get("CFBundleIdentifier") != BUNDLE_ID or info.get("CFBundleSupportedPlatforms") != ["iPhoneSimulator"] or
            set(info.get("UIDeviceFamily", [])) != {1, 2}):
        raise ValueError("Expected an iPhone+iPad simulator app")
    if (build.get("source_commit") != expected_commit or build.get("status") != "IOS_SIMULATOR_PREVIEW_GATED" or
            build.get("paid_access_enabled") is not False or build.get("store_submission_ready") is not False or
            build.get("native_billing") != "apple_storekit2_catalog_only" or build.get("platform") != "ios"):
        raise ValueError("Simulator app is not the exact purchase-disabled candidate")
    encoded_version(info.get("MinimumOSVersion", ""))
    executable = info.get("CFBundleExecutable", "")
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", executable) or not (app / executable).is_file():
        raise ValueError("Simulator app executable is missing")
    public = app / "public"
    manifest = []
    for path in sorted(public.rglob("*")):
        if path.is_symlink() or not path.resolve().is_relative_to(public.resolve()):
            raise ValueError("Unexpected link in the prepared public bundle")
        if path.is_file():
            manifest.append({"path": path.relative_to(public).as_posix(), "sha256": sha(path)})
    return {"source_commit": expected_commit, "bundle_identifier": BUNDLE_ID,
            "version": info["CFBundleShortVersionString"], "build_number": info["CFBundleVersion"],
            "minimum_ios": info["MinimumOSVersion"], "device_families": info["UIDeviceFamily"],
            "executable_sha256": sha(app / executable), "native_build_sha256": sha(public / "native-build.json"),
            "public_files_manifest_sha256": hashlib.sha256(json.dumps(manifest, sort_keys=True).encode()).hexdigest(),
            "public_files_count": len(manifest), "debug_simulator_build": True}


def validate_report(report: dict, locale: str) -> dict:
    if locale not in LOCALES:
        raise ValueError("Unsupported capture locale")
    if not isinstance(report, dict) or any(report.get(key) is not True for key in REQUIRED_CHECKS):
        raise ValueError("Actual app homepage checks failed")
    if (any(report.get(key) != locale for key in ("locale", "requested_locale", "document_locale")) or
            report.get("inspection_mode") != "store_capture" or
            report.get("scheme") != "capacitor:" or report.get("host") != "localhost" or
            report.get("page_path") not in ("/", "/index.html")):
        raise ValueError("Actual app locale or local homepage differs from the requested capture")
    for key in ("screen_width", "screen_height", "device_pixel_ratio"):
        value = report.get(key)
        if type(value) not in (int, float) or not 0 < value <= 5000:
            raise ValueError("Missing actual simulator screen metrics")
    clean = report_evidence(report)
    document = clean.get("locale_document") or {}
    previous, current = document.get("before_time_origin"), document.get("time_origin")
    if (document.get("reload_requested") is not True or document.get("new_document_observed") is not True or
            any(type(value) not in (int, float) or not math.isfinite(value) or value <= 0 for value in (previous, current)) or
            previous == current or current != report.get("document_time_origin") or
            document.get("document_ready_state") != "complete" or report.get("document_ready_state") != "complete" or
            report.get("web_view_loading") is not False or type(report.get("layout_stable_samples")) is not int or
            not 3 <= report["layout_stable_samples"] <= 160):
        raise ValueError("Capture did not observe a completed new locale document with settled geometry")
    for name in ("layout_diagnostics", "before_locale_selection_layout_diagnostics"):
        observed = clean.get(name) or {}
        web, native = observed.get("web") or {}, observed.get("native") or {}
        window, view = native.get("window") or {}, native.get("web_view") or {}
        if (observed.get("schema_version") != 1 or web.get("units") != "css_pixels" or native.get("units") != "points" or
                "scroll_y" not in web or "main_padding_top" not in web or not web.get("header_bounds") or
                not window.get("safe_area_insets") or not view.get("frame_in_window") or not view.get("scroll_view")):
            raise ValueError("Missing actual homepage safe-area geometry")
    # Never copy unexpected account/session fields into downloadable evidence.
    return clean


def jpeg_dimensions(path: Path) -> tuple[int, int]:
    raw = path.read_bytes()
    if not raw.startswith(b"\xff\xd8") or not raw.endswith(b"\xff\xd9"):
        raise ValueError("Capture is not a complete JPEG")
    offset = 2
    while offset + 4 <= len(raw):
        if raw[offset] != 0xff:
            raise ValueError("Invalid JPEG marker")
        while offset < len(raw) and raw[offset] == 0xff:
            offset += 1
        if offset >= len(raw):
            break
        marker = raw[offset]
        offset += 1
        if marker in (0xda, 0xd9):
            break
        if marker in (0x01, *range(0xd0, 0xd8)):
            continue
        if offset + 2 > len(raw):
            break
        length = struct.unpack(">H", raw[offset:offset + 2])[0]
        if length < 2 or offset + length > len(raw):
            raise ValueError("Truncated JPEG segment")
        if marker in (0xc0, 0xc1, 0xc2):
            if length < 8 or raw[offset + 2] != 8 or raw[offset + 7] != 3:
                raise ValueError("Expected an 8-bit three-channel JPEG")
            height, width = struct.unpack(">HH", raw[offset + 3:offset + 7])
            return width, height
        offset += length
    raise ValueError("JPEG has no supported image frame")


def validate_capture(path: Path, display: str, report: dict) -> dict:
    width, height = jpeg_dimensions(path)
    if (width, height) not in SIZES[display]:
        raise ValueError("Actual screenshot size is outside the planned App Store display class")
    actual = (report["screen_width"] * report["device_pixel_ratio"], report["screen_height"] * report["device_pixel_ratio"])
    if actual != (width, height):
        raise ValueError("JPEG pixels do not match the screen reported by the running app")
    return {"width": width, "height": height, "format": "jpeg", "alpha": False, "sha256": sha(path),
            "bytes": path.stat().st_size, "original_simctl_bytes": True, "resized_or_composited": False}


def wait_report(probe: Path) -> dict:
    deadline = time.monotonic() + 90
    while not probe.is_file() and time.monotonic() < deadline:
        time.sleep(0.5)
    if not probe.is_file():
        raise RuntimeError("App did not report homepage readiness")
    return json.loads(probe.read_text())


def verify_created_device(devices: dict, udid: str, selected: dict, name: str) -> dict:
    matches = [(runtime, device) for runtime, rows in devices.items() for device in rows
               if str(device.get("udid", "")).upper() == udid]
    if len(matches) != 1:
        raise ValueError("Created simulator does not have one actual runtime record")
    runtime, device = matches[0]
    if (runtime != selected["runtime_identifier"] or device.get("deviceTypeIdentifier") != selected["device_type"] or
            device.get("name") != name or device.get("state") != "Booted" or device.get("isAvailable") is not True):
        raise ValueError("Actual booted simulator differs from the created capture device")
    return {"runtime_identifier": runtime, "device_type": device["deviceTypeIdentifier"],
            "state": device["state"], "is_available": True, "created_name": name}


def read_created_device(udid: str, selected: dict, name: str, row: dict, save) -> dict:
    """Allow one transient post-boot inventory timeout, never an identity mismatch."""
    row["status"] = "verifying_simulator_identity"
    row["identity_read_attempts"] = []
    for attempt in (1, 2):
        started = time.monotonic()
        record = {"attempt": attempt, "started_at_utc": utc_now(), "timeout_seconds": 180, "outcome": "reading"}
        row["identity_read_attempts"].append(record)
        save()
        print(json.dumps({"stage": row["status"], "device": selected["device_name"],
                          "locale": row.get("locale"), **record}), flush=True)
        try:
            devices = json.loads(run("xcrun", "simctl", "list", "devices", "--json", timeout=180))["devices"]
            observed = verify_created_device(devices, udid, selected, name)
        except subprocess.TimeoutExpired:
            record["outcome"] = "timed_out"
            if attempt == 2:
                raise
        except Exception as error:
            record.update(outcome="failed", failure_type=type(error).__name__)
            raise
        else:
            record["outcome"] = "verified"
            return observed
        finally:
            record.update(completed_at_utc=utc_now(), duration_seconds=round(time.monotonic() - started, 3))
            save()
            print(json.dumps({"stage": row["status"], "device": selected["device_name"],
                              "locale": row.get("locale"), **record}), flush=True)
        time.sleep(2)
    raise RuntimeError("Simulator identity could not be read")


def capture_case(app: Path, evidence: Path, selected: dict, locale: str, row: dict, save) -> None:
    if locale not in LOCALES:
        raise ValueError("Unsupported capture locale")
    output = evidence / LOCALES[locale]
    output.mkdir(exist_ok=True)
    image = output / (selected["display"] + "-home.jpg")
    smoke = output / (selected["display"] + "-home-smoke.json")
    if image.exists() or smoke.exists():
        raise FileExistsError("Candidate evidence already exists")
    udid = None
    try:
        row.update(status="creating_simulator", started_at_utc=utc_now(), locale=locale, store_locale=LOCALES[locale], **selected)
        save()
        name = "ViralQuiz-StoreCapture-" + uuid.uuid4().hex[:12]
        created = run("xcrun", "simctl", "create", name, selected["device_type"], selected["runtime_identifier"])
        # Only IDs returned from this invocation's create command are ever operated on.
        udid = str(uuid.UUID(created)).upper()
        row.update(simulator_udid=udid, status="booting_simulator")
        save()
        print(json.dumps({"stage": row["status"], "device": selected["device_name"], "locale": locale}), flush=True)
        run("xcrun", "simctl", "boot", udid)
        run("xcrun", "simctl", "bootstatus", udid, "-b", timeout=600)
        row["simulator_boot_completed_at_utc"] = utc_now()
        row["observed_device"] = read_created_device(udid, selected, name, row, save)
        row["status"] = "installing_app"
        save()
        print(json.dumps({"stage": row["status"], "device": selected["device_name"], "locale": locale}), flush=True)
        run("xcrun", "simctl", "install", udid, str(app))
        container = Path(run("xcrun", "simctl", "get_app_container", udid, BUNDLE_ID, "data"))
        if not container.is_absolute() or not container.is_dir():
            raise ValueError("Fresh simulator app container was not found")
        probe = container / "Documents/ios-simulator-smoke.json"
        if probe.exists():
            raise ValueError("Fresh simulator unexpectedly contains an earlier runtime report")
        env = {key: value for key, value in os.environ.items() if not key.startswith("SIMCTL_CHILD_")}
        env.update(SIMCTL_CHILD_VQ_SIMULATOR_SMOKE="1", SIMCTL_CHILD_VQ_SIMULATOR_MODE="store_capture",
                   SIMCTL_CHILD_VQ_SIMULATOR_LOCALE=locale)
        row["status"] = "checking_homepage"
        save()
        print(json.dumps({"stage": row["status"], "device": selected["device_name"], "locale": locale}), flush=True)
        run("xcrun", "simctl", "launch", udid, BUNDLE_ID, env=env)
        raw_report = wait_report(probe)
        # Persist failed geometry before validation; it must not disappear on an overlap.
        write_json(smoke, report_evidence(raw_report))
        row.update(smoke_receipt=smoke.relative_to(evidence).as_posix(), smoke_sha256=sha(smoke), public_launch_passed=False)
        save()
        try:
            report = validate_report(raw_report, locale)
        except ValueError:
            diagnostic = output / (selected["display"] + "-home-diagnostic.jpg")
            try:
                run("xcrun", "simctl", "io", udid, "screenshot", "--type=jpeg", str(diagnostic))
                width, height = jpeg_dimensions(diagnostic)
                row.update(diagnostic_image=diagnostic.relative_to(evidence).as_posix(), diagnostic_capture={
                    "width": width, "height": height, "sha256": sha(diagnostic), "bytes": diagnostic.stat().st_size,
                    "format": "jpeg", "alpha": False, "original_simctl_bytes": True, "resized_or_composited": False,
                    "purpose": "Failed homepage check; not a store screenshot candidate"})
            except Exception as error:
                row["diagnostic_capture_failure_type"] = type(error).__name__
            save()
            raise
        row.update(public_launch_passed=True, status="capturing_jpeg")
        save()
        print(json.dumps({"stage": row["status"], "device": selected["device_name"], "locale": locale}), flush=True)
        # Let the validated WebKit frame reach the display. No page/image modification.
        time.sleep(0.5)
        run("xcrun", "simctl", "io", udid, "screenshot", "--type=jpeg", str(image))
        row.update(image=image.relative_to(evidence).as_posix(), capture=validate_capture(image, selected["display"], report),
                   captured_at_utc=utc_now(), status="captured_candidate")
    except Exception as error:
        row.update(failure_stage=row.get("status"), failure_type=type(error).__name__, status="failed")
        raise
    finally:
        if udid:
            cleanup = {}
            for action in ("shutdown", "delete"):
                try:
                    run("xcrun", "simctl", action, udid, timeout=60)
                    cleanup[action] = "completed"
                except Exception as error:
                    cleanup[action] = type(error).__name__
            row["simulator_cleanup"] = cleanup
        row["completed_at_utc"] = utc_now()
        save()
    if row.get("simulator_cleanup", {}).get("delete") != "completed":
        raise RuntimeError("Disposable simulator cleanup did not complete")


def main(app: Path, evidence: Path, expected_commit: str) -> None:
    app = app.resolve()
    if evidence.is_symlink() or (evidence.exists() and any(evidence.iterdir())):
        raise FileExistsError("Use a new empty evidence directory")
    evidence = evidence.resolve()
    if evidence.is_relative_to(app) or app.is_relative_to(evidence):
        raise ValueError("Evidence must be outside the app bundle")
    build = inspect_app(app, expected_commit)
    evidence.mkdir(parents=True, exist_ok=True)
    receipt = {"schema_version": "vq_ios_store_screenshot_candidates_v1", "status": "preparing", "started_at_utc": utc_now(),
               "build": build, "captures": [], "candidate_assets_only": True,
               "authenticated_play_tested": False, "purchases_enabled": False, "storekit_purchase_tested": False,
               "signed_distribution": False, "app_archive_uploaded": False, "store_submission_ready": False,
               "visual_review_complete": False, "scope": "Signed-out homepage only; not a final release portfolio"}
    save = lambda: write_json(evidence / "capture-receipt.json", receipt)
    save()
    try:
        runtimes = json.loads(run("xcrun", "simctl", "list", "runtimes", "--json"))["runtimes"]
        types = json.loads(run("xcrun", "simctl", "list", "devicetypes", "--json"))["devicetypes"]
        installed = json.loads(run("xcrun", "simctl", "list", "devices", "available", "--json"))["devices"]
        sdk = run("xcrun", "--sdk", "iphonesimulator", "--show-sdk-version")
        # Read existing pairs only as selection evidence. Every capture creates
        # a new owned simulator; existing names/UDIDs are never used or copied.
        selected = select_devices(runtimes, types, installed, build["minimum_ios"], sdk)
        receipt.update(xcode=run("xcodebuild", "-version"),
                       simulator_sdk=sdk, runtime_selection_policy="installed_generic_ios_not_newer_than_simulator_sdk",
                       device_pair_selection_policy="observed_available_installed_pairs_only",
                       pair_inventory_command="xcrun simctl list devices available --json",
                       selected_devices=selected, status="capturing")
        save()
        for locale in LOCALES:
            for device in selected:
                row = {}
                receipt["captures"].append(row)
                capture_case(app, evidence, device, locale, row, save)
        receipt["status"] = "four_homepage_candidates_captured"
    except Exception as error:
        receipt.update(status="failed", failure_type=type(error).__name__)
        raise
    finally:
        receipt["completed_at_utc"] = utc_now()
        save()
        print(json.dumps({"status": receipt["status"], "source_commit": expected_commit,
                          "captures": len([row for row in receipt["captures"] if row.get("status") == "captured_candidate"]),
                          "store_submission_ready": False}), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", required=True, type=Path)
    parser.add_argument("--evidence", required=True, type=Path)
    parser.add_argument("--expected-commit", required=True)
    args = parser.parse_args()
    main(args.app, args.evidence, args.expected_commit)
