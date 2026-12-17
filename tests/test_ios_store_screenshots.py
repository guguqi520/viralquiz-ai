"""Offline boundary checks only; actual images and launch evidence come from macOS CI."""
import contextlib
import io
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import signal
import struct
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import MagicMock, patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "mobile"))
from tests import ios_name_fixtures
import run_ios_store_screenshots as capture

RUNTIME = "com.apple.CoreSimulator.SimRuntime.iOS-27-0"
DEVICE_ID = "F07CE705-C5DD-498F-9BDA-CE9412661079"
COMMIT = "a" * 40
BEFORE_DOCUMENT_ID = "83b071eb-66d4-4e99-9624-0a603de40550"
DOCUMENT_ID = "b9c28006-c951-4644-86c2-9bba233721a2"


def inventories():
    runtimes = [{"identifier": RUNTIME, "version": "27.0", "buildversion": "unit-test-only", "isAvailable": True},
                {"identifier": "com.apple.CoreSimulator.SimRuntime.iOS-27-1", "version": "27.1", "isAvailable": False}]
    names = ["iPhone 17 Pro Max", "iPhone Duo", "iPhone 17", "iPhone 16", "iPad Pro 13-inch (M4)", "iPad mini (A17 Pro)"]
    types = [{"name": name, "identifier": "com.apple.CoreSimulator.SimDeviceType." + name.replace(" ", "-"),
              "minRuntimeVersion": 26 << 16, "maxRuntimeVersion": 0xffffffff} for name in names]
    devices = {RUNTIME: [{"deviceTypeIdentifier": row["identifier"], "isAvailable": True,
                          "name": "Existing fixture only", "udid": "never-used-for-capture"} for row in types]}
    return runtimes, types, devices


def geometry():
    return {"schema_version": 1, "web": {"units": "css_pixels", "scroll_y": 0, "main_padding_top": "62px",
                "header_bounds": {"x": 18, "y": 62, "width": 366, "height": 48}},
            "native": {"units": "points", "window": {"safe_area_insets": {"top": 62, "bottom": 34, "left": 0, "right": 0}},
                "web_view": {"frame_in_window": {"x": 0, "y": 0, "width": 402, "height": 874},
                    "scroll_view": {"content_offset": {"x": 0, "y": -62}, "adjustment_mode": "automatic"}}}}


def report(locale="en"):
    return {**dict.fromkeys(capture.REQUIRED_CHECKS, True), "locale": locale, "requested_locale": locale,
            "document_locale": locale, "scheme": "capacitor:", "host": "localhost", "page_path": "/index.html",
            "screen_width": 402, "screen_height": 874, "device_pixel_ratio": 3, "inspection_mode": "store_capture",
            "layout_diagnostics": geometry(), "before_locale_selection_layout_diagnostics": geometry(),
            "locale_document": {"reload_requested": True, "new_document_observed": True, "before_time_origin": 1000,
                                "before_document_id": BEFORE_DOCUMENT_ID, "document_id": DOCUMENT_ID,
                                "time_origin": 2000, "document_ready_state": "complete"},
            "document_id": DOCUMENT_ID, "document_time_origin": 2000, "document_ready_state": "complete", "web_view_loading": False,
            "layout_stable_samples": 3}


def progress():
    return {"schema_version": capture.PROGRESS_SCHEMA, "final_acceptance": False,
            "inspection_mode": "store_capture", "requested_locale": "en", "current_locale": "en",
            "current_page": "index.html", "phase": "capture_locale_new_document", "phase_status": "started",
            "phase_sequence": 4, "elapsed_seconds": 18.5, "phase_elapsed_seconds": 1.25,
            "completed_checks": ["capture_initial_home_wait"], "completed_home_checks": [report()],
            "native_layout": geometry()["native"], "layout_diagnostics": geometry()}


