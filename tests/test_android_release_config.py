"""Exercise generation against a representative Capacitor9 Android template.

CI also inspects the compiled release manifest and unsigned AAB. These tests
cover patch idempotence, preservation of the Billing registration and rejection
of an unexpected project before any release configuration can be changed.
"""
from pathlib import Path
import importlib.util
import json
import tempfile
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("vq_android_release", ROOT / "mobile/install_android_release.py")
release = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(release)


def make_project(root: Path):
    app = root / "app"
    java = app / "src/main/java/com/playviralquiz/mobile"
    java.mkdir(parents=True)
    (java / "MainActivity.java").write_text('''package com.playviralquiz.mobile;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
public class MainActivity extends BridgeActivity {
  @Override protected void onCreate(Bundle savedInstanceState) {
    registerPlugin(ViralQuizBillingPlugin.class);
    super.onCreate(savedInstanceState);
  }
}
''')
    (app / "build.gradle").write_text('''apply plugin: 'com.android.application'
android { defaultConfig { applicationId "com.playviralquiz.mobile" } }
dependencies { implementation "com.android.billingclient:billing:9.2.1" }
''')
    (root / "variables.gradle").write_text('''ext {
minSdkVersion = 26
compileSdkVersion = 37
targetSdkVersion = 37
}
''')
    (app / "src/main/AndroidManifest.xml").write_text('''<manifest xmlns:android="http://schemas.android.com/apk/res/android">
<application android:allowBackup="true"><activity android:name=".MainActivity" android:exported="true" /></application>
<uses-permission android:name="android.permission.INTERNET" />
</manifest>''')
    return app, java


