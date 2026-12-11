"""Android Play Billing integration tests: real Gradle/Capacitor bridge, no charges."""
from pathlib import Path
import importlib.util
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
INSTALL=ROOT/"mobile"/"install_play_billing.py"
PLUGIN=ROOT/"mobile"/"native/android/ViralQuizBillingPlugin.java"
spec=importlib.util.spec_from_file_location("vq_billing_installer",INSTALL)
installer=importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)

class AndroidPlayBillingBridgeTests(unittest.TestCase):
 def test_capacitor_registration_and_9_2_1_dependency_idempotent(self):
  with tempfile.TemporaryDirectory() as tmp:
   app=Path(tmp)/"app"
   java=app/"src/main/java/com/playviralquiz/mobile"
   java.mkdir(parents=True)
   main=java/"MainActivity.java"
   main.write_text("package com.playviralquiz.mobile;\nimport com.getcapacitor.BridgeActivity;\npublic class MainActivity extends BridgeActivity {}\n")
   gradle=app/"build.gradle"
   gradle.write_text("plugins { id 'com.android.application' }\ndependencies {\n    implementation 'project-local'\n}\n")
   for _ in range(2):
    status=installer.apply(Path(tmp))
    self.assertFalse(status["purchases_enabled"])
    self.assertFalse(status["entitlements_granted"])
   self.assertEqual(gradle.read_text().count("com.android.billingclient:billing:9.2.1"),1)
   self.assertEqual(main.read_text().count("registerPlugin(ViralQuizBillingPlugin.class);"),1)
   self.assertEqual((java/"ViralQuizBillingPlugin.java").read_bytes(),PLUGIN.read_bytes())
 def test_capacitor_nine_existing_oncreate_is_supported(self):
  with tempfile.TemporaryDirectory() as tmp:
   java=Path(tmp)/"app/src/main/java/com/playviralquiz/mobile"
   java.mkdir(parents=True)
   main=java/"MainActivity.java"
   main.write_text("package com.playviralquiz.mobile;\nimport com.getcapacitor.BridgeActivity;\n"
     "import android.os.Bundle;\npublic class MainActivity extends BridgeActivity {\n"
     " @Override public void onCreate(Bundle savedInstanceState) {\n"
     "  super.onCreate(savedInstanceState);\n }\n}\n")
   (Path(tmp)/"app/build.gradle").write_text("dependencies {\n}\n")
   installer.apply(Path(tmp))
   source=main.read_text()
   self.assertEqual(source.count("registerPlugin(ViralQuizBillingPlugin.class);"),1)
   self.assertLess(source.index("registerPlugin(ViralQuizBillingPlugin.class);"),
                   source.index("super.onCreate(savedInstanceState);"))
   installer.apply(Path(tmp))
   self.assertEqual(main.read_text(),source)

 def test_provider_purchase_not_enabled_on_device(self):
  source=PLUGIN.read_text()
  for must in ("@CapacitorPlugin(name = \"ViralQuizBilling\")",
               "BillingClient.newBuilder", "queryProductDetailsAsync",
               "enableAutoServiceReconnection", "PURCHASES_ENABLED = false",
               'call.reject("native_purchase_release_not_approved")',
               "entitlementGranted\", false", "queryPurchasesAsync", "setObfuscatedAccountId"):
   self.assertIn(must,source)
  for forbidden in ("acknowledgePurchase(", "consumeAsync(", "sk_live_", "STRIPE_SECRET_KEY"):
   self.assertNotIn(forbidden,source)
 def test_unknown_generated_activity_fails_closed(self):
  with tempfile.TemporaryDirectory() as tmp:
   java=Path(tmp)/"app/src/main/java/com/foreign"
   java.mkdir(parents=True)
   (java/"MainActivity.java").write_text("package com.foreign;\npublic class MainActivity extends BridgeActivity {}")
   (Path(tmp)/"app/build.gradle").write_text("dependencies {}")
   with self.assertRaisesRegex(ValueError,"Unexpected Android application ID"):
    installer.apply(Path(tmp))

if __name__=="__main__":unittest.main()