class IOSStoreScreenshotTests(unittest.TestCase):
    def test_selection_uses_installed_available_medium_phone_and_13_inch_ipad(self):
        runtimes, types, devices = inventories()
        selected = capture.select_devices(runtimes, types, devices, "16.0", "27.1")
        self.assertEqual([row["device_name"] for row in selected], ["iPhone 17", "iPad Pro 13-inch (M4)"])
        self.assertTrue(all(row["runtime_identifier"] == RUNTIME for row in selected))
        self.assertTrue(all(row["ephemeral"] is True for row in selected))
        types[2]["minRuntimeVersion"] = 28 << 16
        self.assertEqual(capture.select_devices(runtimes, types, devices, "16.0", "27.1")[0]["device_name"], "iPhone 16")

    def test_unsupported_sizes_or_unavailable_runtime_do_not_fall_back_to_user_devices(self):
        runtimes, types, devices = inventories()
        for actual_runtimes, actual_types in (([], types), (runtimes, types[:2]), (runtimes, types[-1:])):
            with self.subTest(types=actual_types), self.assertRaises(ValueError):
                capture.select_devices(actual_runtimes, actual_types, devices, "16.0", "27.1")

    def test_newer_hardware_specific_runtime_cannot_host_ordinary_capture_devices(self):
        runtimes, types, devices = inventories()
        specialized = {"identifier": "com.apple.CoreSimulator.SimRuntime.iOS-27-2-iPhone19-4",
                       "version": "27.2", "buildversion": "unit-test-only", "isAvailable": True}
        devices[specialized["identifier"]] = devices[RUNTIME]
        selected = capture.select_devices([*runtimes, specialized], types, devices, "16.0", "27.2")
        self.assertTrue(all(row["runtime_identifier"] == RUNTIME for row in selected))
        with self.assertRaises(ValueError):
            capture.select_devices([specialized], types, devices, "16.0", "27.2")

    def test_capture_runtime_does_not_exceed_installed_sdk_and_never_invents_a_fallback(self):
        runtimes, types, devices = inventories()
        newer = {"identifier": "com.apple.CoreSimulator.SimRuntime.iOS-27-2", "version": "27.2",
                 "buildversion": "unit-test-only", "isAvailable": True}
        devices[newer["identifier"]] = devices[RUNTIME]
        selected = capture.select_devices([*runtimes, newer], types, devices, "16.0", "27.1")
        self.assertTrue(all(row["runtime_identifier"] == RUNTIME for row in selected))
        for available, minimum in (([newer], "16.0"), (runtimes, "27.1")):
            with self.subTest(available=available, minimum=minimum), self.assertRaises(ValueError):
                capture.select_devices(available, types, devices, minimum, "27.1")

    def test_numeric_runtime_bounds_need_an_actual_available_matching_pair(self):
        runtimes, types, devices = inventories()
        newer = {"identifier": "com.apple.CoreSimulator.SimRuntime.iOS-27-1", "version": "27.1",
                 "buildversion": "unit-test-only", "isAvailable": True}
        # Generic 27.1 passes numeric bounds, but only 27.0 has an observed pair.
        selected = capture.select_devices([runtimes[0], newer], types, devices, "16.0", "27.1")
        self.assertEqual(selected[0]["device_name"], "iPhone 17")
        self.assertTrue(all(row["runtime_identifier"] == RUNTIME for row in selected))
        self.assertTrue(all(row["available_installed_pair_observed"] is True for row in selected))
        self.assertNotIn("never-used-for-capture", json.dumps(selected))
        self.assertNotIn("Existing fixture only", json.dumps(selected))

    def test_unavailable_missing_wrong_or_malformed_pairs_never_justify_selection(self):
        runtimes, types, devices = inventories()
        for rows in ([], [{"deviceTypeIdentifier": types[2]["identifier"], "isAvailable": False}],
                     [{"deviceTypeIdentifier": "com.apple.CoreSimulator.SimDeviceType.Other", "isAvailable": True}],
                     [{"isAvailable": True}], [None], [{"deviceTypeIdentifier": [], "isAvailable": True}]):
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                capture.select_devices(runtimes, types, {RUNTIME: rows}, "16.0", "27.1")
        with self.assertRaises(ValueError):
            capture.select_devices(runtimes, types, {"unknown-runtime": devices[RUNTIME]}, "16.0", "27.1")

    def test_runtime_report_requires_actual_locale_session_layout_and_native_gate(self):
        self.assertEqual(capture.validate_report(report("zh-CN"), "zh-CN")["locale"], "zh-CN")
        mutations = [{key: False} for key in capture.REQUIRED_CHECKS]
        mutations += [{"locale": "en"}, {"document_locale": "en"}, {"requested_locale": "en"},
                      {"host": "remote.invalid"}, {"page_path": "/plans.html"}, {"device_pixel_ratio": True},
                      {"inspection_mode": "ordinary_preview"}, {"layout_diagnostics": None},
                      {"before_locale_selection_layout_diagnostics": {}}]
        for mutation in mutations:
            with self.subTest(mutation=mutation), self.assertRaises(ValueError):
                capture.validate_report({**report("zh-CN"), **mutation}, "zh-CN")
        clean = capture.validate_report({**report(), "account_email": "not-real@example.invalid", "token": "unit-only"}, "en")
        self.assertNotIn("account_email", clean)
        self.assertNotIn("token", clean)
        with self.assertRaises(ValueError):
            capture.validate_report(report(), "en-US")

    def test_layout_evidence_retains_failed_geometry_without_dom_text_or_accounts(self):
        raw = report()
        raw.update(passed=False, native_safe_area_passed=False, failure="safe_area_overlap_en")
        raw["layout_diagnostics"]["web"]["account_email"] = "unit-only@example.invalid"
        raw["layout_diagnostics"]["native"]["web_view"]["page_url"] = "unit-only-private-query"
        raw["layout_diagnostics"]["web"]["scroll_y"] = float("nan")
        saved = capture.report_evidence(raw)
        self.assertFalse(saved["passed"])
        self.assertEqual(saved["failure"], "safe_area_overlap_en")
        self.assertEqual(saved["layout_diagnostics"]["native"]["web_view"]["scroll_view"]["content_offset"]["y"], -62)
        self.assertNotIn("unit-only", json.dumps(saved))
        self.assertNotIn("scroll_y", saved["layout_diagnostics"]["web"])

    def test_progress_is_bounded_sanitized_and_never_final_acceptance(self):
        raw = progress()
        raw.update(final_acceptance=True, passed=True, account_email="unit-secret@example.invalid",
                   elapsed_seconds=float("nan"), phase_elapsed_seconds=float("inf"),
                   phase_sequence=True, failure="private query?token=unit-secret")
        raw["layout_diagnostics"]["web"].update(scroll_y=float("inf"), page_url="unit-secret")
        raw["completed_home_checks"][0].update(origin="unit-secret", host="unit-secret", token="unit-secret",
                                                screen_width=float("nan"))
        raw["completed_home_checks"] *= 20
        raw["completed_checks"] = ["capture_initial_home_wait"] * 200 + ["unit-secret@example.invalid"]
        clean = capture.progress_evidence(raw)
        self.assertFalse(clean["final_acceptance"])
        self.assertNotIn("passed", clean)
        self.assertNotIn("phase_sequence", clean)
        self.assertNotIn("elapsed_seconds", clean)
        self.assertNotIn("phase_elapsed_seconds", clean)
        self.assertNotIn("failure", clean)
        self.assertEqual(clean["phase"], "capture_locale_new_document")
        self.assertEqual(len(clean["completed_home_checks"]), 7)
        self.assertEqual(len(clean["completed_checks"]), 128)
        self.assertTrue(clean["completed_home_checks"][0]["passed"])
        self.assertNotIn("scroll_y", clean["layout_diagnostics"]["web"])
        self.assertNotIn("unit-secret", json.dumps(clean, allow_nan=False))
        self.assertNotIn("phase", capture.progress_evidence({**progress(), "phase": "private_identifier"}))
        for phase in ("evidence_serialization", "evidence_write"):
            fallback = capture.progress_evidence({"schema_version": capture.PROGRESS_SCHEMA, "final_acceptance": False,
                                                  "phase": phase, "phase_status": "failed", "failure": phase})
            self.assertEqual(fallback["phase"], phase)
            self.assertFalse(fallback["final_acceptance"])
        final = capture.report_evidence({**report(), "passed": False, "failed_phase": "final_home_inspect",
                                         "seven_language_home_checks": raw["completed_home_checks"]})
        self.assertFalse(final["passed"])
        self.assertEqual(final["failed_phase"], "final_home_inspect")
        self.assertEqual(len(final["seven_language_home_checks"]), 7)
        self.assertNotIn("unit-secret", json.dumps(final, allow_nan=False))
        with self.assertRaises(ValueError):
            capture.progress_evidence({"schema_version": "unrecognized"})

    def test_readiness_predicates_survive_failures_without_private_text_or_acceptance(self):
        state = {"schema_version": 1, "document_ready_state": "complete",
                 "document_id": DOCUMENT_ID, "expected_document_id": DOCUMENT_ID,
                 "document_time_origin": 1797043533566, "expected_document_time_origin": 1797043533566,
                 "document_complete": True, "document_identity_matches": True,
                 "native_bridge_state": "pending", "native_plugin_present": True,
                 "native_readiness_present": True, "javascript_evaluation": "returned",
                 "web_view_loading": False, "layout_stable_samples": 0, "inspection_ready": False,
                 "art_complete": None, "blocked_predicates": ["native_bridge_state", "native_bridge_state",
                     "unit-secret-query", {"token": "unit-secret"}],
                 "page_url": "unit-secret-query", "exception": "unit-secret-stack", "passed": True}
        failed = {"passed": False, "failure": "page_not_ready_index_html_en",
                  "failed_phase": "capture_inspect", "readiness_diagnostics": state}
        saved = capture.report_evidence(failed)
        self.assertFalse(saved["passed"])
        self.assertEqual(saved["readiness_diagnostics"]["native_bridge_state"], "pending")
        self.assertEqual(saved["readiness_diagnostics"]["blocked_predicates"], ["native_bridge_state"])
        self.assertEqual(saved["readiness_diagnostics"]["document_time_origin"], 1797043533566)
        self.assertEqual(saved["readiness_diagnostics"]["document_id"], DOCUMENT_ID)
        self.assertEqual(saved["readiness_diagnostics"]["expected_document_id"], DOCUMENT_ID)
        self.assertIsNone(saved["readiness_diagnostics"]["art_complete"])
        progress_saved = capture.progress_evidence({**progress(), "phase": "capture_initial_home_inspect",
                                                   "final_acceptance": True, "readiness_diagnostics": state})
        self.assertFalse(progress_saved["final_acceptance"])
        self.assertEqual(progress_saved["phase"], "capture_initial_home_inspect")
        self.assertEqual(progress_saved["readiness_diagnostics"], saved["readiness_diagnostics"])
        homes = capture.completed_home_evidence([{**report(), "readiness_diagnostics": state}])
        self.assertEqual(homes[0]["readiness_diagnostics"], saved["readiness_diagnostics"])
        self.assertNotIn("unit-secret", json.dumps([saved, progress_saved, homes], allow_nan=False))
        self.assertNotIn("passed", saved["readiness_diagnostics"])

    def test_readiness_values_are_typed_and_bounded(self):
        for value in (None, [], {"schema_version": True}, {"schema_version": 2}):
            self.assertEqual(capture.readiness_evidence(value), {})
        malformed = {"schema_version": 1, "document_time_origin": float("nan"),
                     "expected_document_time_origin": float("inf"), "layout_stable_samples": True,
                     "document_complete": "true", "native_bridge_state": ["closed"],
                     "document_ready_state": "unit-secret", "javascript_evaluation": {"token": "unit-secret"},
                     "blocked_predicates": ["document_complete"] * 1000}
        clean = capture.readiness_evidence(malformed)
        self.assertEqual(clean, {"schema_version": 1, "blocked_predicates": ["document_complete"]})
        for value in (-1, 0, 10**16, True):
            self.assertNotIn("document_time_origin", capture.readiness_evidence({"schema_version": 1,
                                                                                "document_time_origin": value}))
        self.assertEqual(capture.readiness_evidence({"schema_version": 1, "expected_document_time_origin": None}),
                         {"schema_version": 1, "expected_document_time_origin": None})

    def test_navigation_diagnostics_are_bounded_and_cannot_override_a_failed_report(self):
        state = {"schema_version": 1, "attempt": 4, "stage": "reset_returned", "action": "native_back",
                 "mode_at_attempt": "extra", "mode": "home", "home_callable": True,
                 "microtask_completed": True, "scroll_y": 193, "scroll_before_request": 193,
                 "scroll_after_request": 0, "requested_scroll_y": 0,
                 "exception": "unit-secret-stack", "page_url": "unit-secret-query", "passed": True}
        failed = {**report(), "passed": False, "failure": "safe_area_overlap_en", "navigation_diagnostics": state}
        saved = capture.report_evidence(failed)
        self.assertFalse(saved["passed"])
        self.assertEqual(saved["navigation_diagnostics"]["scroll_y"], 193)
        self.assertEqual(saved["navigation_diagnostics"]["scroll_after_request"], 0)
        with self.assertRaises(ValueError):
            capture.validate_report(failed, "en")
        progress_saved = capture.progress_evidence({**progress(), "navigation_diagnostics": state})
        self.assertFalse(progress_saved["final_acceptance"])
        self.assertEqual(progress_saved["navigation_diagnostics"], saved["navigation_diagnostics"])
        self.assertNotIn("unit-secret", json.dumps(saved, allow_nan=False))
        malformed = {"schema_version": 1, "attempt": True, "stage": ["reset_returned"], "action": "unit-secret",
                     "mode": {"token": "unit-secret"}, "microtask_completed": 1, "home_callable": "true",
                     "scroll_y": float("nan"), "scroll_before_request": float("inf"),
                     "scroll_after_request": 10**10, "requested_scroll_y": 20}
        self.assertEqual(capture.navigation_evidence(malformed), {"schema_version": 1})
        for key in ("scroll_y", "scroll_before_request", "scroll_after_request", "requested_scroll_y"):
            self.assertEqual(capture.navigation_evidence({"schema_version": 1, key: 10**400}), {"schema_version": 1})
        for value in (None, [], {"schema_version": True}, {"schema_version": 2}):
            self.assertEqual(capture.navigation_evidence(value), {})

    def test_launch_output_retains_only_expected_bundle_and_positive_pid(self):
        self.assertEqual(capture.launch_output_evidence(capture.BUNDLE_ID + ": 4321\n", capture.BUNDLE_ID),
                         {"output_shape": "bundle_identifier_pid", "pid": 4321})
        for output in ("unit-secret@example.invalid: 4321", capture.BUNDLE_ID + ": -1",
                       capture.BUNDLE_ID + ": 99999999999999999", "token=unit-secret\nextra"):
            self.assertEqual(capture.launch_output_evidence(output, capture.BUNDLE_ID), {"output_shape": "unrecognized"})

    def test_progress_inspection_errors_and_destination_symlinks_do_not_replace_primary_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            container, evidence = root / "container", root / "evidence"
            (container / "Documents").mkdir(parents=True)
            evidence.mkdir()
            source = container / "Documents/ios-simulator-smoke-progress.json"
            destination = evidence / "progress.json"
            source.write_text(json.dumps(progress()))
            receipt = {}
            with patch.object(Path, "exists", side_effect=PermissionError("unit-only source inspection")):
                with self.assertRaisesRegex(RuntimeError, "original readiness timeout"):
                    try:
                        raise RuntimeError("original readiness timeout")
                    except RuntimeError:
                        capture.retain_progress(container, destination, evidence, receipt)
                        raise
            self.assertEqual(receipt["observer_progress_retention_failure_type"], "PermissionError")
            self.assertNotIn("observer_progress", receipt)
            self.assertFalse(destination.exists())
            external = root / "unrelated.json"
            external.write_bytes(b"must remain unchanged")
            destination.symlink_to(external)
            receipt = {}
            capture.retain_progress(container, destination, evidence, receipt)
            self.assertEqual(receipt["observer_progress_retention_failure_type"], "ValueError")
            self.assertNotIn("observer_progress", receipt)
            self.assertEqual(external.read_bytes(), b"must remain unchanged")
            self.assertTrue(destination.is_symlink())

    def test_query_only_locale_change_or_unsettled_document_cannot_be_captured(self):
        base = report()
        changes = [{"locale_document": {}},
                   {"locale_document": {**base["locale_document"], "new_document_observed": False}},
                   {"locale_document": {**base["locale_document"], "reload_requested": False}},
                   {"locale_document": {**base["locale_document"], "before_document_id": DOCUMENT_ID}},
                   {"document_id": BEFORE_DOCUMENT_ID}, {"document_ready_state": "interactive"},
                   {"web_view_loading": True}, {"layout_stable_samples": 2}]
        for change in changes:
            with self.subTest(change=change), self.assertRaisesRegex(ValueError, "completed new locale document"):
                capture.validate_report({**base, **change}, "en")

    def test_document_identity_is_exact_while_wall_clock_samples_are_diagnostic(self):
        base = report()
        # Same clock value can belong to two documents. Drift within the new one
        # must not invalidate the exact, separately observed Document identity.
        base["locale_document"]["before_time_origin"] = 2000
        base["document_time_origin"] = 2020
        saved = capture.validate_report(base, "en")
        self.assertEqual(saved["locale_document"]["document_id"], saved["document_id"])
        self.assertNotEqual(saved["locale_document"]["before_document_id"], saved["document_id"])
        self.assertEqual(saved["document_time_origin"], 2020)
        # Numeric values alone can no longer establish a replacement document.
        legacy = report()
        legacy.pop("document_id")
        legacy["locale_document"].pop("document_id")
        legacy["locale_document"].pop("before_document_id")
        with self.assertRaisesRegex(ValueError, "completed new locale document"):
            capture.validate_report(legacy, "en")

    def test_document_identity_evidence_rejects_malformed_private_or_mutated_values(self):
        for value in (None, True, 2000, [], {"token": "unit-secret"}, "unit-secret", DOCUMENT_ID.upper(),
                      DOCUMENT_ID + "?token=unit-secret", "x" * 10000):
            with self.subTest(value=value):
                raw = report()
                raw["document_id"] = value
                raw["locale_document"].update(document_id=value, before_document_id=value)
                raw["readiness_diagnostics"] = {"schema_version": 1, "document_id": value, "expected_document_id": value}
                with self.assertRaisesRegex(ValueError, "completed new locale document"):
                    capture.validate_report(raw, "en")
                saved = capture.report_evidence(raw)
                self.assertNotIn("document_id", saved)
                self.assertNotIn("document_id", saved["locale_document"])
                self.assertNotIn("unit-secret", json.dumps(saved, allow_nan=False))
                if value is not None:
                    self.assertNotIn("document_id", saved["readiness_diagnostics"])
        for name, value in (("nan", float("nan")), ("huge_integer", 10**10000), ("infinity", float("inf"))):
            with self.subTest(diagnostic=name):
                raw = report()
                raw["document_time_origin"] = value
                raw["locale_document"].update(before_time_origin=value, time_origin=value)
                saved = capture.report_evidence(raw)
                self.assertNotIn("document_time_origin", saved)
                self.assertNotIn("time_origin", saved["locale_document"])
                self.assertNotIn("before_time_origin", saved["locale_document"])
                json.dumps(saved, allow_nan=False)

    def test_observed_device_must_be_the_new_booted_type_and_runtime(self):
        selected = capture.select_devices(*inventories(), "16.0", "27.1")[0]
        observed = {"udid": DEVICE_ID, "deviceTypeIdentifier": selected["device_type"], "name": "unit-owned",
                    "state": "Booted", "isAvailable": True}
        result = capture.verify_created_device({RUNTIME: [observed]}, DEVICE_ID, selected, "unit-owned")
        self.assertEqual(result["runtime_identifier"], RUNTIME)
        for changed in ({"state": "Shutdown"}, {"deviceTypeIdentifier": "other"}, {"name": "user-owned"}):
            with self.subTest(changed=changed), self.assertRaises(ValueError):
                capture.verify_created_device({RUNTIME: [{**observed, **changed}]}, DEVICE_ID, selected, "unit-owned")
        with self.assertRaises(ValueError):
            capture.verify_created_device({"other-runtime": [observed]}, DEVICE_ID, selected, "unit-owned")

    def identity_snapshot(self):
        selected = capture.select_devices(*inventories(), "16.0", "27.1")[0]
        observed = {"udid": DEVICE_ID, "deviceTypeIdentifier": selected["device_type"], "name": "unit-owned",
                    "state": "Booted", "isAvailable": True}
        return selected, {"devices": {RUNTIME: [observed]}}

    def test_one_inventory_timeout_recovers_with_both_attempts_recorded(self):
        selected, snapshot = self.identity_snapshot()
        row = {"locale": "en"}
        timeout = subprocess.TimeoutExpired(["xcrun", "simctl", "list", "devices", "--json"], 180)
        with patch.object(capture, "run", side_effect=[timeout, json.dumps(snapshot)]) as command, patch.object(capture.time, "sleep") as pause:
            result = capture.read_created_device(DEVICE_ID, selected, "unit-owned", row, lambda: None)
        self.assertEqual(result["runtime_identifier"], RUNTIME)
        self.assertEqual(row["status"], "verifying_simulator_identity")
        self.assertEqual([item["outcome"] for item in row["identity_read_attempts"]], ["timed_out", "verified"])
        self.assertEqual(command.call_count, 2)
        for call in command.call_args_list:
            self.assertEqual(call.args, ("xcrun", "simctl", "list", "devices", "--json"))
            self.assertEqual(call.kwargs, {"timeout": 180})
        for item in row["identity_read_attempts"]:
            self.assertTrue(item["started_at_utc"].endswith("Z"))
            self.assertTrue(item["completed_at_utc"].endswith("Z"))
            self.assertGreaterEqual(item["duration_seconds"], 0)
        pause.assert_called_once_with(2)

    def test_repeated_inventory_timeout_fails_after_one_retry(self):
        selected, _ = self.identity_snapshot()
        row = {}
        with patch.object(capture, "run", side_effect=subprocess.TimeoutExpired(["unit-only"], 180)) as command, patch.object(capture.time, "sleep") as pause:
            with self.assertRaises(subprocess.TimeoutExpired):
                capture.read_created_device(DEVICE_ID, selected, "unit-owned", row, lambda: None)
        self.assertEqual(command.call_count, 2)
        self.assertEqual([item["outcome"] for item in row["identity_read_attempts"]], ["timed_out", "timed_out"])
        pause.assert_called_once_with(2)

    def test_invalid_identity_json_and_command_failures_never_retry(self):
        selected, snapshot = self.identity_snapshot()
        snapshot["devices"][RUNTIME][0]["state"] = "Shutdown"
        cases = [(json.dumps(snapshot), ValueError), ("invalid JSON", json.JSONDecodeError),
                 (subprocess.CalledProcessError(1, ["unit-only"]), subprocess.CalledProcessError)]
        for value, expected_error in cases:
            with self.subTest(value=value):
                row = {}
                setting = {"side_effect": value} if isinstance(value, Exception) else {"return_value": value}
                with patch.object(capture, "run", **setting) as command, patch.object(capture.time, "sleep") as pause:
                    with self.assertRaises(expected_error):
                        capture.read_created_device(DEVICE_ID, selected, "unit-owned", row, lambda: None)
                self.assertEqual(command.call_count, 1)
                self.assertEqual(row["identity_read_attempts"][0]["outcome"], "failed")
                pause.assert_not_called()

    def test_actual_jpeg_geometry_must_match_display_and_running_screen(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "parser-unit-fixture.jpg"
            # JPEG frame parser fixture only, never a screenshot or uploaded artifact.
            frame = struct.pack(">BHHB", 8, 2622, 1206, 3) + bytes((1, 17, 0, 2, 17, 0, 3, 17, 0))
            path.write_bytes(b"\xff\xd8\xff\xc0" + struct.pack(">H", len(frame) + 2) + frame + b"\xff\xd9")
            self.assertEqual(capture.jpeg_dimensions(path), (1206, 2622))
            self.assertFalse(capture.validate_capture(path, "iphone", report())["alpha"])
            with self.assertRaises(ValueError):
                capture.validate_capture(path, "ipad", report())
            with self.assertRaises(ValueError):
                capture.validate_capture(path, "iphone", {**report(), "screen_width": 393})
            path.write_bytes(path.read_bytes()[:-2])
            with self.assertRaises(ValueError):
                capture.jpeg_dimensions(path)
            path.write_bytes(b"\x89PNG\r\n\x1a\n")
            with self.assertRaises(ValueError):
                capture.jpeg_dimensions(path)

    def test_build_receipt_rejects_wrong_commit_or_purchase_state(self):
        with tempfile.TemporaryDirectory() as tmp:
            app = Path(tmp) / "App.app"
            public = app / "public"
            public.mkdir(parents=True)
            (app / "Info.plist").write_bytes(plistlib.dumps({"CFBundleIdentifier": capture.BUNDLE_ID,
                "CFBundleSupportedPlatforms": ["iPhoneSimulator"], "UIDeviceFamily": [1, 2], "MinimumOSVersion": "16.0",
                "CFBundleExecutable": "App", "CFBundleShortVersionString": "1.0.0", "CFBundleVersion": "1"}))
            ios_name_fixtures.compiled(app)
            (app / "App").write_bytes(b"unit-only-executable-not-a-build")
            build = {"source_commit": COMMIT, "status": "IOS_SIMULATOR_PREVIEW_GATED", "paid_access_enabled": False,
                     "store_submission_ready": False, "native_billing": "apple_storekit2_catalog_only", "platform": "ios"}
            (public / "native-build.json").write_text(json.dumps(build))
            self.assertEqual(capture.inspect_app(app, COMMIT)["source_commit"], COMMIT)
            with self.assertRaises(ValueError):
                capture.inspect_app(app, "b" * 40)
            (public / "native-build.json").write_text(json.dumps({**build, "paid_access_enabled": True}))
            with self.assertRaises(ValueError):
                capture.inspect_app(app, COMMIT)

    def test_failure_cleans_only_the_simulator_created_by_this_invocation(self):
        selected = capture.select_devices(*inventories(), "16.0", "27.1")[0]
        calls = []

        def command(*args, **kwargs):
            calls.append(args)
            if args[2] == "create":
                return DEVICE_ID
            if args[2] == "boot":
                raise RuntimeError("unit-only boot failure")
            return ""

        with tempfile.TemporaryDirectory() as tmp, patch.object(capture, "run", side_effect=command):
            row = {}
            with self.assertRaisesRegex(RuntimeError, "unit-only"):
                capture.capture_case(Path(tmp) / "unused.app", Path(tmp), selected, "en", row, lambda: None)
            self.assertEqual(row["status"], "failed")
            self.assertEqual(row["failure_stage"], "booting_simulator")
            self.assertEqual(row["simulator_cleanup"], {"shutdown": "completed", "delete": "completed"})
            self.assertEqual(calls[-2:], [("xcrun", "simctl", "shutdown", DEVICE_ID), ("xcrun", "simctl", "delete", DEVICE_ID)])
            self.assertTrue(row["started_at_utc"].endswith("Z"))
            self.assertTrue(row["completed_at_utc"].endswith("Z"))
            self.assertNotIn("erase", [call[2] for call in calls])

    def test_invalid_locale_never_creates_a_simulator(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(capture, "run") as command:
            with self.assertRaises(ValueError):
                capture.capture_case(Path(tmp), Path(tmp), {}, "invalid", {}, lambda: None)
            command.assert_not_called()

    def test_launch_does_not_inherit_unrelated_simulator_environment(self):
        selected = capture.select_devices(*inventories(), "16.0", "27.1")[0]
        created_name = None
        launch_env = None
        with tempfile.TemporaryDirectory() as tmp:
            container = Path(tmp) / "container"
            container.mkdir()

            def command(*args, **kwargs):
                nonlocal created_name, launch_env
                if args[2] == "create":
                    created_name = args[3]
                    return DEVICE_ID
                if args[2] == "list":
                    return json.dumps({"devices": {RUNTIME: [{"udid": DEVICE_ID, "name": created_name,
                        "state": "Booted", "isAvailable": True, "deviceTypeIdentifier": selected["device_type"]}]}})
                if args[2] == "get_app_container":
                    return str(container)
                if args[2] == "launch":
                    launch_env = kwargs["env"]
                    raise RuntimeError("unit-only stop before launch")
                return ""

            with patch.object(capture, "run", side_effect=command), patch.dict(os.environ, {"SIMCTL_CHILD_UNRELATED": "unit-only"}):
                with self.assertRaisesRegex(RuntimeError, "unit-only"):
                    capture.capture_case(Path(tmp) / "unused.app", Path(tmp), selected, "zh-CN", {}, lambda: None)
            child = {key: value for key, value in launch_env.items() if key.startswith("SIMCTL_CHILD_")}
            self.assertEqual(child, {"SIMCTL_CHILD_VQ_SIMULATOR_SMOKE": "1", "SIMCTL_CHILD_VQ_SIMULATOR_MODE": "store_capture",
                                     "SIMCTL_CHILD_VQ_SIMULATOR_LOCALE": "zh-CN"})

    def test_failed_safe_area_keeps_original_diagnostic_and_never_becomes_a_candidate(self):
        selected = capture.select_devices(*inventories(), "16.0", "27.1")[0]
        created_name = None
        calls = []
        failed = {**report(), "passed": False, "native_safe_area_passed": False, "failure": "safe_area_overlap_en"}
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            container = root / "container"
            container.mkdir()
            frame = struct.pack(">BHHB", 8, 2622, 1206, 3) + b"\x01\x11\x00\x02\x11\x00\x03\x11\x00"
            fixture = b"\xff\xd8\xff\xc0" + struct.pack(">H", len(frame) + 2) + frame + b"\xff\xd9"

            def command(*args, **kwargs):
                nonlocal created_name
                calls.append(args)
                if args[2] == "create":
                    created_name = args[3]
                    return DEVICE_ID
                if args[2] == "list":
                    return json.dumps({"devices": {RUNTIME: [{"udid": DEVICE_ID, "name": created_name,
                        "state": "Booted", "isAvailable": True, "deviceTypeIdentifier": selected["device_type"]}]}})
                if args[2] == "get_app_container":
                    return str(container)
                if args[2] == "io":
                    self.assertEqual(args[3:6], (DEVICE_ID, "screenshot", "--type=jpeg"))
                    Path(args[-1]).write_bytes(fixture)
                return ""

            row = {}
            with patch.object(capture, "run", side_effect=command), patch.object(capture, "wait_report", return_value=failed):
                with self.assertRaisesRegex(ValueError, "homepage checks failed"):
                    capture.capture_case(root / "unused.app", root, selected, "en", row, lambda: None)
            self.assertEqual(row["status"], "failed")
            self.assertEqual(row["failure_stage"], "checking_homepage")
            self.assertFalse(row["public_launch_passed"])
            self.assertNotIn("image", row)
            self.assertNotIn("capture", row)
            self.assertEqual((root / row["diagnostic_image"]).read_bytes(), fixture)
            self.assertTrue(row["diagnostic_capture"]["original_simctl_bytes"])
            saved = json.loads((root / row["smoke_receipt"]).read_text())
            self.assertFalse(saved["native_safe_area_passed"])
            self.assertEqual(saved["layout_diagnostics"], failed["layout_diagnostics"])
            self.assertEqual(calls[-2:], [("xcrun", "simctl", "shutdown", DEVICE_ID), ("xcrun", "simctl", "delete", DEVICE_ID)])
            self.assertEqual(len([call for call in calls if call[2] == "io"]), 1)

    def test_capture_cold_start_diagnostics_preserve_the_full_home_gate(self):
        source = (ROOT / "mobile/native/ios/ViralQuizSimulatorSmoke.swift").read_text()
        script = source.split('private static let captureHomeProbe = """', 1)[1].split('"""', 1)[0]
        # A blank document, a partial render or a different origin cannot count as Home.
        program = r"""
const vm=require("node:vm"), assert=require("node:assert/strict");
const probe=new vm.Script(require("node:fs").readFileSync(0,"utf8"));
let count=0,header=false,selector=false;
const box={window:{},location:new URL("about:blank"),document:{
  documentElement:{dataset:{}},querySelector:s=>s===".native-shell-header"?header:selector,
  querySelectorAll:s=>({length:count})}};
const sample=()=>JSON.parse(JSON.stringify(probe.runInNewContext(box)));
const blank=sample();
assert.equal(blank.blocked_predicates.length,7);
box.window.VQNative={};box.window.VQLocale={};
box.document.documentElement.dataset.localeReady="true";
count=5;
assert.deepEqual(sample().blocked_predicates,["path_matches","selector_present","header_present","featured_cards_ready"]);
selector=true;header=true;count=6;
assert.deepEqual(sample().blocked_predicates,["path_matches"]);
box.location=new URL("capacitor://localhost/index.html?lang=en&private=secret");
const ready=sample();assert.deepEqual(ready.blocked_predicates,[]);
assert(!JSON.stringify(ready).includes("secret"));
console.log(JSON.stringify(blank));
"""
        result = subprocess.run(["node", "-e", program], input=script, capture_output=True, text=True, check=True)
        blank = json.loads(result.stdout)
        self.assertEqual(capture.readiness_evidence(blank), blank)
        self.assertIn('try await awaitCaptureHome(controller, progress: progress)', source)
        observer = int(re.search(r'budget = storeCapture \? (\d+) :', source).group(1))
        first = int(re.search(r'awaitCaptureHome\(_ controller.*?deadline = started \+ min\((\d+),', source, re.S).group(1))
        self.assertGreater(first, 40)
        self.assertGreaterEqual(observer - first, 35)
        self.assertGreaterEqual(capture.STORE_REPORT_WAIT_SECONDS - observer, 15)

    def test_late_report_is_read_but_still_needs_a_verified_home(self):
        with tempfile.TemporaryDirectory() as tmp:
            probe = Path(tmp) / "report.json"
            def deliver(_):
                probe.write_text(json.dumps({"passed": False, "failure": "timeout_capture_home_ready"}))
            with patch.object(capture.time, "monotonic", side_effect=[0, 91]), patch.object(capture.time, "sleep", side_effect=deliver):
                observed = capture.wait_report(probe)
            self.assertEqual(observed["failure"], "timeout_capture_home_ready")
            with self.assertRaisesRegex(ValueError, "homepage checks failed"):
                capture.validate_report(observed, "en")

    def test_report_timeout_retains_progress_and_original_diagnostic_before_owned_cleanup(self):
        selected = capture.select_devices(*inventories(), "16.0", "27.1")[0]
        for diagnostic_fails in (False, True):
            with self.subTest(diagnostic_fails=diagnostic_fails), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                container = root / "container"
                (container / "Documents").mkdir(parents=True)
                frame = struct.pack(">BHHB", 8, 2622, 1206, 3) + b"\x01\x11\x00\x02\x11\x00\x03\x11\x00"
                fixture = b"\xff\xd8\xff\xc0" + struct.pack(">H", len(frame) + 2) + frame + b"\xff\xd9"
                calls = []
                created_name = None

                def command(*args, **kwargs):
                    nonlocal created_name
                    calls.append(args)
                    if args[2] == "create":
                        created_name = args[3]
                        return DEVICE_ID
                    if args[2] == "list":
                        return json.dumps({"devices": {RUNTIME: [{"udid": DEVICE_ID, "name": created_name,
                            "state": "Booted", "isAvailable": True, "deviceTypeIdentifier": selected["device_type"]}]}})
                    if args[2] == "get_app_container":
                        return str(container)
                    if args[2] == "launch":
                        (container / "Documents/ios-simulator-smoke-progress.json").write_text(json.dumps(progress()))
                        return capture.BUNDLE_ID + ": 4321"
                    if args[2] == "io":
                        if diagnostic_fails:
                            raise OSError("unit-only diagnostic failure")
                        Path(args[-1]).write_bytes(fixture)
                    return ""

                row = {}
                # The outer wait expires; the first two clock reads
                # belong to the existing simulator identity receipt.
                with patch.object(capture, "run", side_effect=command), \
                     patch.object(capture.time, "monotonic", side_effect=[0, 0, 0, capture.STORE_REPORT_WAIT_SECONDS + 1]), patch.object(capture.time, "sleep"):
                    with self.assertRaisesRegex(RuntimeError, "App did not report homepage readiness"):
                        capture.capture_case(root / "unused.app", root, selected, "en", row, lambda: None)
                self.assertEqual(row["failure_type"], "RuntimeError")
                self.assertEqual(row["failure_stage"], "checking_homepage")
                self.assertFalse(row["public_launch_passed"])
                self.assertTrue(row["app_launched"])
                self.assertEqual(row["launch_output"], {"output_shape": "bundle_identifier_pid", "pid": 4321})
                self.assertEqual(row["report_wait_deadline_seconds"], capture.STORE_REPORT_WAIT_SECONDS)
                for key in ("launch_started_at_utc", "launch_completed_at_utc",
                            "report_wait_started_at_utc", "report_wait_completed_at_utc"):
                    self.assertTrue(row[key].endswith("Z"))
                saved = json.loads((root / row["observer_progress"]["file"]).read_text())
                self.assertFalse(saved["final_acceptance"])
                self.assertEqual(saved["phase"], "capture_locale_new_document")
                self.assertEqual(len(saved["completed_home_checks"]), 1)
                self.assertNotIn("smoke_receipt", row)
                self.assertNotIn("image", row)
                self.assertNotIn("capture", row)
                if diagnostic_fails:
                    self.assertEqual(row["diagnostic_capture_failure_type"], "OSError")
                    self.assertNotIn("diagnostic_image", row)
                else:
                    self.assertEqual((root / row["diagnostic_image"]).read_bytes(), fixture)
                    self.assertTrue(row["diagnostic_capture"]["original_simctl_bytes"])
                self.assertEqual(len([call for call in calls if call[2] == "io"]), 1)
                self.assertEqual(calls[-2:], [("xcrun", "simctl", "shutdown", DEVICE_ID), ("xcrun", "simctl", "delete", DEVICE_ID)])
                self.assertEqual(row["simulator_cleanup"], {"shutdown": "completed", "delete": "completed"})


@unittest.skipUnless(os.name == "posix", "The capture lane uses POSIX process groups on macOS")
class IOSCaptureCommandTests(unittest.TestCase):
    def test_success_and_nonzero_keep_output_contracts_with_bounded_stderr_logging(self):
        self.assertEqual(capture.run(sys.executable, "-c", "print('  unit-value  ')", timeout=3), "unit-value")
        code = "import sys; print('stdout-value'); sys.stderr.write('x' * 2500 + 'TAIL'); sys.exit(7)"
        logged = io.StringIO()
        with contextlib.redirect_stdout(logged), self.assertRaises(subprocess.CalledProcessError) as caught:
            capture.run(sys.executable, "-c", code, timeout=3)
        self.assertEqual(caught.exception.returncode, 7)
        self.assertEqual(caught.exception.stdout, "stdout-value\n")
        self.assertEqual(caught.exception.stderr, "x" * 2500 + "TAIL")
        self.assertEqual(logged.getvalue(), caught.exception.stderr[-2000:] + "\n")

    def test_real_timeout_stops_owned_pipe_holders_reaps_client_and_spares_unrelated_process(self):
        real_popen = subprocess.Popen
        sentinel = real_popen([sys.executable, "-c", "import time; time.sleep(30)"],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        clients = []
        logged = io.StringIO()

        def launch(*args, **kwargs):
            client = real_popen(*args, **kwargs)
            clients.append(client)
            return client

        try:
            with tempfile.TemporaryDirectory() as tmp:
                child_receipt = Path(tmp) / "owned-descendant.json"
                code = (
                    "import json, os, signal, subprocess, sys, time\n"
                    "signal.signal(signal.SIGTERM, signal.SIG_IGN)\n"
                    "child = subprocess.Popen([sys.executable, '-c', "
                    "'import signal, time; signal.signal(signal.SIGTERM, signal.SIG_IGN); time.sleep(60)'])\n"
                    "with open(sys.argv[1], 'w') as output:\n"
                    "    json.dump({'descendant_pid': child.pid, 'group': os.getpgrp()}, output)\n"
                    "sys.stderr.write('held-stderr\\n'); sys.stderr.flush()\n"
                    "time.sleep(60)\n"
                )
                started = time.monotonic()
                with patch.object(capture.subprocess, "Popen", side_effect=launch), \
                     contextlib.redirect_stdout(logged), self.assertRaises(subprocess.TimeoutExpired):
                    capture.run(sys.executable, "-c", code, str(child_receipt), timeout=2)
                elapsed = time.monotonic() - started
                self.assertLess(elapsed, 2 + capture.COMMAND_CLEANUP_SECONDS + 3)
                self.assertEqual(len(clients), 1)
                client = clients[0]
                receipt = json.loads(child_receipt.read_text())
                self.assertEqual(receipt["group"], client.pid)
                self.assertEqual(client.returncode, -signal.SIGKILL)
                with self.assertRaises(ChildProcessError):
                    os.waitpid(client.pid, os.WNOHANG)
                cleanup = json.loads(logged.getvalue().splitlines()[0])["command_cleanup"]
                self.assertTrue(cleanup["client_reaped"])
                self.assertEqual(cleanup["group_signal"], "sent")
                self.assertIn("held-stderr", logged.getvalue())
                self.assertIsNone(sentinel.poll())
                # Only the direct child is ours to reap. A terminated orphan
                # may briefly remain a zombie until its system parent reaps it.
                # Group signal delivery does not make parent/descendant exit
                # simultaneous; inspect only this fixture PID with a short bound.
                terminal_deadline = time.monotonic() + 2
                status = "not observed"
                with contextlib.redirect_stdout(io.StringIO()):
                    while True:
                        remaining = terminal_deadline - time.monotonic()
                        self.assertGreater(remaining, 0, "Owned descendant did not become terminal: " + status)
                        try:
                            status = capture.run("ps", "-o", "stat=", "-p", str(receipt["descendant_pid"]),
                                                 timeout=min(0.5, remaining))
                        except subprocess.CalledProcessError as error:
                            self.assertEqual(error.returncode, 1)
                            break
                        except subprocess.TimeoutExpired:
                            continue
                        if not status or status.startswith("Z"):
                            break
                        time.sleep(min(0.05, max(0, terminal_deadline - time.monotonic())))
        finally:
            for client in clients:
                if client.returncode is None:
                    capture.stop_owned_command(client)
            if sentinel.poll() is None:
                sentinel.kill()
            sentinel.wait(timeout=3)

    def test_cleanup_failures_and_unreapable_client_preserve_original_timeout(self):
        original = subprocess.TimeoutExpired(("unit-client",), 0.1, stderr=b"partial stderr")
        process = MagicMock(pid=43210, returncode=None)
        process.communicate.side_effect = original
        process.kill.side_effect = OSError("unit-only client signal failure")
        process.wait.side_effect = subprocess.TimeoutExpired(("unit-client",), capture.COMMAND_CLEANUP_SECONDS)
        process.stdout.close.side_effect = OSError("unit-only pipe error")
        process.stderr.close.side_effect = KeyboardInterrupt()
        logged = io.StringIO()
        with patch.object(capture.subprocess, "Popen", return_value=process) as opened, \
             patch.object(capture.os, "killpg", side_effect=PermissionError("unit-only group error")) as kill_group, \
             contextlib.redirect_stdout(logged), self.assertRaises(subprocess.TimeoutExpired) as caught:
            capture.run("unit-client", timeout=0.1)
        self.assertIs(caught.exception, original)
        self.assertTrue(opened.call_args.kwargs["start_new_session"])
        kill_group.assert_called_once_with(process.pid, signal.SIGKILL)
        process.poll.assert_not_called()
        process.communicate.assert_called_once_with(timeout=0.1)
        process.wait.assert_called_once_with(timeout=capture.COMMAND_CLEANUP_SECONDS)
        process.stdout.close.assert_called_once()
        process.stderr.close.assert_called_once()
        cleanup = json.loads(logged.getvalue().splitlines()[0])["command_cleanup"]
        self.assertEqual(cleanup["wait"], "TimeoutExpired")
        self.assertFalse(cleanup["client_reaped"])
        self.assertEqual(cleanup["stdout_close_error"], "OSError")
        self.assertEqual(cleanup["stderr_close_error"], "KeyboardInterrupt")

    def test_cancellation_keeps_identical_interrupt_after_owned_cleanup(self):
        original = KeyboardInterrupt("unit-only cancellation")
        process = MagicMock(pid=43211, returncode=None)
        process.communicate.side_effect = original

        def reap(*, timeout):
            self.assertEqual(timeout, capture.COMMAND_CLEANUP_SECONDS)
            process.returncode = -signal.SIGKILL
            return process.returncode

        process.wait.side_effect = reap
        with patch.object(capture.subprocess, "Popen", return_value=process), \
             patch.object(capture.os, "killpg") as kill_group, contextlib.redirect_stdout(io.StringIO()), \
             self.assertRaises(KeyboardInterrupt) as caught:
            capture.run("unit-client", timeout=0.1)
        self.assertIs(caught.exception, original)
        kill_group.assert_called_once_with(process.pid, signal.SIGKILL)
        process.poll.assert_not_called()
        process.communicate.assert_called_once_with(timeout=0.1)
        process.wait.assert_called_once_with(timeout=capture.COMMAND_CLEANUP_SECONDS)
        process.stdout.close.assert_called_once()
        process.stderr.close.assert_called_once()

    def test_already_reaped_leader_never_authorizes_a_group_signal(self):
        original = subprocess.TimeoutExpired(("unit-client",), 0.1)
        process = MagicMock(pid=43212, returncode=0)
        process.communicate.side_effect = original
        with patch.object(capture.subprocess, "Popen", return_value=process), \
             patch.object(capture.os, "killpg") as kill_group, contextlib.redirect_stdout(io.StringIO()), \
             self.assertRaises(subprocess.TimeoutExpired) as caught:
            capture.run("unit-client", timeout=0.1)
        self.assertIs(caught.exception, original)
        kill_group.assert_not_called()
        process.kill.assert_not_called()
        process.wait.assert_not_called()
        process.poll.assert_not_called()
        process.stdout.close.assert_called_once()
        process.stderr.close.assert_called_once()


class IOSStoreCaseCollectionTests(unittest.TestCase):
    """Synthetic parser fixtures exercise aggregation; these are never store assets."""

    @staticmethod
    def write_jpeg_fixture(path, width, height):
        frame = struct.pack(">BHHB", 8, height, width, 3) + bytes((1, 17, 0, 2, 17, 0, 3, 17, 0))
        path.write_bytes(b"\xff\xd8\xff\xc0" + struct.pack(">H", len(frame) + 2) + frame + b"\xff\xd9")

    def collection_fixture(self, directory):
        artifacts = directory / "inputs"
        artifacts.mkdir()
        profiles = {item["display"]: item for item in capture.select_devices(*inventories(), "16.0", "27.1")}
        receipts = {}
        for index, (case, (locale, display)) in enumerate(capture.CAPTURE_CASES.items(), 1):
            root = artifacts / capture.artifact_name(COMMIT, case)
            output = root / capture.LOCALES[locale]
            output.mkdir(parents=True)
            raw = report(locale)
            if display == "ipad":
                raw.update(screen_width=1032, screen_height=1376, device_pixel_ratio=2)
            smoke = output / (display + "-home-smoke.json")
            capture.write_json(smoke, raw)
            image = output / (display + "-home.jpg")
            self.write_jpeg_fixture(image, int(raw["screen_width"] * raw["device_pixel_ratio"]),
                                    int(raw["screen_height"] * raw["device_pixel_ratio"]))
            profile = dict(profiles[display])
            row = {"case": case, "status": "captured_candidate", "locale": locale, "store_locale": capture.LOCALES[locale],
                   **profile, "app_launched": True, "public_launch_passed": True,
                   "simulator_udid": f"{index:08X}-0000-4000-8000-000000000001",
                   "observed_device": {"runtime_identifier": profile["runtime_identifier"], "device_type": profile["device_type"],
                       "state": "Booted", "is_available": True, "created_name": f"ViralQuiz-StoreCapture-{index:012x}"},
                   "identity_read_attempts": [{"attempt": 1, "outcome": "verified"}],
                   "simulator_cleanup": {"shutdown": "completed", "delete": "completed"},
                   "smoke_receipt": smoke.relative_to(root).as_posix(), "smoke_sha256": capture.sha(smoke),
                   "image": image.relative_to(root).as_posix(), "capture": capture.validate_capture(image, display, raw)}
            receipt = {"schema_version": "vq_ios_store_screenshot_candidates_v1", "status": "one_homepage_candidate_captured",
                       "request_scope": "single_case", "requested_cases": [case], "expected_capture_count": 1,
                       "candidate_assets_only": True, **dict.fromkeys(capture.CANDIDATE_FALSE_FLAGS, False),
                       "build": {"source_commit": COMMIT, "bundle_identifier": capture.BUNDLE_ID, "version": "1.0.0",
                           "build_number": "1", "minimum_ios": "16.0", "device_families": [1, 2],
                           "executable_sha256": f"{index:064x}", "native_build_sha256": "b" * 64,
                           "public_files_manifest_sha256": "c" * 64, "public_files_count": 112, "debug_simulator_build": True},
                       "xcode": "Xcode 27.1\nBuild version 18B77", "simulator_sdk": "27.1",
                       "runtime_selection_policy": "installed_generic_ios_not_newer_than_simulator_sdk",
                       "device_pair_selection_policy": "observed_available_installed_pairs_only",
                       "pair_inventory_command": "xcrun simctl list devices available --json",
                       "selected_devices": [profile], "captures": [row]}
            capture.write_json(root / "capture-receipt.json", receipt)
            receipts[case] = (root, receipt)
        return artifacts, receipts

    def collect(self, artifacts, output, result="success"):
        with contextlib.redirect_stdout(io.StringIO()):
            receipt = capture.aggregate_cases(artifacts, output, COMMIT, result)
        self.assertEqual(json.loads((output / "collection-receipt.json").read_text()), receipt)
        self.assertTrue(receipt["completed_at_utc"].endswith("Z"))
        return receipt

    def test_capture_default_order_and_explicit_one_case_do_not_claim_the_same_scope(self):
        runtimes, types, devices = inventories()
        for case in (None, *capture.CAPTURE_CASES):
            with self.subTest(case=case), tempfile.TemporaryDirectory() as tmp:
                # A single phone case does not depend on a usable iPad pair.
                actual_types = types if case is None or case.endswith("ipad") else types[:4]
                responses = {
                    ("xcrun", "simctl", "list", "runtimes", "--json"): json.dumps({"runtimes": runtimes}),
                    ("xcrun", "simctl", "list", "devicetypes", "--json"): json.dumps({"devicetypes": actual_types}),
                    ("xcrun", "simctl", "list", "devices", "available", "--json"): json.dumps({"devices": devices}),
                    ("xcrun", "--sdk", "iphonesimulator", "--show-sdk-version"): "27.1",
                    ("xcodebuild", "-version"): "Xcode 27.1\nBuild version 18B77",
                }
                def captured(_app, _evidence, _device, _locale, row, _save):
                    row["status"] = "captured_candidate"
                output = Path(tmp) / "capture"
                with patch.object(capture, "inspect_app", return_value={"minimum_ios": "16.0"}), \
                     patch.object(capture, "run", side_effect=lambda *args, **kwargs: responses[args]), \
                     patch.object(capture, "capture_case", side_effect=captured) as invoked, \
                     contextlib.redirect_stdout(io.StringIO()):
                    capture.main(Path(tmp) / "App.app", output, COMMIT, case)
                expected = [case] if case else list(capture.CAPTURE_CASES)
                self.assertEqual([call.args[4]["case"] for call in invoked.call_args_list], expected)
                self.assertEqual([(call.args[3], call.args[2]["display"]) for call in invoked.call_args_list],
                                 [capture.CAPTURE_CASES[item] for item in expected])
                receipt = json.loads((output / "capture-receipt.json").read_text())
                self.assertEqual(receipt["expected_capture_count"], len(expected))
                self.assertEqual(receipt["requested_cases"], expected)
                self.assertEqual(receipt["request_scope"], "single_case" if case else "all_cases")
                self.assertEqual(receipt["status"], "one_homepage_candidate_captured" if case else "four_homepage_candidates_captured")
        with tempfile.TemporaryDirectory() as tmp, patch.object(capture, "run") as command, \
             patch.object(capture, "inspect_app") as inspect, self.assertRaises(ValueError):
            capture.main(Path(tmp) / "App.app", Path(tmp) / "output", COMMIT, "en-US-max")
        command.assert_not_called()
        inspect.assert_not_called()

    def test_exact_four_cases_preserve_originals_and_distinct_executable_hashes_without_release_claims(self):
        with tempfile.TemporaryDirectory() as tmp:
            artifacts, _ = self.collection_fixture(Path(tmp))
            before = {path.relative_to(artifacts): path.read_bytes() for path in artifacts.rglob("*") if path.is_file()}
            result = self.collect(artifacts, Path(tmp) / "collection")
            self.assertTrue(result["complete"])
            self.assertEqual(result["validated_capture_count"], 4)
            self.assertEqual([item["case"] for item in result["cases"]], list(capture.CAPTURE_CASES))
            self.assertEqual(len({item["build"]["executable_sha256"] for item in result["cases"]}), 4)
            self.assertTrue(all(result[key] is False for key in capture.CANDIDATE_FALSE_FLAGS))
            self.assertEqual(result["errors"], [])
            self.assertEqual(before, {path.relative_to(artifacts): path.read_bytes()
                                      for path in artifacts.rglob("*") if path.is_file()})

    def test_missing_extra_duplicate_and_wrong_case_fail_but_keep_valid_partial_evidence(self):
        for mode in ("missing", "duplicate", "wrong_case", "extra_file", "missing_root"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as tmp:
                artifacts, receipts = self.collection_fixture(Path(tmp))
                root, receipt = receipts["zh-Hans-ipad"]
                if mode == "missing":
                    shutil.rmtree(root)
                elif mode == "duplicate":
                    shutil.copytree(root, artifacts / "duplicate-case")
                elif mode == "wrong_case":
                    receipt["captures"][0]["case"] = "en-US-ipad"
                    capture.write_json(root / "capture-receipt.json", receipt)
                elif mode == "extra_file":
                    (artifacts / "unexpected-unit-only-file").write_text("not a case")
                else:
                    shutil.rmtree(artifacts)
                result = self.collect(artifacts, Path(tmp) / "collection")
                self.assertFalse(result["complete"])
                self.assertTrue(result["errors"])
                self.assertEqual(result["validated_capture_count"], 0 if mode == "missing_root" else
                                 3 if mode in ("missing", "wrong_case") else 4)

    def test_wrong_source_resource_hashes_or_package_identity_cannot_form_a_set(self):
        mutations = (("source_commit", "d" * 40), ("native_build_sha256", "d" * 64),
                     ("public_files_manifest_sha256", "d" * 64), ("public_files_count", 113),
                     ("build_number", "2"), ("bundle_identifier", "unit.invalid"), ("device_families", [1]),
                     ("debug_simulator_build", False))
        for key, value in mutations:
            with self.subTest(field=key), tempfile.TemporaryDirectory() as tmp:
                artifacts, receipts = self.collection_fixture(Path(tmp))
                root, receipt = receipts["zh-Hans-ipad"]
                receipt["build"][key] = value
                capture.write_json(root / "capture-receipt.json", receipt)
                self.assertFalse(self.collect(artifacts, Path(tmp) / "collection")["complete"])

    def test_per_display_locale_profiles_must_match_and_actual_device_bounds_remain_required(self):
        for mode in ("runtime_build", "model", "sdk", "pixels", "observed_type", "runtime_id", "newer_runtime"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as tmp:
                artifacts, receipts = self.collection_fixture(Path(tmp))
                root, receipt = receipts["zh-Hans-iphone"]
                row, selected = receipt["captures"][0], receipt["selected_devices"][0]
                if mode == "runtime_build":
                    row["runtime_build"] = selected["runtime_build"] = "different-build"
                elif mode == "model":
                    row["device_name"] = selected["device_name"] = "iPhone 16"
                    row["device_type"] = selected["device_type"] = "com.apple.CoreSimulator.SimDeviceType.iPhone-16"
                    row["observed_device"]["device_type"] = row["device_type"]
                elif mode == "sdk":
                    receipt["simulator_sdk"] = "27.2"
                elif mode == "pixels":
                    smoke, image = root / row["smoke_receipt"], root / row["image"]
                    raw = json.loads(smoke.read_text())
                    raw.update(screen_width=393, screen_height=852)
                    capture.write_json(smoke, raw)
                    row["smoke_sha256"] = capture.sha(smoke)
                    self.write_jpeg_fixture(image, 1179, 2556)
                    row["capture"] = capture.validate_capture(image, "iphone", raw)
                elif mode == "observed_type":
                    row["observed_device"]["device_type"] = "com.apple.CoreSimulator.SimDeviceType.iPhone-16"
                elif mode == "runtime_id":
                    row["runtime_identifier"] = selected["runtime_identifier"] = RUNTIME + "-iPhone19-4"
                    row["observed_device"]["runtime_identifier"] = row["runtime_identifier"]
                else:
                    row["runtime_version"] = selected["runtime_version"] = "27.2"
                    row["runtime_identifier"] = selected["runtime_identifier"] = RUNTIME.replace("27-0", "27-2")
                    row["observed_device"]["runtime_identifier"] = row["runtime_identifier"]
                capture.write_json(root / "capture-receipt.json", receipt)
                result = self.collect(artifacts, Path(tmp) / "collection")
                self.assertFalse(result["complete"])
                if mode in ("runtime_build", "model", "sdk", "pixels"):
                    self.assertIn({"code": "locale_device_profiles_differ", "display": "iphone"}, result["errors"])

    def test_smoke_and_jpeg_bytes_and_existing_runtime_predicates_are_revalidated(self):
        for mode in ("smoke_hash", "image_hash", "locale", "safe_area", "session", "document", "dimensions"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as tmp:
                artifacts, receipts = self.collection_fixture(Path(tmp))
                root, receipt = receipts["en-US-iphone"]
                row = receipt["captures"][0]
                smoke, image = root / row["smoke_receipt"], root / row["image"]
                if mode == "smoke_hash":
                    smoke.write_text(smoke.read_text() + "\n")
                elif mode == "image_hash":
                    row["capture"]["sha256"] = "e" * 64
                elif mode == "dimensions":
                    self.write_jpeg_fixture(image, 100, 200)
                else:
                    raw = json.loads(smoke.read_text())
                    if mode == "locale":
                        raw["document_locale"] = "zh-CN"
                    elif mode == "safe_area":
                        raw["native_safe_area_passed"] = False
                    elif mode == "session":
                        raw["session_absent"] = False
                    else:
                        raw["document_id"] = BEFORE_DOCUMENT_ID
                    capture.write_json(smoke, raw)
                    row["smoke_sha256"] = capture.sha(smoke)
                capture.write_json(root / "capture-receipt.json", receipt)
                result = self.collect(artifacts, Path(tmp) / "collection")
                self.assertFalse(result["complete"])
                self.assertEqual(result["validated_capture_count"], 3)

    def test_absolute_traversal_and_symlink_paths_and_diagnostics_never_become_candidates(self):
        for mode in ("absolute", "traversal", "file_link", "case_link", "diagnostic_path", "diagnostic_row"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as tmp:
                artifacts, receipts = self.collection_fixture(Path(tmp))
                root, receipt = receipts["en-US-iphone"]
                row = receipt["captures"][0]
                if mode == "absolute":
                    row["image"] = "/tmp/unit-only-private-path.jpg"
                elif mode == "traversal":
                    row["smoke_receipt"] = "../unit-only-private-path.json"
                elif mode == "file_link":
                    image = root / row["image"]
                    outside = Path(tmp) / "outside.jpg"
                    image.rename(outside)
                    image.symlink_to(outside)
                elif mode == "case_link":
                    outside = Path(tmp) / "outside-case"
                    root.rename(outside)
                    root.symlink_to(outside, target_is_directory=True)
                elif mode == "diagnostic_path":
                    row["image"] = "en-US/iphone-home-diagnostic.jpg"
                else:
                    row["diagnostic_capture_attempted"] = True
                capture.write_json(root / "capture-receipt.json", receipt)
                result = self.collect(artifacts, Path(tmp) / "collection")
                self.assertFalse(result["complete"])
                self.assertNotIn("unit-only-private", json.dumps(result))

    def test_owned_deletion_and_distinct_simulators_required_but_shutdown_error_is_retained(self):
        for mode in ("delete_failed", "duplicate_uuid", "duplicate_name", "identity_failed", "shutdown_failed"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as tmp:
                artifacts, receipts = self.collection_fixture(Path(tmp))
                root, receipt = receipts["zh-Hans-ipad"]
                row = receipt["captures"][0]
                first = receipts["en-US-iphone"][1]["captures"][0]
                if mode == "delete_failed":
                    row["simulator_cleanup"]["delete"] = "TimeoutExpired"
                elif mode == "duplicate_uuid":
                    row["simulator_udid"] = first["simulator_udid"]
                elif mode == "duplicate_name":
                    row["observed_device"]["created_name"] = first["observed_device"]["created_name"]
                elif mode == "identity_failed":
                    row["identity_read_attempts"][0]["outcome"] = "timed_out"
                else:
                    row["simulator_cleanup"]["shutdown"] = "CalledProcessError"
                capture.write_json(root / "capture-receipt.json", receipt)
                result = self.collect(artifacts, Path(tmp) / "collection")
                self.assertEqual(result["complete"], mode == "shutdown_failed")
                if mode == "shutdown_failed":
                    self.assertEqual(result["cases"][-1]["simulator_cleanup"]["shutdown"], "CalledProcessError")

    def test_optional_progress_is_hash_bound_diagnostic_only_and_cannot_be_orphaned(self):
        for mode in ("valid_failed_progress", "changed_bytes", "wrong_path", "wrong_size", "claimed_acceptance",
                     "row_claimed_acceptance", "missing_file", "orphan_file", "duplicate_key", "nonfinite"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as tmp:
                artifacts, receipts = self.collection_fixture(Path(tmp))
                root, receipt = receipts["en-US-iphone"]
                row = receipt["captures"][0]
                path = root / "en-US/iphone-home-progress.json"
                diagnostic = {**progress(), "phase_status": "failed", "failure": "diagnostic_only_fixture"}
                capture.write_json(path, diagnostic)
                reference = {"file": path.relative_to(root).as_posix(), "sha256": capture.sha(path),
                             "bytes": path.stat().st_size, "final_acceptance": False}
                row["observer_progress"] = reference
                if mode == "changed_bytes":
                    path.write_text(path.read_text() + "\n")
                elif mode == "wrong_path":
                    reference["file"] = "../outside-progress.json"
                elif mode == "wrong_size":
                    reference["bytes"] += 1
                elif mode == "claimed_acceptance":
                    diagnostic["final_acceptance"] = True
                    capture.write_json(path, diagnostic)
                    reference.update(sha256=capture.sha(path), bytes=path.stat().st_size)
                elif mode == "row_claimed_acceptance":
                    reference["final_acceptance"] = True
                elif mode == "missing_file":
                    path.unlink()
                elif mode == "orphan_file":
                    del row["observer_progress"]
                elif mode in ("duplicate_key", "nonfinite"):
                    path.write_text('{"final_acceptance":true,"final_acceptance":false}' if mode == "duplicate_key"
                                    else '{"final_acceptance":false,"elapsed_seconds":NaN}')
                    reference.update(sha256=capture.sha(path), bytes=path.stat().st_size)
                capture.write_json(root / "capture-receipt.json", receipt)
                result = self.collect(artifacts, Path(tmp) / "collection")
                self.assertEqual(result["complete"], mode == "valid_failed_progress")
                if mode == "valid_failed_progress":
                    self.assertEqual(result["cases"][0]["observer_progress"], reference)
                    self.assertNotIn("diagnostic_only_fixture", json.dumps(result))

    def test_incomplete_case_or_matrix_failure_cannot_pass_even_with_four_valid_files(self):
        for mode in ("status", "count", "extra_row", "paid_gate", "matrix_failed", "matrix_cancelled", "matrix_skipped"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as tmp:
                artifacts, receipts = self.collection_fixture(Path(tmp))
                root, receipt = receipts["en-US-iphone"]
                matrix_result = "success"
                if mode == "status":
                    receipt["status"] = "failed"
                elif mode == "count":
                    receipt["expected_capture_count"] = 4
                elif mode == "extra_row":
                    receipt["captures"].append(dict(receipt["captures"][0]))
                elif mode == "paid_gate":
                    receipt["purchases_enabled"] = True
                else:
                    matrix_result = {"matrix_failed": "failure", "matrix_cancelled": "cancelled", "matrix_skipped": "skipped"}[mode]
                capture.write_json(root / "capture-receipt.json", receipt)
                result = self.collect(artifacts, Path(tmp) / "collection", matrix_result)
                self.assertFalse(result["complete"])
                self.assertFalse(result["store_submission_ready"])

    def test_malformed_duplicate_key_nonfinite_and_oversized_json_fail_closed(self):
        for contents in ('{"status":"failed","status":"one_homepage_candidate_captured"}', '{"value":NaN}',
                         '{"value":Infinity}', '{"value":1e999}', '[]', '{',
                         '{"padding":"' + "x" * capture.PROGRESS_MAX_BYTES + '"}'):
            with self.subTest(contents=contents[:35]), tempfile.TemporaryDirectory() as tmp:
                artifacts, receipts = self.collection_fixture(Path(tmp))
                (receipts["en-US-iphone"][0] / "capture-receipt.json").write_text(contents)
                self.assertFalse(self.collect(artifacts, Path(tmp) / "collection")["complete"])

    def test_abandoned_matrix_keeps_failure_receipt_even_with_all_four_valid_captures(self):
        for count in (0, 3, 4):
            with self.subTest(count=count), tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()):
                artifacts, receipts = self.collection_fixture(Path(tmp))
                if count == 0:
                    shutil.rmtree(artifacts)
                elif count == 3:
                    shutil.rmtree(receipts["en-US-iphone"][0])
                output = Path(tmp) / "collection"
                self.assertEqual(capture.cli(["--aggregate", str(artifacts), "--evidence", str(output),
                                              "--expected-commit", COMMIT, "--matrix-result", "abandoned"]), 1)
                receipt = json.loads((output / "collection-receipt.json").read_text())
                self.assertEqual(receipt["matrix_result"], "abandoned")
                self.assertEqual(receipt["validated_capture_count"], count)
                self.assertIn({"code": "matrix_jobs_not_successful"}, receipt["errors"])
                self.assertFalse(receipt["complete"])
                self.assertTrue(all(receipt[key] is False for key in capture.CANDIDATE_FALSE_FLAGS))

    def test_cli_keeps_default_and_refuses_mixed_modes_and_reports_failed_collection_nonzero(self):
        common = ["--evidence", "unused-output", "--expected-commit", COMMIT]
        with patch.object(capture, "main") as invoked:
            self.assertEqual(capture.cli(["--app", "unit.app", *common]), 0)
            invoked.assert_called_once_with(Path("unit.app"), Path("unused-output"), COMMIT, None)
        for arguments in (["--app", "unit.app", "--aggregate", "inputs"],
                          ["--app", "unit.app", "--matrix-result", "success"],
                          ["--aggregate", "inputs", "--matrix-result", "unknown"],
                          ["--aggregate", "inputs"], ["--aggregate", "inputs", "--matrix-result", "success", "--case", "en-US-iphone"],
                          ["--app", "unit.app", "--case", "invalid"]):
            with self.subTest(arguments=arguments), contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as error:
                capture.cli([*arguments, *common])
            self.assertEqual(error.exception.code, 2)
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()):
            output = Path(tmp) / "collection"
            self.assertEqual(capture.cli(["--aggregate", str(Path(tmp) / "missing"), "--evidence", str(output),
                                          "--expected-commit", COMMIT, "--matrix-result", "failure"]), 1)
            self.assertFalse(json.loads((output / "collection-receipt.json").read_text())["complete"])


if __name__ == "__main__":
    unittest.main()
