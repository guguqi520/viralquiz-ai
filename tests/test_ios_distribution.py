"""Unsigned device preparation boundaries; actual Xcode/archive checks run on macOS CI."""
from pathlib import Path
import json
import plistlib
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "mobile"))
from tests import ios_name_fixtures
import prepare_ios_distribution as distribution
import inspect_ios_archive as inspector
from tests.test_mobile_storekit_plugin import TEMPLATE, APP_TEMPLATE


class IOSDistributionTests(unittest.TestCase):
    def make_project(self, directory):
        ios = Path(directory) / "ios"
        app = ios / "App/App"
        (app / "public").mkdir(parents=True)
        ios_name_fixtures.project(ios)
        (app / "CapacitorView.swift").write_text(TEMPLATE)
        (app / "App.swift").write_text(APP_TEMPLATE)
        (app / "Info.plist").write_bytes(plistlib.dumps({"CFBundleIdentifier": "$(PRODUCT_BUNDLE_IDENTIFIER)"}))
        (app / "capacitor.config.json").write_text(json.dumps({"appId":distribution.BUNDLE_ID,"server":{"cleartext":False}}))
        metadata = {"status":distribution.STATUS,"source_commit":"a"*40,"version":"1.0.0","build_number":"12",
                    "expected_bundle_identifier":distribution.BUNDLE_ID,"app_icon_sha256":distribution.reviewed_icon()["sha256"],
                    "purchases_enabled":False,"store_submission_ready":False}
        (app / "public/native-build.json").write_text(json.dumps(metadata))
        return ios, app

    def test_real_public_bundle_retains_private_gates_and_distinguishes_device_preparation(self):
        with tempfile.TemporaryDirectory() as tmp:
            destination = Path(tmp) / "www"
            result = distribution.prepare(destination, "1.0.0", "12")
            self.assertEqual(result["status"], distribution.STATUS)
            self.assertEqual(result["device_family"], [1,2])
            self.assertFalse(result["purchases_enabled"])
            self.assertFalse(result["signing_configured"])
            self.assertFalse(result["store_submission_ready"])
            self.assertEqual(result["native_updates"], "apple_public_catalogue_store_only")
            self.assertFalse(result["app_store_update_acceptance"])
            self.assertNotIn("VQ_SIMULATOR_SMOKE", (destination / "native-runtime.js").read_text())
            # Distribution shares the reviewed conditional native age hooks.
            # Public curriculum and unrelated recovery code remain byte-identical.
            adapters = distribution.prepare_ios.prepare_app.adapt_age_signals
            for name, adapter in (("training.js", adapters.training_ui), ("training-api.js", adapters.training_api)):
                self.assertEqual((destination / name).read_text(), adapter((ROOT / name).read_text()), name)
            for name in ("training-copy.js", "training.css", "password-reset.js"):
                self.assertEqual((destination / name).read_bytes(), (ROOT / name).read_bytes(), name)
            for name in distribution.prepare_ios.prepare_app.EXCLUDE:
                self.assertFalse((destination / name).exists())

    def test_device_configuration_has_brand_icon_but_no_simulator_observer(self):
        with tempfile.TemporaryDirectory() as tmp:
            ios, app = self.make_project(tmp)
            result = distribution.configure(ios,"1.0.0","12")
            source = (app / "CapacitorView.swift").read_text()
            self.assertIn("VQStoreKitBridgeViewController()",source)
            self.assertEqual(source.count("bridge?.registerPluginInstance(ViralQuizUpdatesPlugin())"), 1)
            self.assertEqual(source.count("enum VQAppleUpdateLookup"), 1)
            for marker in distribution.SMOKE_MARKERS:
                self.assertNotIn(marker,source)
            self.assertNotIn(".purchase(",source)
            self.assertFalse(result["simulator_observer_installed"])
            self.assertFalse(result["store_submission_ready"])
            self.assertEqual(result["native_safe_area_policy"], "container_vertical_keyboard_ignored")
            wrapper = (app / "App.swift").read_text()
            self.assertIn(".ignoresSafeArea(.container, edges: .horizontal)", wrapper)
            self.assertIn(".ignoresSafeArea(.keyboard)", wrapper)
            image = app / "Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png"
            self.assertEqual(distribution.opaque_icon(image),distribution.reviewed_icon())
            config=json.loads((app / "capacitor.config.json").read_text())
            self.assertEqual(config["loggingBehavior"],"none")
            self.assertFalse(config["ios"]["webContentsDebuggingEnabled"])
            info=plistlib.loads((app / "Info.plist").read_bytes())
            self.assertFalse(info["UIFileSharingEnabled"])
            self.assertEqual(distribution.ios_app_names.verify(app, info), ios_name_fixtures.names())
            self.assertNotIn("ITSAppUsesNonExemptEncryption",info)
            distribution.configure(ios,"1.0.0","12")
            self.assertEqual((app / "CapacitorView.swift").read_text(),source)
            self.assertEqual((app / "App.swift").read_text(),wrapper)

    def test_localized_resource_group_is_idempotent_and_preserves_target(self):
        with tempfile.TemporaryDirectory() as tmp:
            ios, app = self.make_project(tmp)
            path = ios / "App/App.xcodeproj/project.pbxproj"
            distribution.configure(ios, "1.0.0", "12")
            before = path.read_bytes()
            distribution.configure(ios, "1.0.0", "12")
            self.assertEqual(before, path.read_bytes())
            text = before.decode()
            self.assertEqual(text.count("name = InfoPlist.strings;"), 1)
            self.assertEqual(text.count("/* InfoPlist.strings in Resources */,"), 1)
            self.assertEqual(len(ios_name_fixtures.names()), 10)
            for tag, name in ios_name_fixtures.names().items():
                self.assertEqual(text.count(f'path = "{tag}.lproj/InfoPlist.strings";'), 1)
                raw = (app / f"{tag}.lproj/InfoPlist.strings").read_text()
                for key in ("CFBundleName", "CFBundleDisplayName"):
                    self.assertIn(f'"{key}" = "{name}";', raw)
            self.assertEqual(plistlib.loads((app / "Info.plist").read_bytes())["CFBundleIdentifier"],
                             "$(PRODUCT_BUNDLE_IDENTIFIER)")

    def test_damaged_localizations_cannot_pass_archive_checks(self):
        with tempfile.TemporaryDirectory() as tmp:
            app = Path(tmp)
            (app / "Info.plist").write_bytes(plistlib.dumps({}))
            info = ios_name_fixtures.compiled(app)
            verify = distribution.ios_app_names.verify
            self.assertEqual(verify(app, info), ios_name_fixtures.names())
            with self.assertRaisesRegex(ValueError, "default app name"):
                verify(app, dict(info, CFBundleDisplayName="Old name"))
            path = app / "zh-Hant.lproj/InfoPlist.strings"
            path.write_bytes((app / "zh-Hans.lproj/InfoPlist.strings").read_bytes())
            with self.assertRaisesRegex(ValueError, "Unexpected localized app name"):
                verify(app, info)
            path.unlink()
            with self.assertRaisesRegex(ValueError, "Missing localized app name"):
                verify(app, info)

    def test_generated_project_and_localization_paths_checked_before_any_write(self):
        for case in ("region", "symlink", "unrelated_file"):
            with self.subTest(case=case), tempfile.TemporaryDirectory() as tmp:
                ios, app = self.make_project(tmp)
                project = ios / "App/App.xcodeproj/project.pbxproj"
                folder = app / "en.lproj"
                if case == "region":
                    project.write_text(project.read_text().replace("Base,", "Unknown,"))
                elif case == "symlink":
                    folder.symlink_to(tmp, target_is_directory=True)
                else:
                    folder.mkdir()
                    (folder / "InfoPlist.strings").write_text("Do not replace")
                before = {p: p.read_bytes() for p in ios.rglob("*") if p.is_file()}
                with self.assertRaisesRegex(ValueError, "localiz"):
                    distribution.configure(ios, "1.0.0", "12")
                self.assertEqual(before, {p: p.read_bytes() for p in ios.rglob("*") if p.is_file()})
                self.assertFalse((Path(tmp) / "InfoPlist.strings").exists())

    def test_preview_or_remote_project_is_rejected_before_bridge_mutation(self):
        for kind in ("preview","remote","navigation","transport","version","symlink","public_symlink"):
            with self.subTest(kind=kind),tempfile.TemporaryDirectory() as tmp:
                ios,app=self.make_project(tmp)
                if kind=="preview":
                    (app / "Extra.swift").write_text('let marker="VQ_SIMULATOR_SMOKE"')
                elif kind in ("remote","navigation"):
                    p=app / "capacitor.config.json"
                    data=json.loads(p.read_text())
                    data["server"].update({"url":"https://example.invalid"} if kind=="remote" else {"allowNavigation":["*"]})
                    p.write_text(json.dumps(data))
                elif kind=="transport":
                    (app / "Info.plist").write_bytes(plistlib.dumps({"NSAppTransportSecurity":{"NSAllowsArbitraryLoads":True}}))
                elif kind=="version":
                    p=app / "public/native-build.json"
                    data=json.loads(p.read_text());data["build_number"]="13";p.write_text(json.dumps(data))
                elif kind=="symlink":
                    outside=Path(tmp)/"outside";outside.mkdir()
                    (app / "Assets.xcassets").symlink_to(outside,target_is_directory=True)
                else:
                    outside=Path(tmp)/"outside"
                    (app/"public").rename(outside)
                    (app/"public").symlink_to(outside,target_is_directory=True)
                with self.assertRaises(ValueError):
                    distribution.configure(ios,"1.0.0","12")
                self.assertEqual((app / "CapacitorView.swift").read_text(),TEMPLATE)

    def test_untrusted_release_numbers_cannot_enter_build_commands(self):
        for version,build in [("1.0.0","$(printenv)"),("1.0.0\n","1"),("1.0.0","0"),("1.0.0","10000"),("1.0","1"),("-configuration","1")]:
            with self.subTest(version=version,build=build),self.assertRaises(ValueError):
                distribution.release_numbers(version,build)
        self.assertEqual(distribution.release_numbers("1.0.0","12"),("1.0.0","12"))

    def test_icon_is_exact_opaque_canonical_export_and_tampering_is_rejected(self):
        self.assertEqual(distribution.reviewed_icon()["width"],1024)
        with tempfile.TemporaryDirectory() as tmp:
            altered=Path(tmp)/"icon.png"
            raw=bytearray(distribution.ICON.read_bytes());raw[50]^=1;altered.write_bytes(raw)
            with self.assertRaises(ValueError):distribution.opaque_icon(altered)
            provenance=json.loads(distribution.PROVENANCE.read_text())
            checked=Path(tmp)/"provenance.json"
            for key,value in (("source","app-icon.svg"),("source_sha256","0"*64),("output_sha256","0"*64)):
                with self.subTest(changed=key):
                    checked.write_text(json.dumps({**provenance,key:value}))
                    with patch.object(distribution.brand_assets,"PROVENANCE",checked):
                        with self.assertRaisesRegex(ValueError,"Canonical brand source"):
                            distribution.reviewed_icon()
            source=Path(tmp)/distribution.ICON_SOURCE
            source.parent.mkdir(parents=True)
            source.write_bytes((ROOT/distribution.ICON_SOURCE).read_bytes()+b"changed")
            with patch.object(distribution.brand_assets,"REPO",Path(tmp)):
                with self.assertRaisesRegex(ValueError,"Canonical brand source"):
                    distribution.reviewed_icon()

    def test_sdk_manifest_inventory_does_not_claim_first_party_completion(self):
        with tempfile.TemporaryDirectory() as tmp:
            app=Path(tmp)/"App.app"
            sdk=app/"Capacitor_Capacitor.bundle"
            sdk.mkdir(parents=True)
            values={"NSPrivacyTracking":False,"NSPrivacyCollectedDataTypes":[],"NSPrivacyAccessedAPITypes":[]}
            p=sdk/"PrivacyInfo.xcprivacy";p.write_bytes(plistlib.dumps(values))
            result=inspector.manifest_inventory(app)
            self.assertEqual(len(result["manifests"]),1)
            self.assertFalse(result["app_manifest_present"])
            self.assertFalse(result["final_first_party_privacy_review_complete"])
            p.write_bytes(plistlib.dumps({"NSPrivacyCollectedDataTypes":"none"}))
            with self.assertRaises(ValueError):inspector.manifest_inventory(app)

    def test_archive_path_and_simulator_platform_cannot_be_reported_as_device_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            archive=Path(tmp)/"App.xcarchive";archive.mkdir()
            p=archive/"Info.plist"
            p.write_bytes(plistlib.dumps({"ApplicationProperties":{"ApplicationPath":"../../outside.app"}}))
            with self.assertRaisesRegex(ValueError,"application path"):
                inspector.inspect_structure(archive,{"version":"1.0.0","build_number":"12"})
            p.write_bytes(plistlib.dumps({"ApplicationProperties":{"ApplicationPath":"Applications/App.app"}}))
            app=archive/"Products/Applications/App.app";app.mkdir(parents=True)
            (app/"Info.plist").write_bytes(plistlib.dumps({"CFBundleIdentifier":distribution.BUNDLE_ID,
                "CFBundleShortVersionString":"1.0.0","CFBundleVersion":"12",
                "CFBundleSupportedPlatforms":["iPhoneSimulator"],"DTPlatformName":"iphonesimulator","UIDeviceFamily":[1,2]}))
            with self.assertRaisesRegex(ValueError,"device platform"):
                inspector.inspect_structure(archive,{"version":"1.0.0","build_number":"12"})

    def test_actual_archive_transport_security_is_checked_again(self):
        with tempfile.TemporaryDirectory() as tmp:
            archive=Path(tmp)/"App.xcarchive";archive.mkdir()
            (archive/"Info.plist").write_bytes(plistlib.dumps({"ApplicationProperties":{"ApplicationPath":"Applications/App.app"}}))
            app=archive/"Products/Applications/App.app";app.mkdir(parents=True)
            (app/"Info.plist").write_bytes(plistlib.dumps({"CFBundleIdentifier":distribution.BUNDLE_ID,
                "CFBundleShortVersionString":"1.0.0","CFBundleVersion":"12","MinimumOSVersion":"16.0",
                "CFBundleSupportedPlatforms":["iPhoneOS"],"DTPlatformName":"iphoneos","UIDeviceFamily":[1,2],
                "NSAppTransportSecurity":{"NSAllowsArbitraryLoads":True}}))
            with self.assertRaisesRegex(ValueError,"transport-security"):
                inspector.inspect_structure(archive,{"version":"1.0.0","build_number":"12"})


if __name__=="__main__":unittest.main()
