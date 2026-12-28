"""Test delivery gates and Android output parsing; these are not device results."""
from pathlib import Path
import importlib.util
import io
import json
import tempfile
import unittest
import xml.etree.ElementTree as ET
from types import SimpleNamespace
from unittest.mock import patch
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("vq_test_ads_launch", ROOT / "mobile/check_test_ads_launch.py")
launch = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(launch)

FOREGROUND = "topResumedActivity=ActivityRecord{abc u0 com.playviralquiz.mobile/.MainActivity t12}"

def image_fixture(blank=False):
    picture = Image.new("RGB", (360, 640), "#0c1020")
    draw = ImageDraw.Draw(picture)
    if not blank:
        for row in range(16):
            draw.rectangle((20, 110 + row * 25, 340, 135 + row * 25),
                           fill=(row * 15, 240 - row * 12, 40 + row * 10))
    # System-bar decoration must never make a blank app pass.
    draw.rectangle((10, 10, 150, 30), fill="white")
    draw.rectangle((100, 615, 260, 625), fill="white")
    data = io.BytesIO()
    picture.save(data, format="PNG")
    return data.getvalue()


PNG = image_fixture()
UI = '''<?xml version="1.0" encoding="UTF-8"?>
<hierarchy rotation="0"><node package="com.playviralquiz.mobile" class="android.webkit.WebView" bounds="[0,50][360,610]">
 <node text="Can you get all five?" bounds="[20,120][340,200]" />
 <node text="Take the challenge →" class="android.widget.Button" clickable="true" enabled="true" bounds="[20,250][340,300]" />
 <node clickable="true" enabled="true" bounds="[0,550][120,610]"><node text="Home" bounds="[10,570][110,600]" /></node>
 <node clickable="true" enabled="true" bounds="[120,550][240,610]"><node content-desc="Premium" bounds="[130,570][230,600]" /></node>
 <node clickable="true" enabled="true" bounds="[240,550][360,610]"><node text="Account" bounds="[250,570][350,600]" /></node>
</node></hierarchy>'''


def checksums(root):
    paths = sorted(path for path in root.iterdir() if path.name != "SHA256SUMS.txt")
    (root / "SHA256SUMS.txt").write_text("".join(f"{launch.digest(path)}  {path.name}\n" for path in paths))


def fixture(root):
    root.mkdir()
    apk = root / launch.APK_NAME
    apk.write_bytes(b"unit fixture only; not an Android APK")
    receipt = {
        "phase": "verified_test_ads_debug_apk", "application_id": launch.APP_ID, "version_code": 10000,
        "source_commit": "a" * 40, "workflow_run_id": "1234", "workflow_run_attempt": 1,
        "installation_scope": "dedicated_emulator_only", "entitlement_verification_required": True,
        "compiled_debug_constants": {"VQ_ADS_MODE": "test", "VQ_ADS_ENABLED": True,
                                     "VQ_PRODUCTION_PURCHASES": False, "VQ_LICENSE_TEST_PURCHASES": False},
        "apk": {"name": launch.APK_NAME, "sha256": launch.digest(apk)},
    }
    for key in ("production_ads_enabled", "production_purchases_enabled", "license_test_purchases_enabled",
                "device_install_verified", "cold_start_verified", "home_visible_verified", "ads_display_acceptance_complete",
                "membership_acceptance_complete", "store_submission_ready", "store_uploaded"):
        receipt[key] = False
    (root / launch.RECEIPT).write_text(json.dumps(receipt))
    checksums(root)
    return receipt


def evidence(root):
    root.mkdir()
    phases = []
    for index, name in enumerate(("first-cold-start", "second-cold-start")):
        for suffix in ("-start.txt", "-crash.txt", "-events.txt", "-ui-dump.txt", "-main-system.txt"):
            (root / (name + suffix)).write_text("fixture log\n")
        (root / (name + ".png")).write_bytes(PNG)
        (root / (name + "-ui.xml")).write_text(UI)
        phases.append({"phase": name, "pid": 1000 + index, "foreground_activity": FOREGROUND,
                       "stable_seconds": 10, "crash_free": True, "screenshot": name + ".png",
                       "home_visible_verified": True, "ready_seconds": 12.5, "ui_tree": name + "-ui.xml"})
    return phases


