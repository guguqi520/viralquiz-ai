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
import signal
import struct
import subprocess
import time
import uuid

import ios_app_names

BUNDLE_ID = "com.playviralquiz.mobile"
COMMAND_CLEANUP_SECONDS = 5
# GitHub can report an unstarted capture as abandoned. Keep its failure receipt.
MATRIX_RESULTS = ("success", "failure", "cancelled", "skipped", "abandoned")
LOCALES = {"en": "en-US", "zh-CN": "zh-Hans"}
SIZES = {"iphone": {(1179, 2556), (1206, 2622)}, "ipad": {(2064, 2752), (2048, 2732)}}
CAPTURE_CASES = {"en-US-iphone": ("en", "iphone"), "en-US-ipad": ("en", "ipad"),
                 "zh-Hans-iphone": ("zh-CN", "iphone"), "zh-Hans-ipad": ("zh-CN", "ipad")}
CANDIDATE_FALSE_FLAGS = ("authenticated_play_tested", "purchases_enabled", "storekit_purchase_tested",
                         "signed_distribution", "app_archive_uploaded", "store_submission_ready", "visual_review_complete")
PROFILE_FIELDS = ("display", "device_name", "device_type", "runtime_identifier", "runtime_version", "runtime_build",
                  "available_installed_pair_observed", "ephemeral")
COMMON_BUILD_FIELDS = ("source_commit", "bundle_identifier", "version", "build_number", "minimum_ios", "device_families",
                       "native_build_sha256", "public_files_manifest_sha256", "public_files_count", "debug_simulator_build")
# Exact ordinary/medium models exclude SE, e, Air, Plus, Max and multi-display devices.
IPHONES = ("iPhone 17", "iPhone 16", "iPhone 15", "iPhone 17 Pro", "iPhone 16 Pro", "iPhone 15 Pro", "iPhone 14 Pro")
STORE_REPORT_WAIT_SECONDS = 160  # 130 s on-device observer plus launch and receipt overhead
REQUIRED_CHECKS = ("passed", "session_absent", "no_horizontal_overflow", "native_purchase_gate_closed",
                   "local_routes_valid", "native_navigation_boundary_passed", "home_localized",
                   "illustrated_home_passed", "native_safe_area_passed")
REPORT_FIELDS = REQUIRED_CHECKS + ("locale", "requested_locale", "document_locale", "page_path", "scheme", "host",
                                  "screen_width", "screen_height", "device_pixel_ratio", "origin", "url_origin",
                                  "inspection_mode", "failure", "control_activation", "viewport_width", "header_top",
                                  "tab_content_bottom", "safe_area_top", "safe_area_bottom", "native_safe_area_measurement",
                                  "layout_diagnostics", "before_locale_selection_layout_diagnostics", "locale_document",
                                  "document_id", "document_time_origin", "document_ready_state", "web_view_loading", "layout_stable_samples",
                                  "failed_phase", "seven_language_home_checks", "readiness_diagnostics", "navigation_diagnostics")
GEOMETRY_FIELDS = {"native_safe_area_measurement", "layout_diagnostics", "before_locale_selection_layout_diagnostics"}
PUBLIC_LOCALES = ("en", "zh-CN", "ja", "es", "fr", "de", "pt-BR")
PROGRESS_SCHEMA = "vq_ios_simulator_smoke_progress_v1"
PROGRESS_MAX_BYTES = 1024 * 1024
PROGRESS_PHASES = {
    "starting", "final_receipt", "capture_initial_home_wait", "capture_initial_home_inspect", "capture_baseline_layout", "capture_inspect",
    "all_games_visible_without_nested_disclosure",
    "reset_english_inspect", "more_open_request", "more_open_wait", "nested_more_open_request", "nested_more_open_wait",
    "nested_back_request", "nested_back_wait", "more_back_request", "more_back_wait", "memory_entry_request",
    "memory_entry_wait", "memory_back_request", "memory_back_inspect", "logic_login_request", "logic_login_inspect",
    "logic_signin_continuation", "premium_request", "premium_inspect", "plans_account_action", "account_request",
    "account_inspect", "signin_form_wait", "signin_focus_request", "signin_focus_wait", "signin_focus_layout",
    "signin_blur_request", "signin_blur_wait", "signin_blur_layout", "final_home_request", "final_home_inspect",
    "evidence_serialization", "evidence_write",
}
READINESS_FLAGS = {
    "document_complete", "document_identity_matches", "path_matches", "native_runtime_present",
    "locale_runtime_present", "locale_ready", "locale_matches", "locale_query_required", "locale_query_matches",
    "selector_present", "header_present", "tabbar_present", "native_plugin_present", "native_readiness_present", "home_required", "art_complete",
    "art_has_width", "featured_cards_ready", "document_locale_matches", "selector_locale_matches",
    "hero_title_matches", "daily_note_matches", "web_view_loading", "inspection_ready",
}
READINESS_ENUMS = {
    "document_ready_state": {"loading", "interactive", "complete", "unavailable"},
    "native_bridge_state": {"not_requested", "plugin_missing", "readiness_missing", "pending", "closed", "invalid", "unavailable"},
    "javascript_evaluation": {"not_attempted", "returned", "error", "timed_out"},
}
READINESS_BLOCKERS = READINESS_FLAGS | {"native_bridge_state", "layout_stable_samples", "javascript_evaluation"}
NAVIGATION_ENUMS = {
    "stage": {"idle", "received", "skipped_prevented", "skipped_route", "skipped_mode", "home_failed", "scheduled",
              "cancelled", "guard_changed", "reset_requested", "reset_returned", "scroll_failed"},
    "action": {"none", "native_back", "wheel", "touchmove", "pointerdown", "keydown", "pagehide", "superseded"},
    "mode_at_attempt": {"home", "extra", "quiz", "result", "other", "unavailable"},
    "mode": {"home", "extra", "quiz", "result", "other", "unavailable"},
}


