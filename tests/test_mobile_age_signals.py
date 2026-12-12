"""Native age-signal flow tests use synthetic callbacks, never a Play account."""
import importlib.util
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
MOBILE = ROOT / "mobile"
PLUGIN = MOBILE / "native/android/ViralQuizAgeSignalsPlugin.java"
FLOW = MOBILE / "native/android/ViralQuizAgeSignalsFlow.java"
spec = importlib.util.spec_from_file_location("age_signals_installer", MOBILE / "install_play_billing.py")
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)


class NativeAgeSignalsTests(unittest.TestCase):
    def test_install_is_idempotent_for_new_and_existing_native_projects(self):
        for registrations in ("", "registerPlugin(ViralQuizBillingPlugin.class);",
                              "registerPlugin(ViralQuizBillingPlugin.class);\n"
                              "registerPlugin(ViralQuizSessionPlugin.class);"):
            with self.subTest(registrations=registrations), tempfile.TemporaryDirectory() as tmp:
                android = Path(tmp)
                target = android / "app/src/main/java/com/playviralquiz/mobile"
                target.mkdir(parents=True)
                main = target / "MainActivity.java"
                main.write_text("package com.playviralquiz.mobile;\n"
                                "import com.getcapacitor.BridgeActivity;\nimport android.os.Bundle;\n"
                                "public class MainActivity extends BridgeActivity {\n"
                                " @Override public void onCreate(Bundle savedInstanceState) {\n"
                                + registrations + "\n super.onCreate(savedInstanceState);\n }\n}\n")
                gradle = android / "app/build.gradle"
                gradle.write_text("dependencies {\n}\n")
                first = installer.apply(android)
                files = {p.name: p.read_bytes() for p in target.iterdir()}
                second = installer.apply(android)
                self.assertEqual(first, second)
                self.assertEqual(files, {p.name: p.read_bytes() for p in target.iterdir()})
                self.assertEqual(first["google_play_age_signals_version"], "0.0.6")
                self.assertFalse(first["live_age_signals_verified"])
                self.assertFalse(first["entitlements_granted"])
                self.assertFalse(first["purchases_enabled"])
                self.assertEqual(gradle.read_text().count(installer.AGE_DEPENDENCY), 1)
                for registration in installer.REGISTRATIONS:
                    self.assertEqual(main.read_text().count(registration), 1)
                    self.assertLess(main.read_text().index(registration),
                                    main.read_text().index("super.onCreate(savedInstanceState);"))
                self.assertEqual((target / PLUGIN.name).read_bytes(), PLUGIN.read_bytes())
                self.assertEqual((target / FLOW.name).read_bytes(), FLOW.read_bytes())

    def test_bridge_exposes_only_minimum_signal_fields_and_fixed_errors(self):
        source = PLUGIN.read_text()
        self.assertIn('@CapacitorPlugin(name = "ViralQuizAgeSignals")', source)
        self.assertIn('Boolean.TRUE.equals(call.getData().opt("userInitiated"))', source)
        self.assertIn('out.put("ageRangeSource"', source)
        self.assertIn('out.put("significantChangeStatus"', source)
        for forbidden in (".installId(", ".significantChangeApprovalDate(", ".getMessage(",
                          ".toString(", "Logger.", "Log.", "System.out", "SharedPreferences",
                          "FileOutputStream", "HttpURLConnection", 'out.put("parentalApproval"',
                          'out.put("revoked"', "call.reject("):
            self.assertNotIn(forbidden, source)
        self.assertIn("AgeSignalsStatus.VERIFICATION_REQUIRED", source)
        self.assertIn("AgeSignalsErrorCode.DEVICE_NOT_SUPPORTED", source)
        self.assertNotIn("userStatus()", source)
        self.assertNotIn("mostRecentApprovalDate()", source)

    def test_actual_flow_on_jvm_with_synthetic_callbacks(self):
        java = shutil.which("java")
        self.assertIsNotNone(java, "Java 21 source launcher is required; the age gate must not be silently skipped")
        # Compile the shipped orchestration unchanged apart from its package.
        # The provider below is a unit-test double, not live Play evidence.
        flow = FLOW.read_text().replace("package com.playviralquiz.mobile;", "", 1)
        flow = flow.replace("import java.util.Set;", "", 1)
        harness = r'''
class AgeSignalsFlowHarness {
    static class Fixture implements ViralQuizAgeSignalsFlow.Clock, ViralQuizAgeSignalsFlow.Scheduler,
            ViralQuizAgeSignalsFlow.Provider {
        long time;
        int featureCalls, accessCalls, signalCalls;
        final java.util.Map<Runnable,Long> timers = new java.util.LinkedHashMap<>();
        final java.util.List<ViralQuizAgeSignalsFlow.Result> results = new java.util.ArrayList<>();
        ViralQuizAgeSignalsFlow.Callback<java.util.Set<String>> features;
        ViralQuizAgeSignalsFlow.Callback<String> access;
        ViralQuizAgeSignalsFlow.Callback<ViralQuizAgeSignalsFlow.Signals> signals;
        final ViralQuizAgeSignalsFlow flow = new ViralQuizAgeSignalsFlow(this, this, this);
        public long now() { return time; }
        public void after(Runnable action,long delay) { timers.put(action,time+delay); }
        public void cancel(Runnable action) { timers.remove(action); }
        public void features(ViralQuizAgeSignalsFlow.Callback<java.util.Set<String>> cb) { featureCalls++; features=cb; }
        public void access(ViralQuizAgeSignalsFlow.Callback<String> cb) { accessCalls++; access=cb; }
        public void signals(ViralQuizAgeSignalsFlow.Callback<ViralQuizAgeSignalsFlow.Signals> cb) { signalCalls++; signals=cb; }
        void read() { flow.read(results::add); }
        void request(boolean user) { flow.requestAccess(user,results::add); }
        void required() { features.success(java.util.Set.of("MANDATORY_SHARING")); }
        ViralQuizAgeSignalsFlow.Result last() { return results.get(results.size()-1); }
        void tick(long now) {
            time=now;
            for (Runnable action:new java.util.ArrayList<>(timers.keySet()))
                if(timers.get(action)!=null && timers.get(action)<=time) { timers.remove(action); action.run(); }
        }
    }
    static int cases;
    static void check(boolean value,String label) { if(!value) throw new AssertionError(label); }
    static void result(Fixture f,String applicability,String status,String error) {
        check(java.util.Objects.equals(f.last().applicability,applicability),"applicability");
        check(java.util.Objects.equals(f.last().accessStatus,status),"status");
        check(java.util.Objects.equals(f.last().errorCode,error),"error");
        cases++;
    }
    static ViralQuizAgeSignalsFlow.Signals signal(Integer lower,Integer upper,String source,String change) {
        return new ViralQuizAgeSignalsFlow.Signals(lower,upper,source,change);
    }
    public static void main(String[] args) {
        Fixture f=new Fixture(); f.read(); f.features.success(java.util.Set.of());
        result(f,"optional",null,null);
        check(f.accessCalls==0 && f.signalCalls==0 && f.last().signals==null,"optional collects no age");
        f=new Fixture(); f.request(true); f.features.success(java.util.Set.of());
        result(f,"optional",null,null);
        check(f.accessCalls==0 && f.signalCalls==0,"even explicit optional request is minimized");
        f=new Fixture(); f.request(false); result(f,"unknown",null,"USER_ACTION_REQUIRED");
        check(f.featureCalls==0,"unapproved method call performs no provider work");
        f=new Fixture(); f.read(); f.features.failure("NETWORK_ERROR");
        result(f,"unknown",null,"NETWORK_ERROR");
        check(f.last().signals==null,"feature failure is never optional/adult");
        f=new Fixture(); f.read(); f.features.success(null); result(f,"unknown",null,"INVALID_RESPONSE");
        f=new Fixture(); f.read(); f.features.success(java.util.Set.of("FUTURE_FEATURE"));
        result(f,"unknown",null,"INVALID_RESPONSE");
        f=new Fixture(); f.read(); f.features.success(java.util.Set.of("MANDATORY_SHARING","UNRECOGNIZED"));
        result(f,"required",null,"INVALID_RESPONSE");
        check(f.accessCalls==0 && f.signalCalls==0,"unknown additional requirement prevents further query");

        f=new Fixture(); f.read(); f.required();
        check(f.accessCalls==0 && f.signalCalls==1,"passive read cannot show sharing UI");
        f.signals.success(signal(13,15,"TIER_B",null)); result(f,"required",null,null);
        check(f.last().signals.lower==13 && f.last().signals.upper==15 && f.last().signals.significantChange==null,
            "range is inclusive and absent change remains absent, not parent approval");
        f=new Fixture(); f.read(); f.required(); f.signals.success(signal(null,null,null,null));
        result(f,"required",null,"AGE_RANGE_UNAVAILABLE");
        f=new Fixture(); f.request(true); f.required(); f.access.success("SHARED");
        f.signals.success(signal(18,null,"TIER_D",null)); result(f,"required","SHARED",null);
        check(f.last().signals.upper==null,"open-ended band is retained");
        for(String status:new String[]{"NOT_SHARED","VERIFICATION_REQUIRED"}) {
            f=new Fixture(); f.request(true); f.required(); f.access.success(status);
            result(f,"required",status,null);
            check(f.signalCalls==0 && f.last().signals==null,"non-shared request collects no range");
        }
        for(String status:new String[]{null,"UNRECOGNIZED","APPROVED",""}) {
            f=new Fixture(); f.request(true); f.required(); f.access.success(status);
            result(f,"required",null,"INVALID_RESPONSE");
            check(f.signalCalls==0,"unknown access status cannot authorize query");
        }
        for(String source:new String[]{"TIER_A","TIER_B","TIER_C","TIER_D"}) {
            for(String status:new String[]{null,"APPROVED","PENDING","DECLINED"}) {
                f=new Fixture(); f.read(); f.required(); f.signals.success(signal(0,12,source,status));
                result(f,"required",null,null);
                check(f.last().signals.lower==0 && f.last().signals.upper==12,"under13 is never changed to adult");
                check(java.util.Objects.equals(f.last().signals.significantChange,status),"all raw change states retained");
            }
        }
        for(ViralQuizAgeSignalsFlow.Signals invalid:new ViralQuizAgeSignalsFlow.Signals[]{
            signal(-1,12,"TIER_A",null),signal(19,null,"TIER_A",null),signal(13,12,"TIER_B",null),
            signal(0,1,"TIER_B",null),signal(13,19,"TIER_B",null),signal(null,15,"TIER_B",null),
            signal(13,15,null,null),signal(13,15,"UNRECOGNIZED",null),signal(13,15,"TIER_B","UNRECOGNIZED")}) {
            f=new Fixture(); f.read(); f.required(); f.signals.success(invalid);
            result(f,"required",null,"INVALID_RESPONSE"); check(f.last().signals==null,"invalid fields not exposed");
        }
        f=new Fixture(); f.request(true); f.required(); f.access.success("SHARED");
        f.signals.failure("NETWORK_ERROR"); result(f,"required","SHARED","NETWORK_ERROR");
        check(f.last().signals==null,"sharing is not successful age verification");

        f=new Fixture(); f.read(); var oldFeatures=f.features; f.read();
        result(f,"unknown",null,"REQUEST_IN_PROGRESS");
        check(f.featureCalls==1,"overlapping request cannot replace current context");
        oldFeatures.success(java.util.Set.of()); result(f,"optional",null,null);
        f=new Fixture(); f.read(); oldFeatures=f.features; f.tick(15000);
        result(f,"unknown",null,"TIMEOUT");
        f.read(); oldFeatures.success(java.util.Set.of("MANDATORY_SHARING"));
        check(f.signalCalls==0 && f.results.size()==1,"late old result cannot query or resolve retry");
        f.features.success(java.util.Set.of()); result(f,"optional",null,null);
        f=new Fixture(); f.read(); f.required(); var oldSignals=f.signals; f.time=15000;
        oldSignals.success(signal(18,null,"TIER_D",null)); result(f,"required",null,"TIMEOUT");
        check(f.last().signals==null,"deadline applies even before timer runs");
        f=new Fixture(); f.read(); f.required(); oldSignals=f.signals; f.flow.pause();
        result(f,"required",null,"LIFECYCLE_CHANGED");
        oldSignals.success(signal(18,null,"TIER_D",null));
        check(f.results.size()==1,"background response discarded");
        f.read(); result(f,"unknown",null,"LIFECYCLE_CHANGED");
        f.flow.resume(); f.read(); f.required(); f.signals.success(signal(0,12,"TIER_B",null));
        result(f,"required",null,null); check(f.last().signals.upper==12,"resume reads current signals without cache");
        f=new Fixture(); f.request(true); f.required(); var oldAccess=f.access; f.flow.pause();
        result(f,"required",null,"LIFECYCLE_CHANGED"); f.flow.resume();
        oldAccess.success("SHARED"); check(f.signalCalls==0,"old access cannot run after foreground transition");
        f.read(); f.required(); f.signals.success(signal(13,15,"TIER_B",null));
        result(f,"required",null,null);
        check(f.featureCalls==2 && f.accessCalls==1 && f.signalCalls==1 && f.last().signals.lower==13,
            "return from a provider UI requires a new passive read without another prompt");
        f=new Fixture(); f.read(); oldFeatures=f.features; f.flow.destroy();
        result(f,"unknown",null,"LIFECYCLE_CHANGED"); f.flow.resume(); f.read();
        result(f,"unknown",null,"LIFECYCLE_CHANGED");
        oldFeatures.success(java.util.Set.of("MANDATORY_SHARING"));
        check(f.signalCalls==0 && f.timers.isEmpty(),"destroy prevents late work and releases timer");
        f=new Fixture(); f.read(); Runnable early=f.timers.keySet().iterator().next();
        f.time=10; early.run(); check(f.results.isEmpty() && f.timers.get(early)==15000L,"early timer keeps budget");
        f.tick(15000); result(f,"unknown",null,"TIMEOUT");
        System.out.println("nativeAgeSignalCases="+cases);
    }
}
'''
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "AgeSignalsFlowHarness.java"
            path.write_text("import java.util.Set;\n" + harness + flow)
            result = subprocess.run([java, str(path)], capture_output=True,
                                    text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(result.stdout.strip(), "nativeAgeSignalCases=55")

    def test_direct_native_purchase_uses_fresh_flow_and_original_checkout_deadline(self):
        java = shutil.which("java")
        self.assertIsNotNone(java, "Java 21 is required for the native purchase age guard")
        source = (MOBILE / "native/android/ViralQuizBillingPlugin.java").read_text()

        def nested_class(name):
            start = source.index("    static final class " + name + " {")
            depth = 0
            for index in range(source.index("{", start), len(source)):
                depth += (source[index] == "{") - (source[index] == "}")
                if depth == 0:
                    return source[start:index + 1]
            self.fail(name + " is not balanced")

        # Execute the actual native guard and purchase state machine. No web
        # controller participates and the provider never opens a payment UI.
        flow = FLOW.read_text().replace("package com.playviralquiz.mobile;", "", 1)
        flow = flow.replace("import java.util.Set;", "", 1)
        harness = r'''
class NativePurchaseAgeHarness {
__PURCHASE_GATE__
__AGE_GUARD__
    static class Fixture implements PurchaseGate.Clock, PurchaseGate.Scheduler,
            ViralQuizAgeSignalsFlow.Clock, ViralQuizAgeSignalsFlow.Scheduler, ViralQuizAgeSignalsFlow.Provider {
        long time;
        int launches, rejected, expired, featureCalls, signalCalls, accessCalls;
        final java.util.Map<Runnable,Long> timers=new java.util.LinkedHashMap<>();
        final PurchaseGate gate=new PurchaseGate(this,this);
        final ViralQuizAgeSignalsFlow flow=new ViralQuizAgeSignalsFlow(this,this,this);
        ViralQuizAgeSignalsFlow.Callback<java.util.Set<String>> features;
        ViralQuizAgeSignalsFlow.Callback<ViralQuizAgeSignalsFlow.Signals> signals;
        public long now(){return time;}
        public void after(Runnable r,long delay){timers.put(r,time+delay);}
        public void cancel(Runnable r){timers.remove(r);}
        public void features(ViralQuizAgeSignalsFlow.Callback<java.util.Set<String>> cb){featureCalls++;features=cb;}
        public void access(ViralQuizAgeSignalsFlow.Callback<String> cb){accessCalls++;throw new AssertionError("purchase must never request sharing UI");}
        public void signals(ViralQuizAgeSignalsFlow.Callback<ViralQuizAgeSignalsFlow.Signals> cb){signalCalls++;signals=cb;}
        PurchaseGate.Attempt begin(){return gate.begin(time+15000,()->{expired++;flow.cancel();});}
        void guard(PurchaseGate.Attempt attempt){AgePurchaseGuard.check(flow,gate,attempt,()->{
            if(gate.launch(attempt)) launches++;
        },()->rejected++);}
        PurchaseGate.Attempt direct(){var attempt=begin();guard(attempt);return attempt;}
        void required(){features.success(java.util.Set.of("MANDATORY_SHARING"));}
        void optional(){features.success(java.util.Set.of());}
        void age(Integer lower,Integer upper,String source,String change){
            signals.success(new ViralQuizAgeSignalsFlow.Signals(lower,upper,source,change));
        }
        void pause(){gate.activityPaused();flow.pause();}
        void resume(){gate.activityResumed();flow.resume();}
        void tick(long now){time=now;for(Runnable r:new java.util.ArrayList<>(timers.keySet())){
            Long due=timers.get(r);if(due!=null&&due<=time){timers.remove(r);r.run();}
        }}
    }
    static void check(boolean value,String why){if(!value)throw new AssertionError(why);}
    public static void main(String[] args){
        Fixture f=new Fixture();f.direct();
        check(f.featureCalls==1&&f.launches==0,"direct native call cannot launch without fresh Play result");
        f.optional();check(f.launches==1&&f.signalCalls==0&&f.accessCalls==0,"explicit empty feature set permits optional checkout without age collection");
        for(String source:new String[]{"TIER_A","TIER_B","TIER_C","TIER_D"}){
            for(String change:new String[]{null,"APPROVED"}){
                f=new Fixture();f.direct();f.required();f.age(13,15,source,change);
                check(f.launches==1&&f.rejected==0&&f.accessCalls==0,"valid required 13+ range can launch");
            }
        }
        f=new Fixture();f.direct();f.required();f.age(18,null,"TIER_D",null);
        check(f.launches==1,"valid open adult band permits launch");
        for(String change:new String[]{"PENDING","DECLINED","UNRECOGNIZED"}){
            f=new Fixture();f.direct();f.required();f.age(16,17,"TIER_B",change);
            check(f.launches==0&&f.rejected==1&&f.gate.currentAttempt()==null,"change restriction cannot be bypassed by direct native call");
        }
        for(ViralQuizAgeSignalsFlow.Signals invalid:new ViralQuizAgeSignalsFlow.Signals[]{
            new ViralQuizAgeSignalsFlow.Signals(0,12,"TIER_B",null),
            new ViralQuizAgeSignalsFlow.Signals(12,15,"TIER_A",null),
            new ViralQuizAgeSignalsFlow.Signals(null,null,null,null),
            new ViralQuizAgeSignalsFlow.Signals(18,null,null,null),
            new ViralQuizAgeSignalsFlow.Signals(19,null,"TIER_D",null),
            new ViralQuizAgeSignalsFlow.Signals(13,12,"TIER_B",null)}){
            f=new Fixture();f.direct();f.required();f.signals.success(invalid);
            check(f.launches==0&&f.rejected==1,"missing, under13, overlapping or invalid range blocks");
        }
        f=new Fixture();f.direct();f.features.failure("APP_NOT_OWNED");
        check(f.launches==0&&f.rejected==1,"sideload/no Play context does not become optional");
        f=new Fixture();f.direct();f.required();f.signals.failure("NETWORK_ERROR");
        check(f.launches==0&&f.rejected==1,"required provider failure blocks");
        f=new Fixture();f.direct();f.features.success(java.util.Set.of("FUTURE_FEATURE"));
        check(f.launches==0&&f.rejected==1,"unknown feature is not optional");
        f=new Fixture();f.direct();f.features.success(java.util.Set.of("MANDATORY_SHARING","UNRECOGNIZED"));
        check(f.launches==0&&f.rejected==1&&f.signalCalls==0,"mixed recognized/unknown requirements cannot be ignored");
        f=new Fixture();var noReader=f.begin();final Fixture missing=f;
        AgePurchaseGuard.check(null,f.gate,noReader,()->missing.launches++,()->missing.rejected++);
        check(f.launches==0&&f.rejected==1,"missing native SDK cannot be bypassed");

        // Product lookup has already consumed 12 seconds. The age flow's own
        // 15 seconds must never extend that original checkout deadline.
        f=new Fixture();var attempt=f.begin();f.time=12000;f.guard(attempt);f.required();var late=f.signals;
        f.tick(15000);late.success(new ViralQuizAgeSignalsFlow.Signals(18,null,"TIER_D",null));
        check(f.expired==1&&f.launches==0&&f.rejected==0,"original deadline wins and late valid age cannot launch");
        f.direct();f.optional();check(f.launches==1&&f.featureCalls==2,"retry uses fresh feature request after canceled age flow");
        f=new Fixture();attempt=f.begin();f.time=14999;f.guard(attempt);f.required();f.time=15000;
        f.age(18,null,"TIER_D",null);
        check(f.expired==1&&f.launches==0,"final transition checks deadline even before watchdog dispatch");

        f=new Fixture();long queuedRevision=f.gate.lifecycleRevision();f.pause();f.resume();
        check(!f.gate.contextCurrent(queuedRevision),"whenReady callback from earlier activity cannot start after return");
        f=new Fixture();attempt=f.begin();f.pause();f.resume();f.guard(attempt);
        check(f.expired==1&&f.featureCalls==0&&f.launches==0,"late product callback after pause cannot start age check");
        f=new Fixture();f.direct();f.required();late=f.signals;f.pause();f.resume();
        late.success(new ViralQuizAgeSignalsFlow.Signals(18,null,"TIER_D",null));
        check(f.expired==1&&f.launches==0,"age callback after pause cannot launch old checkout");
        f.direct();f.required();f.age(0,12,"TIER_B",null);
        check(f.launches==0&&f.rejected==1,"retry does not reuse former eligible age");

        f=new Fixture();attempt=f.direct();f.optional();int reads=f.featureCalls;
        f.pause();check(f.expired==0&&f.gate.currentAttempt()==attempt,"launched Play panel keeps reservation");
        check(!f.gate.restoreFinished(attempt,true),"background restore cannot release active panel");
        f.resume();check(f.gate.restoreFinished(attempt,true),"existing restore recovery remains usable");
        check(f.featureCalls==reads,"restore does not invoke new-purchase age gate");
        System.out.println("nativeDirectPurchaseAgeGuard=passed");
    }
}
'''.replace("__PURCHASE_GATE__", nested_class("PurchaseGate"))
        harness = harness.replace("__AGE_GUARD__", nested_class("AgePurchaseGuard"))
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "NativePurchaseAgeHarness.java"
            path.write_text("import java.util.Set;\n" + harness + flow)
            result = subprocess.run([java, str(path)], capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(result.stdout.strip(), "nativeDirectPurchaseAgeGuard=passed")
        purchase = source[source.index("@PluginMethod public void purchase("):
                          source.index("@PluginMethod public void restore(")]
        self.assertIn("AgePurchaseGuard.check(ageSignals, purchaseGate, attempt", purchase)
        self.assertLess(purchase.index('call.reject("product_offer_changed")'), purchase.index("AgePurchaseGuard.check("))
        self.assertIn("!purchaseGate.contextCurrent(lifecycle)", purchase)
        self.assertEqual(source.count("client.launchBillingFlow("), 1)
        for forbidden in ('call.getBoolean("age', 'call.getString("age', 'call.getObject("age',
                          'call.getBoolean("parent', 'call.getBoolean("approved'):
            self.assertNotIn(forbidden, purchase)
        restore = source[source.index("@PluginMethod public void restore("):
                         source.index("private JSObject receipt(")]
        self.assertNotIn("AgePurchaseGuard", restore)
        self.assertNotIn("ageSignals", restore)


if __name__ == "__main__":
    unittest.main()