class TestAdsLaunchTests(unittest.TestCase):
    def test_artifact_requires_unchanged_apk_and_complete_checksums(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / "artifact"
            fixture(root)
            launch.read_artifact(root)
            (root / launch.APK_NAME).write_bytes(b"different APK")
            with self.assertRaisesRegex(ValueError, "checksum"):
                launch.read_artifact(root)
            checksums(root)
            with self.assertRaisesRegex(ValueError, "differs"):
                launch.read_artifact(root)

    def test_delivery_gate_cannot_preclaim_acceptance_or_enable_production(self):
        mutations = ({"device_install_verified": True}, {"cold_start_verified": True}, {"home_visible_verified": True},
                     {"production_ads_enabled": True}, {"production_purchases_enabled": True},
                     {"license_test_purchases_enabled": True}, {"entitlement_verification_required": False},
                     {"ads_display_acceptance_complete": True}, {"membership_acceptance_complete": True},
                     {"installation_scope": "phone"})
        for mutation in mutations:
            with self.subTest(mutation=mutation), tempfile.TemporaryDirectory() as directory:
                root = Path(directory) / "artifact"
                receipt = fixture(root)
                receipt.update(mutation)
                (root / launch.RECEIPT).write_text(json.dumps(receipt))
                checksums(root)
                with self.assertRaises(ValueError):
                    launch.read_artifact(root)

    def test_foreground_is_resumed_activity_not_a_history_entry(self):
        self.assertEqual(launch.foreground_activity("    " + FOREGROUND), FOREGROUND)
        full = "mResumedActivity: ActivityRecord{abc u0 com.playviralquiz.mobile/com.playviralquiz.mobile.MainActivity t12}"
        self.assertEqual(launch.foreground_activity(full), full)
        for line in ("Hist #0: " + FOREGROUND, "mLastPausedActivity: " + FOREGROUND,
                     FOREGROUND.replace("/.MainActivity", "/.OtherActivity"),
                     FOREGROUND.replace("viralquiz.mobile", "other.mobile")):
            self.assertIsNone(launch.foreground_activity(line))

    def test_app_crash_native_crash_or_anr_rejects_but_unrelated_system_log_does_not(self):
        launch.check_crashes("Process: com.android.systemui", "am_proc_start: " + launch.APP_ID)
        for line in ("Process: " + launch.APP_ID, "Cmdline: " + launch.APP_ID,
                     ">>> " + launch.APP_ID + " <<<", "am_crash: [0,123," + launch.APP_ID + "]",
                     "am_anr: [0,123," + launch.APP_ID + "]"):
            with self.subTest(line=line), self.assertRaisesRegex(ValueError, "crash or ANR"):
                launch.check_crashes(line, "")

    def test_two_distinct_launches_and_installed_hash_are_required_before_delivery(self):
        for problem in ("same_pid", "one_phase", "different_apk", "missing_png", "blank_png", "missing_home", "not_ready"):
            with self.subTest(problem=problem), tempfile.TemporaryDirectory() as directory:
                root, diagnostic = Path(directory) / "artifact", Path(directory) / "diagnostics"
                receipt = fixture(root)
                phases = evidence(diagnostic)
                apk_hash = receipt["apk"]["sha256"]
                if problem == "same_pid":
                    phases[1]["pid"] = phases[0]["pid"]
                elif problem == "one_phase":
                    phases.pop()
                elif problem == "different_apk":
                    apk_hash = "b" * 64
                elif problem == "blank_png":
                    (diagnostic / phases[1]["screenshot"]).write_bytes(image_fixture(blank=True))
                elif problem == "missing_home":
                    (diagnostic / phases[1]["ui_tree"]).write_text(UI.replace('text="Account"', 'text="Something else"'))
                elif problem == "not_ready":
                    phases[1]["home_visible_verified"] = False
                else:
                    (diagnostic / phases[0]["screenshot"]).unlink()
                with self.assertRaises(ValueError):
                    launch.finish_artifact(root, diagnostic, apk_hash, phases)
                self.assertFalse(json.loads((root / launch.RECEIPT).read_text())["device_install_verified"])

    def test_device_must_match_selected_emulator_image_and_api(self):
        for api in ("35", "37"):
            details = ["emulator-5554", "1", "0", api, "x86_64"]
            with patch.object(launch, "adb_text", side_effect=details):
                self.assertEqual(launch.check_device(api), api)
            for index, value in [(0, "physical"), (1, "0"), (3, "35" if api == "37" else "37"), (4, "arm64-v8a")]:
                changed = details.copy()
                changed[index] = value
                with patch.object(launch, "adb_text", side_effect=changed), self.assertRaises(ValueError):
                    launch.check_device(api)
        with patch.object(launch, "adb_text") as adb, self.assertRaises(ValueError):
            launch.check_device("36")
        adb.assert_not_called()

    def test_alternate_emulator_receipt_is_not_api37_or_a_display_pass(self):
        with tempfile.TemporaryDirectory() as directory:
            root, diagnostic = Path(directory) / "artifact", Path(directory) / "diagnostics"
            before = fixture(root)
            result = launch.finish_artifact(root, diagnostic, before["apk"]["sha256"], evidence(diagnostic), "35")
            self.assertEqual(result["device"], "disposable_api35_google_apis_x86_64_emulator")
            self.assertFalse(result["ad_display_exercised"])
            self.assertFalse(json.loads((root / launch.RECEIPT).read_text())["ads_display_acceptance_complete"])
            launch.check_checksums(root)

    def test_success_changes_only_install_startup_gates_and_rehashes_evidence(self):
        with tempfile.TemporaryDirectory() as directory:
            root, diagnostic = Path(directory) / "artifact", Path(directory) / "diagnostics"
            before = fixture(root)
            phases = evidence(diagnostic)
            launch.finish_artifact(root, diagnostic, before["apk"]["sha256"], phases)
            after = json.loads((root / launch.RECEIPT).read_text())
            self.assertTrue(after["device_install_verified"])
            self.assertTrue(after["cold_start_verified"])
            self.assertTrue(after["home_visible_verified"])
            for key in ("production_ads_enabled", "production_purchases_enabled", "license_test_purchases_enabled",
                        "ads_display_acceptance_complete", "membership_acceptance_complete",
                        "store_submission_ready", "store_uploaded"):
                self.assertFalse(after[key])
            self.assertEqual(after["apk"]["sha256"], before["apk"]["sha256"])
            launch.check_checksums(root)
            self.assertTrue((root / after["startup_evidence"]).is_file())

    def test_home_tree_requires_app_webview_visible_title_and_distinct_live_controls(self):
        actual = launch.check_home_tree(UI)
        self.assertTrue(actual["home_title_visible"])
        self.assertEqual(set(actual["controls"]), {"take the challenge", "home", "premium", "account"})
        replacements = (
            (launch.APP_ID, "com.other.app"), ("android.webkit.WebView", "android.widget.FrameLayout"),
            ("Can you get all five?", "Loading"), ("Take the challenge →", "Please wait"),
            ('text="Account"', 'text="Other"'), ('content-desc="Premium"', 'content-desc="Other"'),
            ('bounds="[250,570][350,600]"', 'bounds="[250,570][250,600]"'),
            ('bounds="[250,570][350,600]"', 'bounds="[250,700][350,750]"'),
            ('text="Account"', 'text="Account" visible-to-user="false"'),
            ('clickable="true"', 'clickable="false"'), ('enabled="true"', 'enabled="false"'),
        )
        for before, after in replacements:
            with self.subTest(before=before), self.assertRaises(ValueError):
                launch.check_home_tree(UI.replace(before, after))
        with self.assertRaises(ValueError):
            launch.check_home_tree("not XML")

    def test_pixel_guard_ignores_system_bars_and_rejects_pure_background(self):
        self.assertGreaterEqual(launch.check_home_pixels(PNG)["quantized_colors"], 16)
        with self.assertRaisesRegex(ValueError, "blank"):
            launch.check_home_pixels(image_fixture(blank=True))

    def test_nested_webview_wrapper_keeps_the_same_home_requirements(self):
        # Run 49120601046 exposed the native wrapper and rendered document as
        # nested, same-package WebViews with the same bounds, not two pages.
        tree = ET.fromstring(UI)
        rendered = tree[0]
        wrapper = ET.Element("node", {"package": launch.APP_ID, "class": "android.webkit.WebView",
                                     "bounds": rendered.get("bounds"), "clickable": "false"})
        tree.remove(rendered)
        wrapper.append(rendered)
        tree.append(wrapper)
        source = ET.tostring(tree, encoding="unicode")
        self.assertEqual(launch.check_home_tree(source), launch.check_home_tree(UI))
        with self.assertRaisesRegex(ValueError, "control is missing"):
            launch.check_home_tree(source.replace('text="Account"', 'text="Other"'))

    def test_api35_inert_wrapper_clips_bottom_rounding_only(self):
        tree = ET.fromstring(UI)
        document = tree[0]
        document.attrib.update({"enabled": "true", "scrollable": "true"})
        wrapper = ET.Element("node", {"class": "android.webkit.WebView", "package": launch.APP_ID,
                                     "bounds": document.get("bounds"), "enabled": "true",
                                     "clickable": "false", "focusable": "false", "scrollable": "false"})
        tree.remove(document)
        wrapper.append(document)
        tree.append(wrapper)

        def source():
            return ET.tostring(tree, encoding="unicode")

        expected = launch.check_home_tree(UI)
        for bottom in (611, 612):
            document.set("bounds", f"[0,50][360,{bottom}]")
            self.assertEqual(launch.check_home_tree(source()), expected)
        # A control in the two clipped rows cannot establish home visibility.
        with self.assertRaisesRegex(ValueError, "control is missing"):
            launch.check_home_tree(source().replace("[250,570][350,600]", "[250,610][350,612]"))
        for rect in ("[0,50][360,613]", "[0,50][360,608]", "[1,50][360,612]",
                     "[0,51][360,612]", "[0,50][359,612]"):
            with self.subTest(rect=rect), self.assertRaisesRegex(ValueError, "Ambiguous"):
                launch.check_home_tree(source().replace("[0,50][360,612]", rect))
        for key, value in (("clickable", "true"), ("enabled", "false"), ("scrollable", "true"),
                           ("focusable", "true"), ("text", "another page"), ("content-desc", "dialog")):
            original = wrapper.get(key, "")
            wrapper.set(key, value)
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, "Ambiguous"):
                launch.check_home_tree(source())
            wrapper.set(key, original)
        wrapper.append(ET.Element("node", {"class": "android.widget.TextView"}))
        with self.assertRaisesRegex(ValueError, "Ambiguous"):
            launch.check_home_tree(source())

    def test_sibling_or_different_bounds_webviews_remain_ambiguous(self):
        for problem in ("root_sibling", "nested_sibling", "different_bounds"):
            with self.subTest(problem=problem):
                tree = ET.fromstring(UI)
                rendered = tree[0]
                wrapper = ET.Element("node", {"package": launch.APP_ID, "class": "android.webkit.WebView",
                                             "bounds": rendered.get("bounds")})
                if problem == "root_sibling":
                    tree.append(wrapper)
                else:
                    tree.remove(rendered)
                    wrapper.append(rendered)
                    tree.append(wrapper)
                    if problem == "nested_sibling":
                        wrapper.append(ET.fromstring(UI)[0])
                    else:
                        wrapper.set("bounds", "[0,0][360,640]")
                with self.assertRaises(ValueError):
                    launch.check_home_tree(ET.tostring(tree, encoding="unicode"))

    def test_failed_ui_dump_never_reads_a_previous_file(self):
        with tempfile.TemporaryDirectory() as directory:
            diagnostics = Path(directory)
            calls = []
            def fake_adb(*args, **kwargs):
                calls.append(args)
                if args[:3] == ("shell", "uiautomator", "dump"):
                    return SimpleNamespace(returncode=0, stdout=b"ERROR: null root node", stderr=b"")
                raise AssertionError("A failed dump must not cat any file")
            with patch.object(launch, "adb", side_effect=fake_adb), self.assertRaises(ValueError):
                launch.read_fresh_ui_tree("fixture", diagnostics, launch.time.monotonic() + 60)
            self.assertEqual(len(calls), 1)
            self.assertFalse((diagnostics / "fixture-ui.xml").exists())

    def test_each_ui_observation_uses_a_new_device_path(self):
        with tempfile.TemporaryDirectory() as directory:
            diagnostics, paths = Path(directory), []
            def fake_adb(*args, **kwargs):
                if args[:3] == ("shell", "uiautomator", "dump"):
                    paths.append(args[-1])
                    return SimpleNamespace(returncode=0, stdout=("UI hierarchy dumped to: " + args[-1]).encode(), stderr=b"")
                self.assertEqual(args, ("shell", "cat", paths[-1]))
                return SimpleNamespace(returncode=0, stdout=UI.encode(), stderr=b"")
            with patch.object(launch, "adb", side_effect=fake_adb):
                for _ in range(2):
                    self.assertEqual(launch.read_fresh_ui_tree("fixture", diagnostics, launch.time.monotonic() + 60), UI)
            self.assertNotEqual(paths[0], paths[1])


