"""Android Play Billing integration tests: real Gradle/Capacitor bridge, no charges."""
from pathlib import Path
import importlib.util
import shutil
import subprocess
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
INSTALL=ROOT/"mobile"/"install_play_billing.py"
PLUGIN=ROOT/"mobile"/"native/android/ViralQuizBillingPlugin.java"
SESSION_PLUGIN=ROOT/"mobile"/"native/android/ViralQuizSessionPlugin.java"
SESSION_STORE=ROOT/"mobile"/"native/android/ViralQuizSessionStore.java"
LOCALE_PLUGIN=ROOT/"mobile"/"native/android/ViralQuizLocalePlugin.java"
UPDATE_PLUGIN=ROOT/"mobile"/"native/android/ViralQuizUpdatesPlugin.java"
UPDATE_ENGINE=ROOT/"mobile"/"native/android/ViralQuizUpdatesEngine.java"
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
    self.assertTrue(status["encrypted_session_storage_installed"])
    self.assertTrue(status["system_locale_snapshot_installed"])
    self.assertTrue(status["flexible_updates_installed"])
    self.assertEqual(status["google_play_app_update_version"],"2.1.0")
   self.assertEqual(gradle.read_text().count("com.android.billingclient:billing:9.2.1"),1)
   self.assertEqual(gradle.read_text().count("com.google.android.play:app-update:2.1.0"),1)
   self.assertEqual(main.read_text().count("registerPlugin(ViralQuizBillingPlugin.class);"),1)
   self.assertEqual(main.read_text().count("registerPlugin(ViralQuizSessionPlugin.class);"),1)
   self.assertEqual(main.read_text().count("registerPlugin(ViralQuizLocalePlugin.class);"),1)
   self.assertEqual(main.read_text().count("registerPlugin(ViralQuizUpdatesPlugin.class);"),1)
   self.assertLess(main.read_text().index("registerPlugin(ViralQuizUpdatesPlugin.class);"),
                   main.read_text().index("super.onCreate(savedInstanceState);"))
   self.assertLess(main.read_text().index("registerPlugin(ViralQuizLocalePlugin.class);"),
                   main.read_text().index("super.onCreate(savedInstanceState);"))
   self.assertLess(main.read_text().index("registerPlugin(ViralQuizSessionPlugin.class);"),
                   main.read_text().index("super.onCreate(savedInstanceState);"))
   self.assertEqual((java/"ViralQuizBillingPlugin.java").read_bytes(),PLUGIN.read_bytes())
   self.assertEqual((java/"ViralQuizSessionPlugin.java").read_bytes(),SESSION_PLUGIN.read_bytes())
   self.assertEqual((java/"ViralQuizSessionStore.java").read_bytes(),SESSION_STORE.read_bytes())
   self.assertEqual((java/"ViralQuizLocalePlugin.java").read_bytes(),LOCALE_PLUGIN.read_bytes())
   self.assertEqual((java/"ViralQuizUpdatesPlugin.java").read_bytes(),UPDATE_PLUGIN.read_bytes())
   self.assertEqual((java/"ViralQuizUpdatesEngine.java").read_bytes(),UPDATE_ENGINE.read_bytes())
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
   self.assertEqual(source.count("registerPlugin(ViralQuizSessionPlugin.class);"),1)
   self.assertEqual(source.count("registerPlugin(ViralQuizLocalePlugin.class);"),1)
   self.assertEqual(source.count("registerPlugin(ViralQuizUpdatesPlugin.class);"),1)
   self.assertLess(source.index("registerPlugin(ViralQuizUpdatesPlugin.class);"),source.index("super.onCreate(savedInstanceState);"))
   self.assertLess(source.index("registerPlugin(ViralQuizLocalePlugin.class);"),source.index("super.onCreate(savedInstanceState);"))
   self.assertLess(source.index("registerPlugin(ViralQuizBillingPlugin.class);"),
                   source.index("super.onCreate(savedInstanceState);"))
   installer.apply(Path(tmp))
   self.assertEqual(main.read_text(),source)

 def test_existing_billing_install_adds_session_plugin_without_duplicate_registration(self):
  with tempfile.TemporaryDirectory() as tmp:
   java=Path(tmp)/"app/src/main/java/com/playviralquiz/mobile"
   java.mkdir(parents=True)
   main=java/"MainActivity.java"
   main.write_text("package com.playviralquiz.mobile;\nimport com.getcapacitor.BridgeActivity;\n"
     "import android.os.Bundle;\npublic class MainActivity extends BridgeActivity {\n"
     " @Override public void onCreate(Bundle savedInstanceState) {\n"
     "  registerPlugin(ViralQuizBillingPlugin.class);\n"
     "  super.onCreate(savedInstanceState);\n }\n}\n")
   (Path(tmp)/"app/build.gradle").write_text("dependencies {\n}\n")
   for _ in range(2): installer.apply(Path(tmp))
   source=main.read_text()
   self.assertEqual(source.count("registerPlugin(ViralQuizBillingPlugin.class);"),1)
   self.assertEqual(source.count("registerPlugin(ViralQuizSessionPlugin.class);"),1)
   self.assertEqual(source.count("registerPlugin(ViralQuizLocalePlugin.class);"),1)
   self.assertEqual(source.count("registerPlugin(ViralQuizUpdatesPlugin.class);"),1)
   self.assertLess(source.index("registerPlugin(ViralQuizUpdatesPlugin.class);"),source.index("super.onCreate(savedInstanceState);"))
   self.assertLess(source.index("registerPlugin(ViralQuizLocalePlugin.class);"),source.index("super.onCreate(savedInstanceState);"))
   self.assertLess(source.index("registerPlugin(ViralQuizSessionPlugin.class);"),source.index("super.onCreate(savedInstanceState);"))
   self.assertEqual((java/"ViralQuizSessionStore.java").read_bytes(),SESSION_STORE.read_bytes())

 def test_purchase_capabilities_are_compiled_and_server_verification_is_retained(self):
  source=PLUGIN.read_text()
  for must in ("@CapacitorPlugin(name = \"ViralQuizBilling\")",
               "BillingClient.newBuilder", "queryProductDetailsAsync",
               "enableAutoServiceReconnection", "PURCHASES_ENABLED = BuildConfig.VQ_PRODUCTION_PURCHASES",
               "LICENSE_TEST_PURCHASES_ENABLED = BuildConfig.VQ_LICENSE_TEST_PURCHASES",
               'PURCHASES_ENABLED, LICENSE_TEST_PURCHASES_ENABLED',
               'return PURCHASE_MODES.allows(mode);',
               'value.put("supportedPurchaseModes", supportedPurchaseModes())',
               'out.put("supportedPurchaseModes", supportedPurchaseModes())',
               'purchaseModeAllowed(call.getString("billingMode"))',
               'call.reject("native_purchase_release_not_approved")',
               'call.reject("billing_context_expired")',
               "entitlementGranted\", false", "queryPurchasesAsync", "setObfuscatedAccountId"):
   self.assertIn(must,source)
  for forbidden in ("acknowledgePurchase(", "consumeAsync(", "sk_live_", "STRIPE_SECRET_KEY"):
   self.assertNotIn(forbidden,source)

 @unittest.skipUnless(shutil.which("java"), "Java runtime required for native build policy tests")
 def test_shipped_purchase_mode_policy_on_jvm(self):
  source=PLUGIN.read_text()
  start=source.index("    static final class PurchaseModePolicy {")
  depth=0
  for index in range(source.index("{",start),len(source)):
   depth += (source[index]=="{") - (source[index]=="}")
   if depth==0:
    policy=source[start:index+1]
    break
  else: self.fail("PurchaseModePolicy class is not balanced")
  harness='''import java.util.Arrays;
class PurchaseModeHarness {
__POLICY__
 static void check(boolean condition,String reason) {
  if(!condition) throw new AssertionError(reason);
 }
 public static void main(String[] args) {
  int cases=0;
  for(boolean production:new boolean[]{false,true}) {
   for(boolean testing:new boolean[]{false,true}) {
    PurchaseModePolicy p=new PurchaseModePolicy(production,testing);
    boolean validProduction=production&&!testing, validTest=testing&&!production;
    String mode=validProduction?"production":validTest?"test":"disabled";
    check(p.mode().equals(mode),"compiled selection "+production+"/"+testing);
    check(p.allows("production")==validProduction,"a test or conflicting binary cannot buy in production");
    check(p.allows("test")==(validProduction||validTest),"production candidate explicitly supports approved test contexts");
    check(Arrays.equals(p.supported(),validProduction?new String[]{"production","test"}:validTest?new String[]{"test"}:new String[]{}),"advertised capabilities equal enforced capabilities");
    for(String invalid:new String[]{null,"","disabled","TEST","Production","true"})
     check(!p.allows(invalid),"no implicit mode fallback");
    String[] exposed=p.supported();
    if(exposed.length>0) exposed[0]="forged";
    check(p.mode().equals(mode)&&!p.allows("forged"),"caller cannot mutate compiled policy");
    cases++;
   }
  }
  System.out.println("nativePurchaseModeCases="+cases);
 }
}
'''.replace("__POLICY__",policy)
  with tempfile.TemporaryDirectory() as tmp:
   path=Path(tmp)/"PurchaseModeHarness.java"
   path.write_text(harness)
   result=subprocess.run([shutil.which("java"),str(path)],capture_output=True,text=True,timeout=25)
  self.assertEqual(result.returncode,0,result.stdout+result.stderr)
  self.assertEqual(result.stdout.strip(),"nativePurchaseModeCases=4")
 def test_unknown_generated_activity_fails_closed(self):
  with tempfile.TemporaryDirectory() as tmp:
   java=Path(tmp)/"app/src/main/java/com/foreign"
   java.mkdir(parents=True)
   (java/"MainActivity.java").write_text("package com.foreign;\npublic class MainActivity extends BridgeActivity {}")
   (Path(tmp)/"app/build.gradle").write_text("dependencies {}")
   with self.assertRaisesRegex(ValueError,"Unexpected Android application ID"):
    installer.apply(Path(tmp))

 @unittest.skipUnless(shutil.which("java"), "Java 21 runtime required for native purchase gate tests")
 def test_native_purchase_watchdog_and_attempt_isolation_on_jvm(self):
  # Run the actual pure-Java state machine extracted from the shipped plugin.
  # A fake clock and scheduler reproduce missing/late callbacks without sleeps,
  # Android, Google credentials, or any purchase call.
  source=PLUGIN.read_text()
  start=source.index("    static final class PurchaseGate {")
  depth=0
  for index in range(source.index("{",start),len(source)):
   depth += (source[index]=="{") - (source[index]=="}")
   if depth==0:
    gate=source[start:index+1]
    break
  else:
   self.fail("PurchaseGate class is not balanced")
  harness='''import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;
class PurchaseGateHarness {
__GATE__
 static final class Clock implements PurchaseGate.Clock {
  long time;
  public long now() { return time; }
 }
 static final class Scheduler implements PurchaseGate.Scheduler {
  final Clock clock;
  final Map<Runnable,Long> queue = new LinkedHashMap<>();
  Scheduler(Clock clock) { this.clock=clock; }
  public void after(Runnable action,long delay) { queue.put(action,clock.time+delay); }
  public void cancel(Runnable action) { queue.remove(action); }
  void due() {
   for(Runnable action:new ArrayList<>(queue.keySet())) {
    Long deadline=queue.get(action);
    if(deadline!=null && deadline<=clock.time) { queue.remove(action); action.run(); }
   }
  }
 }
 static final class Fixture {
  final Clock clock=new Clock();
  final Scheduler scheduler=new Scheduler(clock);
  final PurchaseGate gate=new PurchaseGate(clock,scheduler);
  int expired;
  PurchaseGate.Attempt begin() { return gate.begin(clock.time+15000,()->expired++); }
 }
 static void check(boolean condition,String reason) {
  if(!condition) throw new AssertionError(reason);
 }
 public static void main(String[] args) {
  int cases=0;
  Fixture f=new Fixture();
  PurchaseGate.Attempt old=f.begin();
  check(old!=null && f.gate.preparing(old),"first preparation starts");
  check(f.begin()==null && f.scheduler.queue.size()==1,"another preparation cannot replace it");
  cases++;

  f.clock.time=14999; f.scheduler.due();
  check(f.expired==0 && f.gate.preparing(old),"no early timeout");
  f.clock.time=15000; f.scheduler.due();
  check(f.expired==1 && f.scheduler.queue.isEmpty(),"missing callback releases at deadline");
  PurchaseGate.Attempt next=f.begin();
  check(next!=null && next!=old,"retry has a distinct identity");
  cases++;

  check(!f.gate.preparing(old) && !f.gate.launch(old),"late success cannot launch");
  check(!f.gate.abortPreparation(old) && !f.gate.launchFailed(old),"late failure cannot release retry");
  check(f.gate.preparing(next),"retry remains current");
  cases++;

  old.watchdog.run();
  check(f.expired==1 && f.gate.preparing(next),"old watchdog cannot release retry or expire twice");
  cases++;

  check(f.gate.launch(next) && f.scheduler.queue.isEmpty(),"launch cancels preparation timeout");
  check(!f.gate.launch(next),"duplicate product callback cannot launch twice");
  check(!f.gate.abortPreparation(next),"late preparation error cannot cancel open UI");
  cases++;

  f.clock.time=90000; f.scheduler.due(); next.watchdog.run(); old.watchdog.run();
  check(f.expired==1 && f.begin()==null,"open Play UI never times out to allow a second checkout");
  check(!f.gate.preparing(next),"launched attempt is no longer preparation");
  cases++;

  f.gate.purchaseUpdated();
  PurchaseGate.Attempt afterUi=f.begin();
  check(afterUi!=null,"legitimate purchase callback releases the active UI");
  cases++;

  f=new Fixture(); old=f.begin();
  f.gate.purchaseUpdated();
  check(f.gate.preparing(old) && f.begin()==null,"unsolicited update cannot release an unlaunched preparation");
  cases++;

  check(f.gate.abortPreparation(old) && f.scheduler.queue.isEmpty(),"catalog failure releases its preparation");
  next=f.begin(); old.watchdog.run();
  check(!f.gate.abortPreparation(old) && f.gate.preparing(next),"previous failure cannot release newer preparation");
  cases++;

  check(!f.gate.launchFailed(next),"launch failure cannot release an attempt never launched");
  check(f.gate.launch(next) && f.gate.launchFailed(next),"immediate Play launch rejection releases its UI reservation");
  PurchaseGate.Attempt afterFailure=f.begin();
  check(afterFailure!=null && !f.gate.launchFailed(next) && f.gate.preparing(afterFailure),"late launch result cannot release retry");
  cases++;

  f=new Fixture(); old=f.begin(); f.clock.time=15000;
  check(!f.gate.launch(old) && f.expired==1,"late result checks clock even before queued watchdog runs");
  old.watchdog.run();
  check(f.expired==1 && f.begin()!=null,"deadline expiration is single-shot and allows retry");
  cases++;

  f=new Fixture(); old=f.begin(); f.clock.time=500; old.watchdog.run();
  check(f.expired==0 && f.gate.preparing(old),"early timer delivery preserves preparation");
  check(f.scheduler.queue.get(old.watchdog)==15000L,"early timer rearms remaining budget");
  f.clock.time=15000; f.scheduler.due();
  check(f.expired==1 && f.begin()!=null,"rearmed deadline releases missing callback");
  cases++;

  f=new Fixture(); old=f.begin(); f.gate.cancel();
  next=f.begin(); old.watchdog.run();
  check(!f.gate.launch(old) && f.gate.preparing(next) && f.expired==0,"destroyed preparation cannot act on new lifecycle");
  check(f.gate.launch(next),"fresh lifecycle can launch"); f.gate.cancel();
  check(f.begin()!=null,"destroy clears launched reservation");
  cases++;

  f=new Fixture(); old=f.begin();
  f.gate.activityPaused(); f.gate.activityResumed();
  check(f.expired==1 && !f.gate.preparing(old),"backgrounding cancels unlaunched preparation");
  old=f.begin();
  check(!f.gate.restoreFinished(old,true) && f.gate.preparing(old),"restore cannot release the new preparation");
  cases++;

  check(f.gate.launch(old),"recovery scenario launches");
  f.gate.activityResumed();
  check(!f.gate.restoreFinished(old,true) && f.begin()==null,"focus alone before Play opens cannot release checkout");
  cases++;

  f.gate.activityPaused();
  check(!f.gate.restoreFinished(old,true) && f.begin()==null,"background ownership query cannot release Play UI");
  f.gate.activityResumed();
  check(!f.gate.restoreFinished(old,false) && f.begin()==null,"returning without focus cannot release Play UI");
  cases++;

  check(f.gate.restoreFinished(old,true),"successful restore after return recovers missed callback");
  next=f.begin();check(next!=null,"new checkout can begin after recovered cancellation");
  check(!f.gate.restoreFinished(old,true) && f.gate.preparing(next),"old restore cannot release a newer preparation");
  cases++;

  check(f.gate.launch(next),"new attempt launches");f.gate.activityPaused();f.gate.activityResumed();
  check(!f.gate.restoreFinished(old,true) && f.begin()==null,"old restore cannot release a newer launched attempt");
  check(f.gate.restoreFinished(next,true) && f.gate.restoreFinished(null,false),"matching restore recovers and idle checks are safe");
  cases++;
  System.out.println("nativePurchaseGateCases="+cases);
 }
}
'''.replace("__GATE__",gate)
  with tempfile.TemporaryDirectory() as tmp:
   path=Path(tmp)/"PurchaseGateHarness.java"
   path.write_text(harness)
   result=subprocess.run([shutil.which("java"),str(path)],capture_output=True,text=True,timeout=25)
  self.assertEqual(result.returncode,0,result.stdout+result.stderr)
  self.assertEqual(result.stdout.strip(),"nativePurchaseGateCases=18")
  # Integration boundaries: the token guard executes before any Play launch;
  # all product callbacks return to the watchdog's main-thread handler.
  self.assertNotIn("purchaseInFlight",source)
  self.assertIn("(result, details) -> purchaseHandler.post(() ->",source)
  self.assertLess(source.index("if (!purchaseGate.launch(attempt)) return;"),source.index("client.launchBillingFlow"))

if __name__=="__main__":unittest.main()