class AndroidReleaseConfigurationTests(unittest.TestCase):
    def test_launcher_and_activity_names_preserve_capacitor_identifiers(self):
        names = json.loads((ROOT / "app-names.json").read_text(encoding="utf-8"))
        config = json.loads((ROOT / "mobile/capacitor.config.json").read_text())
        self.assertEqual(config["appName"], names["en"])
        expected = {
            "values": "en", "values-en": "en",
            "values-zh": "zh-CN", "values-zh-rCN": "zh-CN", "values-zh-rSG": "zh-CN",
            "values-zh-rTW": "zh-TW", "values-zh-rHK": "zh-TW", "values-zh-rMO": "zh-TW",
            "values-b+zh+Hant": "zh-TW", "values-es": "es", "values-pt": "pt-BR",
            "values-pt-rBR": "pt-BR", "values-fr": "fr", "values-de": "de",
            "values-ja": "ja", "values-in": "id", "values-ko": "ko",
        }
        self.assertEqual(set(names), set(expected.values()))
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            app, _ = make_project(root)
            main = app / "src/main"
            res = main / "res"
            (res / "values").mkdir(parents=True)
            (res / "values/strings.xml").write_text("""<resources>
                <string name="app_name">Old</string>
                <string name="title_activity_main">Old title</string>
                <string name="package_name">com.playviralquiz.mobile</string>
                <string name="custom_url_scheme" translatable="false">com.playviralquiz.mobile</string>
            </resources>""")
            (res / "values-fr").mkdir()
            (res / "values-fr/strings.xml").write_text(
                '<resources><string name="other">A &amp; B</string></resources>')
            result = release.apply(root)
            self.assertEqual(result["application_id"], config["appId"])
            self.assertEqual(result["launcher_names"], names)
            self.assertEqual(result["launcher_fallback"], "en")
            self.assertIn("enableSplit = false", (app / "viralquiz-release.gradle").read_text())
            self.assertEqual(json.loads((app / "src/androidTest/assets/app-names.json").read_text()), names)
            application = ET.parse(main / "AndroidManifest.xml").getroot().find("application")
            self.assertEqual(application.get(release.ANDROID + "label"), "@string/app_name")
            self.assertEqual(application.find("activity").get(release.ANDROID + "label"),
                             "@string/title_activity_main")
            self.assertEqual({f.parent.name for f in res.glob("values*/strings.xml")}, set(expected))
            for folder, locale in expected.items():
                with self.subTest(folder=folder):
                    strings = ET.parse(res / folder / "strings.xml").getroot()
                    for key in ("app_name", "title_activity_main"):
                        self.assertEqual([s.text for s in strings.findall(f"string[@name='{key}']")],
                                         [names[locale]])
            base = ET.parse(res / "values/strings.xml")
            for key in ("custom_url_scheme", "package_name"):
                self.assertEqual(base.findtext(f"string[@name='{key}']"), "com.playviralquiz.mobile")
            self.assertEqual(base.find("string[@name='custom_url_scheme']").get("translatable"), "false")
            self.assertEqual(ET.parse(res / "values-fr/strings.xml").findtext("string[@name='other']"), "A & B")

    def test_launcher_names_are_validated_before_resource_writes(self):
        names = json.loads((ROOT / "app-names.json").read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory() as tmp:
            res = Path(tmp)
            incomplete = names.copy()
            del incomplete["en"]
            for invalid in (incomplete, dict(names, ko=""), dict(names, de="@string/other"),
                            dict(names, fr="name\nline"), dict(names, id=None), dict(names, unknown="quiz")):
                with self.assertRaisesRegex(ValueError, "launcher name"):
                    release.launcher_resources(res, invalid)
            self.assertFalse(list(res.iterdir()))
            generated = release.launcher_resources(res, dict(names, fr="L'art & Quiz"))
            strings = ET.fromstring(generated[res / "values-fr/strings.xml"])
            self.assertEqual(strings.findtext("string[@name='app_name']"), r"L\'art & Quiz")

    def test_preserves_billing_and_brand_bytes_and_is_idempotent(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            app, java = make_project(root)
            result = release.apply(root)
            once = {str(p.relative_to(root)): p.read_bytes() for p in root.rglob("*") if p.is_file()}
            release.apply(root)
            twice = {str(p.relative_to(root)): p.read_bytes() for p in root.rglob("*") if p.is_file()}
            self.assertEqual(once, twice)
            self.assertEqual(result["release_signing_default"], "unsigned")
            self.assertFalse(result["store_submission_ready"])
            self.assertFalse(result["upload_key_created"])
            self.assertEqual(result["phase"], "generated_android_project")
            self.assertNotIn("production_purchases_enabled", result)
            self.assertFalse(result["production_purchases_default"])
            self.assertEqual(result["production_gradle_property"], "viralquizProductionPurchases")
            self.assertFalse(result["license_test_purchases_default"])
            activity = (java / "MainActivity.java").read_text()
            self.assertEqual(activity.count("registerPlugin(ViralQuizBillingPlugin.class);"), 1)
            self.assertLess(activity.index("registerPlugin("), activity.index("super.onCreate("))
            self.assertGreater(activity.index(release.BACK_INSTALL), activity.index("super.onCreate("))
            self.assertEqual((app / "src/main/res/drawable-nodpi/vq_logo.png").read_bytes(), (ROOT / "app-icon-512.png").read_bytes())
            application = ET.parse(app / "src/main/AndroidManifest.xml").getroot().find("application")
            self.assertEqual(application.get(release.ANDROID + "usesCleartextTraffic"), "false")
            self.assertEqual(application.get(release.ANDROID + "allowBackup"), "false")
            self.assertEqual(application.get(release.ANDROID + "dataExtractionRules"), "@xml/vq_data_extraction_rules")
            self.assertNotIn(release.ANDROID + "debuggable", application.attrib)
            for xml in (app / "src/main/res").rglob("*.xml"):
                ET.parse(xml)

    def test_purchase_capabilities_require_explicit_exclusive_build_properties(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            app, _ = make_project(root)
            release.apply(root)
            gradle = (app / "viralquiz-release.gradle").read_text()
            self.assertIn("gradleProperty('viralquizLicenseTestPurchases').orElse('false')", gradle)
            self.assertIn("if (!(vqLicenseTestPurchases in ['true', 'false']))", gradle)
            self.assertIn("buildConfig true", gradle)
            self.assertIn("buildConfigField 'boolean', 'VQ_LICENSE_TEST_PURCHASES', vqLicenseTestPurchases", gradle)
            self.assertIn("? '-license-test' : ''", gradle)
            self.assertIn("gradleProperty('viralquizProductionPurchases').orElse('false')", gradle)
            self.assertIn("if (!(vqProductionPurchases in ['true', 'false']))", gradle)
            self.assertIn("buildConfigField 'boolean', 'VQ_PRODUCTION_PURCHASES', vqProductionPurchases", gradle)
            self.assertIn("if (vqLicenseTestPurchases == 'true' && vqProductionPurchases == 'true')", gradle)
            self.assertIn("throw new GradleException('Choose either license-test or production build capability, never both')", gradle)

    def test_foreign_application_rejected_without_writes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            app, java = make_project(root)
            main = java / "MainActivity.java"
            main.write_text(main.read_text().replace("com.playviralquiz.mobile", "com.other.app"))
            before = {str(p): p.read_bytes() for p in root.rglob("*") if p.is_file()}
            with self.assertRaisesRegex(ValueError, "Unexpected Android application"):
                release.apply(root)
            self.assertEqual(before, {str(p): p.read_bytes() for p in root.rglob("*") if p.is_file()})

    def test_unreviewed_sdk_pairing_rejected_without_writes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            make_project(root)
            variables = root / "variables.gradle"
            variables.write_text(variables.read_text().replace("targetSdkVersion = 37", "targetSdkVersion = 35"))
            before = {str(p): p.read_bytes() for p in root.rglob("*") if p.is_file()}
            with self.assertRaisesRegex(ValueError, "reviewed Capacitor 9"):
                release.apply(root)
            self.assertEqual(before, {str(p): p.read_bytes() for p in root.rglob("*") if p.is_file()})

    def test_native_origin_and_locked_dependencies_have_no_remote_server(self):
        config = json.loads((ROOT / "mobile/capacitor.config.json").read_text())
        self.assertEqual(config["appId"], "com.playviralquiz.mobile")
        self.assertNotIn("url", config["server"])
        self.assertNotIn("allowNavigation", config["server"])
        self.assertEqual(config["server"]["androidScheme"], "https")
        self.assertFalse(config["server"]["cleartext"])
        self.assertFalse(config["android"]["allowMixedContent"])
        self.assertFalse(config["android"]["webContentsDebuggingEnabled"])
        package = json.loads((ROOT / "mobile/package.json").read_text())
        lock = json.loads((ROOT / "mobile/package-lock.json").read_text())
        self.assertEqual(lock["packages"][""]["version"], package["version"])
        for name, version in {**package["dependencies"], **package["devDependencies"]}.items():
            entry = lock["packages"]["node_modules/" + name]
            self.assertEqual(entry["version"], version)
            self.assertTrue(entry["integrity"].startswith("sha512-"))


if __name__ == "__main__":
    unittest.main()