def valid_document_id(value) -> bool:
    """An observer-owned, per-Document UUID; wall-clock samples are diagnostics only."""
    return isinstance(value, str) and re.fullmatch(
        r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", value) is not None


def navigation_evidence(value) -> dict:
    """Observe the iOS return lifecycle without granting acceptance or retaining arbitrary data."""
    if not isinstance(value, dict) or type(value.get("schema_version")) is not int or value["schema_version"] != 1:
        return {}
    clean = {"schema_version": 1}
    for key, choices in NAVIGATION_ENUMS.items():
        item = value.get(key)
        if isinstance(item, str) and item in choices:
            clean[key] = item
    attempt = value.get("attempt")
    if type(attempt) is int and 0 <= attempt <= 10**9:
        clean["attempt"] = attempt
    for key in ("home_callable", "microtask_completed"):
        if type(value.get(key)) is bool:
            clean[key] = value[key]
    for key in ("scroll_y", "scroll_before_request", "scroll_after_request", "requested_scroll_y"):
        item = value.get(key)
        if key in value and item is None:
            clean[key] = None
        elif type(item) in (int, float) and abs(item) <= 10**9 and math.isfinite(item):
            if key != "requested_scroll_y" or item == 0:
                clean[key] = item
    return clean


def readiness_evidence(value) -> dict:
    """Retain explicit inspection predicates without page text, query data or exceptions."""
    if not isinstance(value, dict) or type(value.get("schema_version")) is not int or value["schema_version"] != 1:
        return {}
    clean = {"schema_version": 1}
    for key in READINESS_FLAGS:
        if key in value and (type(value[key]) is bool or value[key] is None):
            clean[key] = value[key]
    for key, choices in READINESS_ENUMS.items():
        item = value.get(key)
        if isinstance(item, str) and item in choices:
            clean[key] = item
    for key in ("document_id", "expected_document_id"):
        if key in value and (value[key] is None or valid_document_id(value[key])):
            clean[key] = value[key]
    for key in ("document_time_origin", "expected_document_time_origin"):
        item = value.get(key)
        if key in value and item is None:
            clean[key] = None
        elif type(item) in (int, float) and 0 < item <= 10**15 and math.isfinite(item):
            clean[key] = item
    item = value.get("layout_stable_samples")
    if type(item) is int and 0 <= item <= 10000:
        clean["layout_stable_samples"] = item
    blocked = value.get("blocked_predicates")
    if isinstance(blocked, list):
        clean["blocked_predicates"] = list(dict.fromkeys(
            item for item in blocked[:32] if isinstance(item, str) and item in READINESS_BLOCKERS))
    return clean


def progress_phase(value) -> bool:
    if not isinstance(value, str) or len(value) > 80:
        return False
    locales = r"(?:en|zh_cn|ja|es|fr|de|pt_br)"
    return value in PROGRESS_PHASES or bool(re.fullmatch(
        r"(?:(?:capture|reset_english|home_" + locales + r")_(?:locale_selector|locale_identity|locale_request|locale_new_document)"
        r"|home_" + locales + r"_(?:inspect|snapshot))", value))


def geometry_evidence(value, depth=0):
    """Keep only numeric layout observations, never DOM text, URLs or account fields."""
    if not isinstance(value, dict) or depth > 8:
        return None
    numbers = {"schema_version", "x", "y", "width", "height", "top", "left", "bottom", "right", "scroll_y",
               "inner_height", "document_client_height", "offset_top", "page_top", "scale",
               "header_top_in_window", "tab_content_bottom_in_window", "css_to_native_scale"}
    containers = {"web", "native", "controller", "web_view", "window", "visual_viewport", "main_bounds",
                  "header_bounds", "brand_bounds", "frame", "bounds", "safe_area_insets", "scroll_view",
                  "content_inset", "adjusted_content_inset", "content_offset", "frame_in_window"}
    clean = {}
    for key, item in value.items():
        if key in numbers and type(item) in (int, float) and abs(item) <= 1_000_000_000 and math.isfinite(item):
            clean[key] = item
        elif key in containers and (item is None or isinstance(item, dict)):
            clean[key] = geometry_evidence(item, depth + 1)
        elif key == "units" and item in ("points", "css_pixels"):
            clean[key] = item
        elif key == "adjustment_mode" and item in ("automatic", "scrollableAxes", "never", "always", "unknown"):
            clean[key] = item
        elif key == "main_padding_top" and isinstance(item, str) and len(item) <= 32 and re.fullmatch(r"\d+(?:\.\d+)?px", item):
            clean[key] = item
        elif key == "unavailable" and item is True:
            clean[key] = True
    return clean


def report_evidence(report: dict) -> dict:
    if not isinstance(report, dict):
        return {"passed": False, "failure": "invalid_runtime_report"}
    clean = {key: geometry_evidence(report[key]) if key in GEOMETRY_FIELDS else report[key]
             for key in REPORT_FIELDS if key in report}
    if "document_id" in clean and not valid_document_id(clean["document_id"]):
        del clean["document_id"]
    if "document_time_origin" in clean:
        value = clean["document_time_origin"]
        if value is not None and (type(value) not in (int, float) or not 0 < value <= 10**15 or not math.isfinite(value)):
            del clean["document_time_origin"]
    if "locale_document" in clean:
        observed = clean["locale_document"]
        clean["locale_document"] = {key: value for key, value in observed.items()
            if (key in ("reload_requested", "new_document_observed") and type(value) is bool) or
               (key in ("before_document_id", "document_id") and valid_document_id(value)) or
               (key in ("before_time_origin", "time_origin") and type(value) in (int, float) and 0 < value <= 10**15 and math.isfinite(value)) or
               (key == "document_ready_state" and value == "complete")} if isinstance(observed, dict) else {}
    if "failed_phase" in clean and not progress_phase(clean["failed_phase"]):
        del clean["failed_phase"]
    if "seven_language_home_checks" in clean:
        clean["seven_language_home_checks"] = completed_home_evidence(clean["seven_language_home_checks"])
    if "readiness_diagnostics" in clean:
        clean["readiness_diagnostics"] = readiness_evidence(clean["readiness_diagnostics"])
    if "navigation_diagnostics" in clean:
        clean["navigation_diagnostics"] = navigation_evidence(clean["navigation_diagnostics"])
    return clean


def completed_home_evidence(homes) -> list[dict]:
    clean = []
    if not isinstance(homes, list):
        return clean
    for report in homes[:7]:
        if not isinstance(report, dict) or report.get("locale") not in PUBLIC_LOCALES:
            continue
        home = {"locale": report["locale"]}
        for key in REQUIRED_CHECKS + ("web_view_loading",):
            if type(report.get(key)) is bool:
                home[key] = report[key]
        for key in ("document_locale", "requested_locale"):
            if report.get(key) in PUBLIC_LOCALES:
                home[key] = report[key]
        for key in ("viewport_width", "header_top", "tab_content_bottom", "safe_area_top", "safe_area_bottom",
                    "screen_width", "screen_height", "device_pixel_ratio", "document_time_origin", "layout_stable_samples"):
            item = report.get(key)
            bound = 10**15 if key == "document_time_origin" else 10**9
            if type(item) in (int, float) and abs(item) <= bound and math.isfinite(item):
                home[key] = item
        if report.get("document_ready_state") == "complete":
            home["document_ready_state"] = "complete"
        if valid_document_id(report.get("document_id")):
            home["document_id"] = report["document_id"]
        for key in GEOMETRY_FIELDS:
            if isinstance(report.get(key), dict):
                home[key] = geometry_evidence(report[key])
        if "readiness_diagnostics" in report:
            home["readiness_diagnostics"] = readiness_evidence(report["readiness_diagnostics"])
        if "navigation_diagnostics" in report:
            home["navigation_diagnostics"] = navigation_evidence(report["navigation_diagnostics"])
        clean.append(home)
    return clean


def progress_evidence(value: dict) -> dict:
    """Progress is bounded diagnostic evidence and can never grant acceptance."""
    if not isinstance(value, dict) or value.get("schema_version") != PROGRESS_SCHEMA:
        raise ValueError("Unexpected simulator progress schema")
    clean = {"schema_version": PROGRESS_SCHEMA, "final_acceptance": False}
    if progress_phase(value.get("phase")):
        clean["phase"] = value["phase"]
    failure = value.get("failure")
    if isinstance(failure, str) and re.fullmatch(r"[a-z0-9_]{1,120}", failure):
        clean["failure"] = failure
    if value.get("phase_status") in ("started", "completed", "failed"):
        clean["phase_status"] = value["phase_status"]
    if value.get("inspection_mode") in ("store_capture", "ordinary_preview"):
        clean["inspection_mode"] = value["inspection_mode"]
    for key in ("requested_locale", "current_locale"):
        if value.get(key) in PUBLIC_LOCALES or value.get(key) is None:
            clean[key] = value.get(key)
    if value.get("current_page") in ("index.html", "member-login.html", "plans.html", None):
        clean["current_page"] = value.get("current_page")
    if type(value.get("phase_sequence")) is int and 0 <= value["phase_sequence"] <= 10000:
        clean["phase_sequence"] = value["phase_sequence"]
    for key in ("elapsed_seconds", "phase_elapsed_seconds"):
        item = value.get(key)
        if type(item) in (int, float) and 0 <= item <= 86400 and math.isfinite(item):
            clean[key] = item
    checks = value.get("completed_checks")
    if isinstance(checks, list):
        clean["completed_checks"] = [item for item in checks[:128] if progress_phase(item)]
    for key in ("native_layout", "layout_diagnostics"):
        if isinstance(value.get(key), dict):
            clean[key] = geometry_evidence(value[key])
    if isinstance(value.get("completed_home_checks"), list):
        clean["completed_home_checks"] = completed_home_evidence(value["completed_home_checks"])
    if "readiness_diagnostics" in value:
        clean["readiness_diagnostics"] = readiness_evidence(value["readiness_diagnostics"])
    if "navigation_diagnostics" in value:
        clean["navigation_diagnostics"] = navigation_evidence(value["navigation_diagnostics"])
    return clean


def retain_progress(container: Path, destination: Path, evidence: Path, receipt: dict) -> None:
    """A missing or malformed progress file must not replace the original failure."""
    source = container / "Documents/ios-simulator-smoke-progress.json"
    try:
        if not source.exists():
            return
        if source.is_symlink() or not source.is_file() or not source.resolve().is_relative_to(container.resolve()):
            raise ValueError("Progress must remain inside the app container")
        if destination.is_symlink():
            raise ValueError("Progress evidence target must be local")
        if source.stat().st_size > PROGRESS_MAX_BYTES:
            raise ValueError("Simulator progress is too large")
        clean = progress_evidence(json.loads(source.read_text()))
        destination.write_text(json.dumps(clean, indent=2, sort_keys=True, allow_nan=False) + "\n")
        receipt["observer_progress"] = {"file": destination.relative_to(evidence).as_posix(),
            "sha256": sha(destination), "bytes": destination.stat().st_size, "final_acceptance": False}
    except Exception as error:
        receipt["observer_progress_retention_failure_type"] = type(error).__name__


def launch_output_evidence(output: str, app_id: str) -> dict:
    """Retain only simctl's bundle/PID shape, never arbitrary launch output."""
    match = re.fullmatch(re.escape(app_id) + r": ([1-9][0-9]{0,9})", output.strip())
    if match and int(match[1]) <= 2**31 - 1:
        return {"output_shape": "bundle_identifier_pid", "pid": int(match[1])}
    return {"output_shape": "empty" if not output.strip() else "unrecognized"}


def command_diagnostic(value: str) -> None:
    # Logging during failure/cancellation must not replace the primary error.
    try:
        print(value, flush=True)
    except BaseException:
        pass


def stop_owned_command(process: subprocess.Popen) -> dict:
    """Stop only this client's new process group; reap only its direct child."""
    result = {"client_pid": process.pid, "wait_timeout_seconds": COMMAND_CLEANUP_SECONDS}
    # Do not poll before signaling: poll can reap the leader and release its PID.
    # A completed/reaped leader no longer establishes safe group ownership.
    if process.returncode is None:
        try:
            os.killpg(process.pid, signal.SIGKILL)
            result["group_signal"] = "sent"
        except ProcessLookupError:
            result["group_signal"] = "not_found"
        except BaseException as error:
            result["group_signal"] = type(error).__name__
        if result["group_signal"] != "sent":
            try:
                process.kill()
                result["client_signal"] = "requested"
            except BaseException as error:
                result["client_signal"] = type(error).__name__
        try:
            process.wait(timeout=COMMAND_CLEANUP_SECONDS)
            result["wait"] = "completed"
        except BaseException as error:
            result["wait"] = type(error).__name__
    else:
        result.update(group_signal="skipped_already_reaped", wait="already_reaped")
    result["client_reaped"] = process.returncode is not None
    # Do not drain again: a descendant may retain a pipe after the client dies.
    for name in ("stdout", "stderr"):
        stream = getattr(process, name, None)
        if stream is not None:
            try:
                stream.close()
            except BaseException as error:
                result[name + "_close_error"] = type(error).__name__
    return result


def run(*args: str, timeout: int = 180, **kwargs) -> str:
    # Popen construction and kernel operations cannot promise a hard wall-clock
    # bound. The workflow has a separate capture-step limit and retention step.
    # Avoid subprocess.run/Popen's context manager: their timeout exit can wait
    # without a timeout for a killed POSIX child.
    process = subprocess.Popen(args, text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                               start_new_session=True, **kwargs)
    try:
        stdout, stderr = process.communicate(timeout=timeout)
    except BaseException as error:
        cleanup = stop_owned_command(process)
        command_diagnostic(json.dumps({"command_cleanup": cleanup}, sort_keys=True))
        if isinstance(error, subprocess.TimeoutExpired):
            diagnostic = error.stderr or ""
            if isinstance(diagnostic, bytes):
                diagnostic = diagnostic.decode(errors="replace")
            if diagnostic:
                command_diagnostic(diagnostic[-2000:])
        raise
    # Successful communicate has closed the pipes and reaped the direct child.
    if process.returncode:
        error = subprocess.CalledProcessError(process.returncode, args, output=stdout, stderr=stderr)
        if stderr:
            command_diagnostic(stderr[-2000:])
        raise error
    return stdout.strip()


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
                   minimum_ios: str, simulator_sdk: str, *, displays=("iphone", "ipad")) -> list[dict]:
    if not displays or len(set(displays)) != len(displays) or any(display not in SIZES for display in displays):
        raise ValueError("Unsupported or duplicate requested display")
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
    for display in displays:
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
    return {"localized_app_names": ios_app_names.verify(app, info),
            "source_commit": expected_commit, "bundle_identifier": BUNDLE_ID,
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
    previous, current = document.get("before_document_id"), document.get("document_id")
    if (document.get("reload_requested") is not True or document.get("new_document_observed") is not True or
            not all(valid_document_id(value) for value in (previous, current)) or
            previous == current or current != clean.get("document_id") or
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
    deadline = time.monotonic() + STORE_REPORT_WAIT_SECONDS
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
    container = None
    try:
        row.update(status="creating_simulator", started_at_utc=utc_now(), locale=locale, store_locale=LOCALES[locale],
                   app_launched=False, public_launch_passed=False, **selected)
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
        if probe.exists() or (container / "Documents/ios-simulator-smoke-progress.json").exists():
            raise ValueError("Fresh simulator unexpectedly contains an earlier runtime report")
        env = {key: value for key, value in os.environ.items() if not key.startswith("SIMCTL_CHILD_")}
        env.update(SIMCTL_CHILD_VQ_SIMULATOR_SMOKE="1", SIMCTL_CHILD_VQ_SIMULATOR_MODE="store_capture",
                   SIMCTL_CHILD_VQ_SIMULATOR_LOCALE=locale)
        row["status"] = "checking_homepage"
        row["launch_started_at_utc"] = utc_now()
        save()
        print(json.dumps({"stage": row["status"], "device": selected["device_name"], "locale": locale}), flush=True)
        try:
            launched = run("xcrun", "simctl", "launch", udid, BUNDLE_ID, env=env)
            row.update(app_launched=True, launch_output=launch_output_evidence(launched, BUNDLE_ID))
        finally:
            row["launch_completed_at_utc"] = utc_now()
            save()
        row.update(report_wait_started_at_utc=utc_now(), report_wait_deadline_seconds=STORE_REPORT_WAIT_SECONDS)
        save()
        try:
            raw_report = wait_report(probe)
        finally:
            row["report_wait_completed_at_utc"] = utc_now()
            save()
        # Persist failed geometry before validation; it must not disappear on an overlap.
        write_json(smoke, report_evidence(raw_report))
        row.update(smoke_receipt=smoke.relative_to(evidence).as_posix(), smoke_sha256=sha(smoke), public_launch_passed=False)
        save()
        report = validate_report(raw_report, locale)
        row.update(public_launch_passed=True, status="capturing_jpeg")
        save()
        print(json.dumps({"stage": row["status"], "device": selected["device_name"], "locale": locale}), flush=True)
        # Let the validated WebKit frame reach the display. No page/image modification.
        time.sleep(0.5)
        run("xcrun", "simctl", "io", udid, "screenshot", "--type=jpeg", str(image))
        row.update(image=image.relative_to(evidence).as_posix(), capture=validate_capture(image, selected["display"], report),
                   captured_at_utc=utc_now(), status="captured_candidate")
        retain_progress(container, output / (selected["display"] + "-home-progress.json"), evidence, row)
    except Exception as error:
        row.update(failure_stage=row.get("status"), failure_type=type(error).__name__, status="failed")
        if container is not None:
            retain_progress(container, output / (selected["display"] + "-home-progress.json"), evidence, row)
        if udid and "launch_started_at_utc" in row and "diagnostic_capture_attempted" not in row:
            # Includes launch/report timeouts. Keep the original system frame
            # before deleting the owned simulator; never turn it into a candidate.
            row["diagnostic_capture_attempted"] = True
            diagnostic = output / (selected["display"] + "-home-diagnostic.jpg")
            try:
                run("xcrun", "simctl", "io", udid, "screenshot", "--type=jpeg", str(diagnostic))
                width, height = jpeg_dimensions(diagnostic)
                row.update(diagnostic_image=diagnostic.relative_to(evidence).as_posix(), diagnostic_capture={
                    "width": width, "height": height, "sha256": sha(diagnostic), "bytes": diagnostic.stat().st_size,
                    "format": "jpeg", "alpha": False, "original_simctl_bytes": True, "resized_or_composited": False,
                    "purpose": "Failed runtime check; not a store screenshot candidate"})
            except Exception as diagnostic_error:
                row["diagnostic_capture_failure_type"] = type(diagnostic_error).__name__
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


class CollectionValidationError(ValueError):
    """A fixed public failure code, never an exception containing downloaded data."""


def collection_require(condition: bool, code: str) -> None:
    if not condition:
        raise CollectionValidationError(code)


def strict_json(path: Path) -> dict:
    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                raise CollectionValidationError("duplicate_json_key")
            result[key] = value
        return result

    def constant(_value):
        raise CollectionValidationError("non_finite_json_number")

    def finite_float(value):
        number = float(value)
        collection_require(math.isfinite(number), "non_finite_json_number")
        return number

    collection_require(path.is_file() and not path.is_symlink() and path.stat().st_size <= PROGRESS_MAX_BYTES,
                       "invalid_or_oversized_json_file")
    result = json.loads(path.read_text(), object_pairs_hook=pairs, parse_constant=constant, parse_float=finite_float)
    collection_require(isinstance(result, dict), "json_object_required")
    return result


def artifact_name(expected_commit: str, case: str) -> str:
    return "viralquiz-ios-store-case-" + expected_commit + "-" + case


def validate_case_artifact(root: Path, case: str, expected_commit: str) -> dict:
    """Recheck original case evidence; this does not attest an App Store-ready build."""
    locale, display = CAPTURE_CASES[case]
    store_locale = LOCALES[locale]
    image_path = store_locale + "/" + display + "-home.jpg"
    smoke_path = store_locale + "/" + display + "-home-smoke.json"
    progress_path = store_locale + "/" + display + "-home-progress.json"
    allowed_files = {"capture-receipt.json", image_path, smoke_path, progress_path}
    collection_require(root.is_dir() and not root.is_symlink(), "missing_or_linked_case_artifact")
    resolved = root.resolve()
    for path in root.rglob("*"):
        collection_require(not path.is_symlink() and path.resolve().is_relative_to(resolved), "linked_or_escaping_case_path")
        relative = path.relative_to(root).as_posix()
        collection_require((path.is_file() and relative in allowed_files) or
                           (path.is_dir() and relative == store_locale), "unexpected_case_path")
    receipt = strict_json(root / "capture-receipt.json")
    collection_require(receipt.get("schema_version") == "vq_ios_store_screenshot_candidates_v1" and
                       receipt.get("status") == "one_homepage_candidate_captured" and
                       receipt.get("request_scope") == "single_case" and receipt.get("requested_cases") == [case] and
                       type(receipt.get("expected_capture_count")) is int and receipt["expected_capture_count"] == 1,
                       "case_scope_or_completion_mismatch")
    collection_require(receipt.get("candidate_assets_only") is True and
                       all(receipt.get(key) is False for key in CANDIDATE_FALSE_FLAGS), "candidate_boundary_mismatch")
    collection_require(not receipt.get("failure_type"), "failed_case_receipt")
    build = receipt.get("build")
    collection_require(isinstance(build, dict), "missing_build_receipt")
    collection_require(build.get("source_commit") == expected_commit and build.get("bundle_identifier") == BUNDLE_ID and
                       build.get("debug_simulator_build") is True, "source_or_build_mode_mismatch")
    families = build.get("device_families")
    collection_require(isinstance(families, list) and len(families) == 2 and
                       all(type(value) is int for value in families) and set(families) == {1, 2}, "device_family_mismatch")
    for key in ("executable_sha256", "native_build_sha256", "public_files_manifest_sha256"):
        collection_require(isinstance(build.get(key), str) and re.fullmatch(r"[a-f0-9]{64}", build[key]) is not None,
                           "invalid_build_digest")
    collection_require(type(build.get("public_files_count")) is int and build["public_files_count"] > 0,
                       "invalid_public_file_count")
    for key in ("version", "build_number"):
        collection_require(isinstance(build.get(key), str) and re.fullmatch(r"\d+(?:\.\d+){0,2}", build[key]) is not None,
                           "invalid_build_version")
    minimum = encoded_version(build.get("minimum_ios"))
    sdk = receipt.get("simulator_sdk")
    maximum = encoded_version(sdk)
    xcode = receipt.get("xcode")
    collection_require(isinstance(xcode, str) and len(xcode) <= 160 and
                       re.fullmatch(r"Xcode \d+(?:\.\d+){0,2}\nBuild version [A-Za-z0-9]+", xcode) is not None,
                       "invalid_toolchain_profile")
    collection_require(receipt.get("runtime_selection_policy") == "installed_generic_ios_not_newer_than_simulator_sdk" and
                       receipt.get("device_pair_selection_policy") == "observed_available_installed_pairs_only" and
                       receipt.get("pair_inventory_command") == "xcrun simctl list devices available --json",
                       "selection_policy_mismatch")
    rows, selected = receipt.get("captures"), receipt.get("selected_devices")
    collection_require(isinstance(rows, list) and len(rows) == 1 and isinstance(rows[0], dict) and
                       isinstance(selected, list) and len(selected) == 1 and isinstance(selected[0], dict),
                       "case_row_count_mismatch")
    row = rows[0]
    collection_require(row.get("case") == case and row.get("locale") == locale and row.get("store_locale") == store_locale and
                       row.get("display") == display and row.get("status") == "captured_candidate" and
                       row.get("app_launched") is True and row.get("public_launch_passed") is True,
                       "case_row_identity_or_acceptance_mismatch")
    collection_require(not any(key in row for key in ("failure_type", "failure_stage", "diagnostic_image",
                                                     "diagnostic_capture", "diagnostic_capture_attempted")),
                       "diagnostic_or_failed_capture")
    profile = {key: row.get(key) for key in PROFILE_FIELDS}
    collection_require(json.dumps(profile, sort_keys=True) == json.dumps(selected[0], sort_keys=True) and profile["ephemeral"] is True and
                       profile["available_installed_pair_observed"] is True, "selected_profile_mismatch")
    name, device_type = profile["device_name"], profile["device_type"]
    collection_require(isinstance(name, str) and
                       (name in IPHONES if display == "iphone" else re.fullmatch(r"iPad (Pro|Air) 13-inch \(M\d+\)", name)),
                       "unsupported_device_profile")
    collection_require(isinstance(device_type, str) and
                       re.fullmatch(r"com\.apple\.CoreSimulator\.SimDeviceType\.[A-Za-z0-9().-]+", device_type) is not None,
                       "invalid_device_type")
    runtime_id, runtime_version = profile["runtime_identifier"], profile["runtime_version"]
    collection_require(isinstance(runtime_id, str) and
                       re.fullmatch(r"com\.apple\.CoreSimulator\.SimRuntime\.iOS-\d+(?:-\d+){0,2}", runtime_id) is not None,
                       "non_generic_runtime")
    version = encoded_version(runtime_version)
    collection_require(minimum <= version <= maximum and
                       encoded_version(runtime_id.split(".iOS-", 1)[1].replace("-", ".")) == version,
                       "runtime_outside_capture_bounds")
    collection_require(isinstance(profile["runtime_build"], str) and
                       re.fullmatch(r"[A-Za-z0-9.-]{1,80}", profile["runtime_build"]) is not None, "invalid_runtime_build")
    observed, cleanup = row.get("observed_device"), row.get("simulator_cleanup")
    collection_require(isinstance(observed, dict) and observed.get("runtime_identifier") == runtime_id and
                       observed.get("device_type") == device_type and observed.get("state") == "Booted" and
                       observed.get("is_available") is True, "observed_device_mismatch")
    created_name, udid = observed.get("created_name"), row.get("simulator_udid")
    collection_require(isinstance(created_name, str) and
                       re.fullmatch(r"ViralQuiz-StoreCapture-[a-f0-9]{12}", created_name) is not None and
                       isinstance(udid, str) and
                       re.fullmatch(r"[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}", udid) is not None,
                       "invalid_owned_simulator_identity")
    # Deletion is the existing capture gate. Preserve a shutdown failure even
    # when deletion succeeded; do not introduce a stricter cleanup condition.
    collection_require(isinstance(cleanup, dict) and cleanup.get("delete") == "completed" and
                       isinstance(cleanup.get("shutdown"), str) and
                       re.fullmatch(r"[A-Za-z]{1,80}", cleanup["shutdown"]) is not None, "owned_cleanup_incomplete")
    attempts = row.get("identity_read_attempts")
    collection_require(isinstance(attempts, list) and 1 <= len(attempts) <= 2 and
                       all(isinstance(item, dict) and type(item.get("attempt")) is int and item["attempt"] == index + 1 and
                           item.get("outcome") == ("verified" if index == len(attempts) - 1 else "timed_out")
                           for index, item in enumerate(attempts)), "identity_read_not_verified")
    collection_require(row.get("image") == image_path and row.get("smoke_receipt") == smoke_path,
                       "unexpected_candidate_path")
    smoke_file, image_file = root / smoke_path, root / image_path
    raw = strict_json(smoke_file)
    collection_require(row.get("smoke_sha256") == sha(smoke_file), "smoke_digest_mismatch")
    collection_require(not raw.get("failure") and not raw.get("failed_phase"), "failed_smoke_report")
    clean = validate_report(raw, locale)
    actual_image = validate_capture(image_file, display, clean)
    collection_require(json.dumps(row.get("capture"), sort_keys=True) == json.dumps(actual_image, sort_keys=True),
                       "image_evidence_mismatch")
    observed_progress = None
    progress_file = root / progress_path
    collection_require(progress_file.exists() == ("observer_progress" in row), "orphan_or_missing_progress_file")
    if "observer_progress" in row:
        raw_progress = strict_json(progress_file)
        collection_require(raw_progress.get("schema_version") == PROGRESS_SCHEMA and
                           raw_progress.get("final_acceptance") is False, "invalid_progress_boundary")
        observed_progress = {"file": progress_path, "sha256": sha(progress_file),
                             "bytes": progress_file.stat().st_size, "final_acceptance": False}
        collection_require(json.dumps(row["observer_progress"], sort_keys=True) == json.dumps(observed_progress, sort_keys=True),
                           "progress_evidence_mismatch")
    result = {"case": case, "artifact": root.name, "receipt_sha256": sha(root / "capture-receipt.json"),
            "build": {key: build[key] for key in (*COMMON_BUILD_FIELDS, "executable_sha256")},
            "profile": profile, "xcode": xcode, "simulator_sdk": sdk, "simulator_udid": udid, "created_name": created_name,
            "simulator_cleanup": {key: cleanup[key] for key in ("shutdown", "delete")}, "document_id": clean["document_id"],
            "image": image_path, "capture": actual_image, "smoke_receipt": smoke_path, "smoke_sha256": sha(smoke_file)}
    if observed_progress is not None:
        result["observer_progress"] = observed_progress
    return result


def aggregate_cases(artifacts: Path, evidence: Path, expected_commit: str, matrix_result: str) -> dict:
    """Validate a same-run four-case collection without altering any original media."""
    if not re.fullmatch(r"[a-f0-9]{40}", expected_commit):
        raise ValueError("An exact expected source commit is required")
    if matrix_result not in MATRIX_RESULTS:
        raise ValueError("An actual matrix job result is required")
    if evidence.is_symlink() or (evidence.exists() and (not evidence.is_dir() or any(evidence.iterdir()))):
        raise FileExistsError("Use a new empty collection evidence directory")
    output, source = evidence.resolve(), artifacts.resolve()
    if output.is_relative_to(source) or source.is_relative_to(output):
        raise ValueError("Collection evidence must be outside the original artifacts")
    output.mkdir(parents=True, exist_ok=True)
    receipt = {"schema_version": "vq_ios_store_screenshot_collection_v1", "status": "validating",
               "source_commit": expected_commit, "matrix_result": matrix_result, "started_at_utc": utc_now(),
               "expected_cases": list(CAPTURE_CASES), "expected_capture_count": 4, "validated_capture_count": 0,
               "complete": False, "candidate_assets_only": True, **dict.fromkeys(CANDIDATE_FALSE_FLAGS, False),
               "cases": [], "errors": [], "executable_hash_policy": "retained_per_case_not_required_identical",
               "resource_hash_policy": "case_recorded_native_build_and_public_manifest_hashes_must_match",
               "scope": "Signed-out homepage candidates only; original media remains in the four case artifacts"}
    errors = receipt["errors"]
    try:
        expected_names = {artifact_name(expected_commit, case) for case in CAPTURE_CASES}
        if artifacts.is_symlink() or not artifacts.is_dir():
            errors.append({"code": "missing_or_linked_artifact_collection"})
        else:
            if any(path.name not in expected_names or not path.is_dir() or path.is_symlink() for path in artifacts.iterdir()):
                errors.append({"code": "unexpected_or_duplicate_artifact"})
            for case in CAPTURE_CASES:
                try:
                    receipt["cases"].append(validate_case_artifact(artifacts / artifact_name(expected_commit, case), case,
                                                                  expected_commit))
                except Exception as error:
                    errors.append({"case": case, "code": str(error) if isinstance(error, CollectionValidationError)
                                   else "case_validation_failed", "failure_type": type(error).__name__})
        cases = receipt["cases"]
        receipt["validated_capture_count"] = len(cases)
        if matrix_result != "success":
            errors.append({"code": "matrix_jobs_not_successful"})
        if len(cases) != 4:
            errors.append({"code": "four_valid_cases_required"})
        if cases:
            baseline = {key: cases[0]["build"][key] for key in COMMON_BUILD_FIELDS}
            if any({key: item["build"][key] for key in COMMON_BUILD_FIELDS} != baseline for item in cases):
                errors.append({"code": "source_or_public_resource_identity_differs"})
            if len({item["simulator_udid"] for item in cases}) != len(cases) or len({item["created_name"] for item in cases}) != len(cases):
                errors.append({"code": "owned_simulator_identity_reused"})
            for display in SIZES:
                matching = [item for item in cases if item["profile"]["display"] == display]
                if len(matching) == 2:
                    def same_display_profile(item):
                        return (item["profile"], item["xcode"], item["simulator_sdk"],
                                item["capture"]["width"], item["capture"]["height"])
                    if same_display_profile(matching[0]) != same_display_profile(matching[1]):
                        errors.append({"code": "locale_device_profiles_differ", "display": display})
        receipt["complete"] = len(cases) == 4 and not errors
        receipt["status"] = ("four_homepage_candidates_verified" if receipt["complete"]
                             else "incomplete_or_invalid_capture_collection")
    except Exception as error:
        errors.append({"code": "collection_validation_failed", "failure_type": type(error).__name__})
        receipt.update(complete=False, status="incomplete_or_invalid_capture_collection")
    finally:
        receipt["completed_at_utc"] = utc_now()
        write_json(output / "collection-receipt.json", receipt)
    print(json.dumps({key: receipt[key] for key in ("status", "source_commit", "validated_capture_count", "complete",
                                                  "store_submission_ready")}), flush=True)
    return receipt


def main(app: Path, evidence: Path, expected_commit: str, case: str | None = None) -> None:
    if case is not None and case not in CAPTURE_CASES:
        raise ValueError("Unsupported capture case")
    requested_cases = [case] if case is not None else list(CAPTURE_CASES)
    displays = tuple(dict.fromkeys(CAPTURE_CASES[item][1] for item in requested_cases))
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
               "request_scope": "single_case" if case is not None else "all_cases",
               "requested_cases": requested_cases, "expected_capture_count": len(requested_cases),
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
        selected = select_devices(runtimes, types, installed, build["minimum_ios"], sdk, displays=displays)
        receipt.update(xcode=run("xcodebuild", "-version"),
                       simulator_sdk=sdk, runtime_selection_policy="installed_generic_ios_not_newer_than_simulator_sdk",
                       device_pair_selection_policy="observed_available_installed_pairs_only",
                       pair_inventory_command="xcrun simctl list devices available --json",
                       selected_devices=selected, status="capturing")
        save()
        for requested_case in requested_cases:
            locale, display = CAPTURE_CASES[requested_case]
            device = next(device for device in selected if device["display"] == display)
            row = {"case": requested_case}
            receipt["captures"].append(row)
            capture_case(app, evidence, device, locale, row, save)
        receipt["status"] = "one_homepage_candidate_captured" if case is not None else "four_homepage_candidates_captured"
    except Exception as error:
        receipt.update(status="failed", failure_type=type(error).__name__)
        raise
    finally:
        receipt["completed_at_utc"] = utc_now()
        save()
        print(json.dumps({"status": receipt["status"], "source_commit": expected_commit,
                          "captures": len([row for row in receipt["captures"] if row.get("status") == "captured_candidate"]),
                          "store_submission_ready": False}), flush=True)


def cli(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--app", type=Path)
    mode.add_argument("--aggregate", type=Path, help="Downloaded, separate same-run case artifact directories")
    parser.add_argument("--evidence", required=True, type=Path)
    parser.add_argument("--expected-commit", required=True)
    parser.add_argument("--case", choices=CAPTURE_CASES, help="Capture one case; omission preserves the four-case run")
    parser.add_argument("--matrix-result", choices=MATRIX_RESULTS)
    args = parser.parse_args(argv)
    if args.aggregate is not None:
        if args.case is not None or args.matrix_result is None:
            parser.error("--aggregate requires --matrix-result and does not accept --case")
        return 0 if aggregate_cases(args.aggregate, args.evidence, args.expected_commit, args.matrix_result)["complete"] else 1
    if args.matrix_result is not None:
        parser.error("--matrix-result is only valid with --aggregate")
    main(args.app, args.evidence, args.expected_commit, args.case)
    return 0


if __name__ == "__main__":
    raise SystemExit(cli())