class LauncherPreflightTests(unittest.TestCase):
    HOME = ('<hierarchy><node package="com.google.android.apps.nexuslauncher" '
            'enabled="true" bounds="[0,0][1080,2400]" /></hierarchy>')
    BLOCKED = """<hierarchy><node package="android" class="android.widget.FrameLayout" bounds="[28,979][1052,1485]">
        <node package="android" resource-id="android:id/alertTitle" bounds="[133,1068][947,1131]" text="Pixel Launcher isn't responding"/>
        <node package="android" resource-id="android:id/aerr_close" bounds="[70,1170][1010,1296]" text="Close app"/>
        <node package="android" resource-id="android:id/aerr_wait" bounds="[70,1296][1010,1422]" text="Wait"/>
        </node></hierarchy>"""

    def observe(self, folder, samples):
        clock = [0]
        def sleep(seconds):
            clock[0] += seconds
        with patch.object(launch.time, "monotonic", side_effect=lambda: clock[0]), \
                patch.object(launch.time, "sleep", side_effect=sleep), \
                patch.object(launch, "read_fresh_ui_tree", side_effect=samples), \
                patch.object(launch, "adb", side_effect=AssertionError("No extra device commands")):
            launch.wait_for_launcher(folder)
        return clock[0]

    def test_stable_launcher_does_not_count_as_app_evidence(self):
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            self.assertEqual(self.observe(folder, [self.HOME] * 4), 9)
            self.assertEqual(list(folder.iterdir()), [])
            with self.assertRaisesRegex(ValueError, "visible app WebView"):
                launch.check_home_tree(self.HOME)

    def test_must_restart_stability_interval_on_missing_or_different_observation(self):
        other = self.HOME.replace("com.google.android.apps.nexuslauncher", "com.android.launcher3")
        with tempfile.TemporaryDirectory() as directory:
            for interruption in (UI, other, ValueError("dump failed"), "<broken>",
                                 self.HOME.replace('enabled="true"', 'enabled="false"')):
                with self.subTest(interruption=interruption):
                    elapsed = self.observe(Path(directory), [self.HOME] * 2 + [interruption] + [self.HOME] * 4)
                    self.assertEqual(elapsed, 18)

    def test_unready_device_is_bounded_and_cannot_reuse_home_evidence(self):
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(ValueError, "before APK installation"):
                self.observe(Path(directory), [UI] * 15)

    def test_system_anr_stops_preflight_and_preserves_original_overlay(self):
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            with self.assertRaisesRegex(launch.LauncherBlocked, "Pixel Launcher ANR"):
                self.observe(folder, [self.HOME, self.BLOCKED])
            self.assertEqual((folder / "launcher-blocked.xml").read_text(), self.BLOCKED)

    def test_only_api35_waits_for_launcher_and_failure_prevents_install(self):
        for api in ("35", "37"):
            with self.subTest(api=api), tempfile.TemporaryDirectory() as directory:
                artifact, diagnostics = Path(directory) / "build", Path(directory) / "diagnostics"
                fixture(artifact)
                args = SimpleNamespace(artifact=artifact, diagnostics=diagnostics, expected_api=api)
                with patch.object(launch.argparse.ArgumentParser, "parse_args", return_value=args), \
                        patch.object(launch, "check_device", return_value=api), \
                        patch.object(launch, "adb_text", side_effect=["", "failed"]) as adb_text, \
                        patch.object(launch, "preserve_failure_diagnostics"), patch("builtins.print"), \
                        patch.object(launch, "wait_for_launcher", side_effect=launch.LauncherBlocked("launcher")) as wait, \
                        self.assertRaises(SystemExit):
                    launch.main()
                actions = [call.args[0] for call in adb_text.call_args_list]
                if api == "35":
                    wait.assert_called_once_with(diagnostics, allow_restart=True)
                    self.assertEqual(actions, ["shell"])
                else:
                    wait.assert_not_called()
                    self.assertEqual(actions, ["shell", "install"])
                self.assertFalse(json.loads((diagnostics / "failure.json").read_text())["cold_start_verified"])

    def test_recover_an_identified_preinstall_launcher_once_and_recheck_stability(self):
        home = "com.google.android.apps.nexuslauncher/.NexusLauncherActivity"
        for component, samples, expected in (
            (home, [self.HOME] * 4, 1),
            (home, [self.BLOCKED], 1),
            ("com.other/.Home", [self.HOME], 0),
        ):
            clock = [0]
            def sleep(seconds):
                clock[0] += seconds
            with self.subTest(component=component), tempfile.TemporaryDirectory() as directory, \
                    patch.object(launch.time, "monotonic", side_effect=lambda: clock[0]), \
                    patch.object(launch.time, "sleep", side_effect=sleep), \
                    patch.object(launch, "read_fresh_ui_tree", side_effect=[self.HOME, self.BLOCKED] + samples), \
                    patch.object(launch, "adb_text", return_value=component), \
                    patch.object(launch, "adb") as adb:
                if len(samples) == 4:
                    launch.wait_for_launcher(Path(directory), allow_restart=True)
                    self.assertEqual(clock[0], 15)
                    self.assertEqual(list(Path(directory).iterdir()), [])
                else:
                    with self.assertRaises(launch.LauncherBlocked):
                        launch.wait_for_launcher(Path(directory), allow_restart=True)
                self.assertEqual(adb.call_count, expected)
                if expected:
                    self.assertEqual(adb.call_args.args[:7], ("shell", "am", "start", "-S", "-W", "-n", home))

    def test_anr_never_counts_as_home_or_as_an_application_owned_launcher_error(self):
        with self.assertRaises(launch.LauncherBlocked):
            launch.check_home_tree(self.BLOCKED.replace("isn't", "isn’t"))
        for source in (self.BLOCKED.replace("Pixel Launcher", "ViralQuiz"),
                       self.BLOCKED.replace('package="android"', 'package="com.playviralquiz.mobile"'),
                       self.BLOCKED.replace('text="Wait"', 'visible-to-user="false" text="Wait"'),
                       self.BLOCKED.replace('bounds="[70,1296][1010,1422]"', ''),
                       self.BLOCKED.replace('<node package="android" resource-id="android:id/aerr_wait"',
                                            '</node><node package="android"><node package="android" resource-id="android:id/aerr_wait"'),
                       self.BLOCKED.replace("android:id/aerr_wait", "android:id/other")):
            with self.assertRaisesRegex(ValueError, "visible app WebView"):
                launch.check_home_tree(source)

    def test_launcher_dialog_during_app_start_is_identified_even_if_capture_fails(self):
        clock = [1]
        def sleep(seconds):
            clock[0] += seconds
        with tempfile.TemporaryDirectory() as directory, \
                patch.object(launch.time, "monotonic", side_effect=lambda: clock[0]), \
                patch.object(launch.time, "sleep", side_effect=sleep), \
                patch.object(launch, "process_id", side_effect=[None] + [7] * 11), \
                patch.object(launch, "adb_text", side_effect=["Status: ok"] + [FOREGROUND] * 11), \
                patch.object(launch, "read_fresh_ui_tree", return_value=self.BLOCKED), \
                patch.object(launch, "adb", side_effect=[None, OSError("no pixels")]), \
                self.assertRaisesRegex(launch.LauncherBlocked, "Pixel Launcher ANR"):
            launch.launch_phase("first-cold-start", Path(directory))


if __name__ == "__main__":
    unittest.main()
