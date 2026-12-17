"""Evidence/credential boundary tests, never substitutes for a Google SDK run."""
import copy
import contextlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from mobile import run_android_ads_acceptance as runner


def phase(class_name="com.playviralquiz.mobile.ViralQuizAdPrivacyTest", method="memberFirstSessionPrivacy"):
    fields = f"INSTRUMENTATION_STATUS: class={class_name}\nINSTRUMENTATION_STATUS: test={method}\nINSTRUMENTATION_STATUS: numtests=1\n"
    return fields + "INSTRUMENTATION_STATUS_CODE: 1\n" + fields + "INSTRUMENTATION_STATUS_CODE: 0\nOK (1 test)\nINSTRUMENTATION_CODE: -1\n"


def member():
    common = {"ordinary_account_verified": True, "real_ad_free_entitlement": True,
              "entitlement_environment": "production", "entitlement_reason": "active_membership",
              "native_ad_calls_suppressed": True, "no_sales_offer": True, "privacy_entry_available": True,
              "ump_privacy_outcome": "not_required", "gma_not_initialized": True, "privacy_form_displayed": False,
              "production_ads_enabled": False, "new_purchase_tested": False, "second_account_tested": False}
    return ({**common, "phase": "first_session", "first_session_verified": True},
            {**common, "phase": "cold_start", "different_process": True, "same_account_restored": True,
             "normal_ui_signed_out": True, "signed_out_unknown_suppressed": True})


def rights_snapshot(environment=None, ad_free=True):
    present = environment is not None
    return {"read_state": "object" if present else "null", "ok": True if present else None,
            "verified": True if present else None, "environment": environment or "unknown",
            "reason": ("active_membership" if ad_free else "none") if present else "unknown",
            "is_ad_free": ad_free if present else None, "active_membership": ad_free if present else None,
            "checked_at_fresh": present, "policy_valid": present,
            "classification": environment + ("_ad_free" if ad_free else "_free") if present else "unknown"}


def member_diagnostic():
    context = {"page_visible": True, "browser_online": True, "session_present": True,
               "player_identity_scope_present": True, "controller_busy": False, "privacy_control_unhidden": True}
    return {"scope": "member_entitlement_observation_only", "phase": "first_session", "refresh_outcome": "resolved",
            "decision": rights_snapshot(), "final_read": rights_snapshot(), "decision_context": context.copy(),
            "final_context": context.copy(), "transport": "not_observed", "request_count": "none",
            "response_body": "not_observed", "response": rights_snapshot()}


def ump_signals(observed=True):
    return {"scope": "sample_publisher_observation_only", "debug_geography_enabled": False,
            "production_admission_verified": False, "observation_status": "observed" if observed else "not_observed",
            "gdpr_signal_before": "MISSING", "gdpr_signal_after": "MISSING" if observed else "NOT_OBSERVED",
            "privacy_options_status": "NOT_REQUIRED" if observed else "NOT_OBSERVED",
            "can_request_ads": observed, "form_available": False, "tc_string_present": False,
            "purpose_consents_present": False, "vendor_consents_present": False,
            "gpp_signal_present": False, "gpp_signal_recognized": False,
            "us_privacy_signal_present": False, "us_privacy_signal_recognized": False,
            "product_consent_policy_allows": False}


def sdk_diagnostics(status="loaded"):
    absent = {"present": False, "domain": "none", "code": -1, "message_kind": "none"}
    failed = status == "failed"
    return {"scope": "google_demo_sdk_diagnostics_only", "request_is_test_device": "TRUE",
            "initialization": {"observation_status": "observed", "adapter_count": 1, "ready_count": 1},
            "load": {"observation_status": status,
                     "error": {"present": True, "domain": "google_mobile_ads", "code": 3, "message_kind": "no_fill"} if failed else absent.copy(),
                     "cause": absent.copy(), "response_present": True, "response_id_present": True,
                     "adapter_count": 0, "adapter_error_count": 0, "google_adapter_present": False,
                     "first_adapter_error": absent.copy()}}


def sdk():
    return {"scope": "google_demo_sdk_probe_only", "stage": "complete", "sdk_version": "25.5.0",
            "demo_app_id": runner.DEMO_APP_ID, "demo_unit_id": runner.DEMO_UNIT_ID,
            "shown_callback": True, "impression_callback": True, "test_ad_label_visible": True,
            "dismissed_callback": True, "ad_clicks": 0, "load_error_code": -1, "show_error_code": -1,
            "under_age_of_consent": True, "account_login_performed": False,
            "product_ad_journey_verified": False, "publisher_cmp_verified": False, "passed": True,
            "ump_update_succeeded": True, "ump_consent_status": 1, "ump_error_code": -1,
            "ump_signals": ump_signals(), "sdk_diagnostics": sdk_diagnostics()}


LOG_NONCE = "a" * 32
LOG_PID = 4321


def log_line(message, tag="Ads", pid=LOG_PID):
    return f"12-15 04:30:01.123 {pid:5d}  4322 I {tag}: {message}"


def sdk_log(messages):
    return "\n".join(["--------- beginning of main", log_line("BEGIN " + LOG_NONCE, runner.SDK_LOGCAT_TAG),
                      *[log_line(message) for message in messages], log_line("END " + LOG_NONCE, runner.SDK_LOGCAT_TAG)])


def private_log_scope():
    return {"version": 1, "probe": "realGoogleDemoRendersAndDismisses_failure", "nonce": LOG_NONCE, "pid": LOG_PID}


class AndroidAdAcceptanceTests(unittest.TestCase):
    def test_sdk_logcat_counts_only_explicit_failures_in_one_bound_window(self):
        messages = ["UnknownHostException private-canary.invalid", "SocketTimeoutException token-private-canary",
                    "ECONNREFUSED private-canary", "SSLHandshakeException certificate-private-canary",
                    "HTTP response code: 403 https://private-canary.invalid", "RenderProcessGone private-canary",
                    "Failed to instantiate mediation adapter private-canary", "DynamiteModule$LoadingException private-canary"]
        raw = log_line("SSLHandshakeException before-the-probe") + "\n" + sdk_log(messages)
        raw += "\n" + log_line("UnknownHostException after-the-probe")
        result = runner.scoped_sdk_logcat(raw, LOG_PID, LOG_NONCE)
        self.assertEqual(result["status"], "observed")
        self.assertEqual(result["line_count"], len(messages))
        self.assertEqual(result["category_counts"], {key: 1 for key in runner.SDK_LOGCAT_PATTERNS})
        public = json.dumps(result)
        for private in ("canary", "https://", LOG_NONCE, str(LOG_PID), "12-15", "UnknownHostException"):
            self.assertNotIn(private, public)
        benign = runner.scoped_sdk_logcat(sdk_log(["SSL enabled; timeout=30000; adapter ready; WebView initialized; HTTP 200"]), LOG_PID, LOG_NONCE)
        self.assertTrue(all(value == 0 for value in benign["category_counts"].values()))
        result = runner.scoped_sdk_logcat(sdk_log(["Unable to obtain a JavascriptEngine."]), LOG_PID, LOG_NONCE)
        self.assertEqual(result["category_counts"]["webview"], 1)

    def test_sdk_logcat_rejects_unproven_scope_and_bounds(self):
        good = sdk_log(["UnknownHostException"])
        invalid = [good.replace("BEGIN " + LOG_NONCE, "BEGIN " + "b" * 32),
                   good.replace("END " + LOG_NONCE, "END " + "b" * 32),
                   good + "\n" + log_line("END " + LOG_NONCE, runner.SDK_LOGCAT_TAG),
                   log_line("BEGIN " + LOG_NONCE, runner.SDK_LOGCAT_TAG) + "\n" + good,
                   good.replace(log_line("UnknownHostException"), log_line("UnknownHostException", pid=9999)),
                   good + "\nprivate-canary-unparseable", good.replace("BEGIN", "TEMP").replace("END", "BEGIN").replace("TEMP", "END"),
                   "private-canary" * 30000, "\n".join([log_line("noise")] * (runner.SDK_LOGCAT_LIMIT + 2))]
        for raw in invalid:
            with self.subTest(case=invalid.index(raw)):
                result = runner.scoped_sdk_logcat(raw, LOG_PID, LOG_NONCE)
                self.assertEqual(result["status"], "unavailable")
                self.assertFalse(result["scope_verified"])
                self.assertTrue(all(count == 0 for count in result["category_counts"].values()))
        capped = runner.scoped_sdk_logcat(sdk_log(["UnknownHostException"] * 25), LOG_PID, LOG_NONCE)
        self.assertEqual(capped["category_counts"]["dns"], 20)
        self.assertTrue(capped["counts_capped"])
        self.assertEqual(capped["line_count"], 25)

    def test_sdk_logcat_never_reads_member_or_success_logs_and_needs_current_private_scope(self):
        with patch.object(runner, "adb") as adb_call:
            for lane, failure in (("member", "VQ_AD_QA_FAILED"), ("member", None), ("sdk", None)):
                self.assertIsNone(runner.sdk_failure_logcat(lane, failure, LOG_NONCE))
            adb_call.assert_not_called()
        with patch.object(runner, "adb", side_effect=[(0, json.dumps(private_log_scope())), (0, sdk_log(["SSLHandshakeException"]))]) as adb_call:
            result = runner.sdk_failure_logcat("sdk", "VQ_AD_SDK_REAL_INVENTORY", LOG_NONCE)
        self.assertEqual(result["category_counts"]["tls"], 1)
        self.assertEqual(adb_call.call_args_list[0].args, ("shell", "run-as", runner.APP_ID, "cat", "files/sdk-logcat-scope.json"))
        self.assertEqual(adb_call.call_args_list[1].args, ("logcat", "-d", "-b", "main", "--pid=" + str(LOG_PID),
                         "-v", "threadtime", "-t", str(runner.SDK_LOGCAT_LIMIT), "*:V"))
        bad_scopes = [{**private_log_scope(), key: value} for key, value in
                      (("nonce", "b" * 32), ("pid", True), ("pid", "4321"), ("pid", 0),
                       ("version", True), ("probe", "wrong-phase"), ("token", "private-canary"))]
        for scope in bad_scopes:
            with patch.object(runner, "adb", return_value=(0, json.dumps(scope))) as adb_call:
                result = runner.sdk_failure_logcat("sdk", "VQ_AD_SDK_REAL_INVENTORY", LOG_NONCE)
                self.assertEqual(result["reason"], "session_unavailable")
                self.assertEqual(adb_call.call_count, 1)
        for raw_scope in ('{"pid":4321,"pid":4321}', "private-canary" * 100):
            with patch.object(runner, "adb", return_value=(0, raw_scope)) as adb_call:
                self.assertEqual(runner.sdk_failure_logcat("sdk", "failed", LOG_NONCE)["status"], "unavailable")
                self.assertEqual(adb_call.call_count, 1)
        with patch.object(runner, "adb", side_effect=RuntimeError("private-canary")):
            self.assertNotIn("canary", json.dumps(runner.sdk_failure_logcat("sdk", "failed", LOG_NONCE)))

    def test_sdk_logcat_schema_rejects_raw_data_or_overclaimed_scope(self):
        observed = runner.scoped_sdk_logcat(sdk_log(["UnknownHostException"]), LOG_PID, LOG_NONCE)
        changes = [("raw", "private-canary"), ("pid", LOG_PID), ("nonce", LOG_NONCE), ("url", "https://private.invalid"),
                   ("status", []), ("reason", "private-canary"), ("line_count", True), ("line_count", 2001),
                   ("scope_verified", False), ("counts_capped", True), ("passed", True)]
        for key, value in changes:
            with self.subTest(key=key), self.assertRaises(runner.CheckFailed):
                runner.sdk_logcat_evidence({**observed, key: value})
        for value in (True, -1, 21):
            with self.assertRaises(runner.CheckFailed):
                runner.sdk_logcat_evidence({**observed, "category_counts": {**observed["category_counts"], "dns": value}})
        with self.assertRaises(runner.CheckFailed):
            runner.sdk_logcat_evidence({**runner.unavailable_sdk_logcat("scope_unverified"), "scope_verified": True})

    def test_main_sdk_failure_stays_failed_and_exports_no_private_log_data(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            artifact = root / "build"
            artifact.mkdir()
            apk = artifact / runner.APK_NAME
            apk.write_bytes(b"unit-test-apk")
            test_apk = root / "test.apk"
            test_apk.write_bytes(b"unit-test-instrumentation")
            sha = "1" * 40
            receipt = {"application_id": runner.APP_ID, "version_code": 10000, "admob_app_id": runner.DEMO_APP_ID,
                       "source_commit": sha, "apk": {"sha256": runner.digest(apk)}, "signing": {"certificate_sha256": "2" * 64},
                       "compiled_debug_constants": {"VQ_ADS_MODE": "test", "VQ_ADS_ENABLED": True,
                           "VQ_ADMOB_INTERSTITIAL_ID": runner.DEMO_UNIT_ID,
                           "VQ_PRODUCTION_PURCHASES": False, "VQ_LICENSE_TEST_PURCHASES": False}}
            (artifact / "test-ads-build-receipt.json").write_text(json.dumps(receipt))
            args = runner.argparse.Namespace(lane="sdk", artifact=artifact, test_apk=test_apk,
                sdk=root / "sdk", output=root / "output", installed=True)
            manifest = ('<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="' + runner.APP_ID + '.test">'
                        '<instrumentation android:targetPackage="' + runner.APP_ID + '" android:name="androidx.test.runner.AndroidJUnitRunner"/></manifest>')
            def fake_adb(*arguments, **kwargs):
                if arguments[:2] == ("shell", "getprop"):
                    return 0, "1"
                if arguments[:3] == ("shell", "pm", "path"):
                    return 0, "" if arguments[3].endswith(".test") else "package:/data/app/unit-test/base.apk"
                if arguments[:3] == ("shell", "am", "instrument"):
                    self.assertIn("vqSdkLogcatNonce", arguments)
                    raw = phase(runner.APP_ID + ".ViralQuizAdsSdkTest", "realGoogleDemoRendersAndDismisses")
                    return 0, raw.replace("INSTRUMENTATION_STATUS_CODE: 0", "INSTRUMENTATION_STATUS_CODE: -2") + "\nVQ_AD_SDK_REAL_INVENTORY private-canary"
                if arguments[:2] == ("shell", "run-as"):
                    return 0, json.dumps(private_log_scope())
                if arguments[0] == "logcat":
                    return 0, sdk_log(["UnknownHostException private-canary.invalid"])
                if arguments[0] == "pull":
                    target = Path(arguments[2])
                    if arguments[1].endswith("base.apk"):
                        target.write_bytes(apk.read_bytes())
                    else:
                        target.write_text(json.dumps({**sdk(), "passed": False, "stage": "load", "load_error_code": 3,
                                                     "sdk_diagnostics": sdk_diagnostics("failed")}))
                return 0, ""
            stdout = io.StringIO()
            with patch.object(runner.argparse.ArgumentParser, "parse_args", return_value=args), \
                    patch.object(runner, "command", side_effect=[(0, sha), (0, manifest), (0, "unit-test-signature")]), \
                    patch.object(runner, "check_signature"), patch.object(runner, "adb", side_effect=fake_adb), \
                    patch.object(runner.uuid, "uuid4") as nonce, \
                    patch.dict(os.environ, {"VQ_QA_EMAIL": "", "VQ_QA_PASSWORD": "", "RUNNER_TEMP": str(root)}), \
                    contextlib.redirect_stdout(stdout):
                nonce.return_value.hex = LOG_NONCE
                self.assertEqual(runner.main(), 1)
            report = json.loads((args.output / "acceptance.json").read_text())
            self.assertFalse(report["passed"])
            self.assertFalse(report["real_sdk_demo_display_verified"])
            self.assertEqual(report["failure_code"], "VQ_AD_SDK_REAL_INVENTORY")
            self.assertEqual(report["sdk_logcat"]["category_counts"]["dns"], 1)
            self.assertEqual({path.name for path in args.output.iterdir()}, {"acceptance.json", "SHA256SUMS.txt"})
            for private in ("private-canary", LOG_NONCE, str(LOG_PID)):
                self.assertNotIn(private, stdout.getvalue() + json.dumps(report))
            self.assertFalse(any(root.glob("vq-ad-acceptance-*")), "Private instrumentation scratch must be deleted")

    def test_demo_sdk_checks_the_actual_session_after_restore(self):
        root = Path(__file__).resolve().parents[1]
        source = (root / "mobile/native/android/ViralQuizAdsSdkTest.java").read_text()
        expression = re.search(r'SIGNED_OUT_JS\s*=\s*((?:"[^"\n]+"\s*\+\s*)*"[^"\n]+");', source)
        self.assertIsNotNone(expression)
        probe = "".join(json.loads(part) for part in re.findall(r'"[^"\n]+"', expression.group(1)))
        script = r"""
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const probe = process.argv[1], session = fs.readFileSync(process.argv[2], 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
function setup() {
  const document = Object.assign(new EventTarget(), {visibilityState:'visible', readyState:'complete',
    documentElement:{dataset:{localeReady:'true'}}, querySelector:selector => selector==='#hero-title'});
  const jobs = [];
  const root = Object.assign(new EventTarget(), {document, location:{origin:'https://localhost'},
    Capacitor:{getPlatform:()=> 'android', isNativePlatform:()=>true,
      Plugins:{ViralQuizSession:{load:()=>new Promise((resolve,reject)=>jobs.push({resolve,reject}))}}}});
  root.window = root;
  vm.createContext(root);
  vm.runInContext(session, root);
  return {root, document, jobs, check:()=>vm.runInContext(probe, root)};
}
(async () => {
  for (const state of ['pending','failure','signed-in','guest']) {
    const f = setup(); await flush();
    // Demonstrate the false positive the old check permitted while restoring.
    assert.equal(f.root.VQNativeSession.read(), null);
    assert.equal(f.check(), false);
    await flush(); assert.equal(f.check(), false); assert.equal(f.jobs.length, 1);
    if (state==='failure') f.jobs[0].reject(Error('unavailable'));
    else if (state!=='pending') f.jobs[0].resolve({revision:'r',
      session:state==='guest'?null:{token:'a.b.c',refresh:'synthetic-only'}});
    await flush(); assert.equal(f.check(), state==='guest');
    if (state!=='guest') continue;
    for (const [obj,key,bad] of [[f.root.location,'origin','https://other.invalid'],
      [f.document,'readyState','loading'],[f.document.documentElement.dataset,'localeReady','false'],
      [f.document,'querySelector',()=>null]]) {
      const old=obj[key]; obj[key]=bad; assert.equal(f.check(),false); obj[key]=old;
    }
    f.document.visibilityState='hidden'; f.document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(f.check(), false);
    f.document.visibilityState='visible'; f.document.dispatchEvent(new Event('visibilitychange'));
    await flush(); assert.equal(f.jobs.length, 2); assert.equal(f.check(),false);
    f.jobs[1].resolve({revision:'r2',session:{token:'a.b.c',refresh:'synthetic-only'}});
    await flush(); assert.equal(f.check(),false);
  }
})().catch(error=>{console.error(error);process.exitCode=1});
"""
        result = subprocess.run(["node", "-e", script, probe, str(root / "mobile/native/web/native-session.js")],
                                capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_demo_sdk_waits_for_packaged_webview_in_existing_budget(self):
        source = (Path(__file__).resolve().parents[1] / "mobile/native/android/ViralQuizAdsSdkTest.java").read_text()
        probe = source[source.index("long homeDeadline"):source.index('stage = "ump_probe"')]
        evaluation = probe.index("evaluateJavascript(SIGNED_OUT_JS")
        self.assertLess(probe.index("ViralQuizNativeOrigin.trusted("), evaluation)
        self.assertLess(probe.index("getProgress() != 100"), evaluation)
        self.assertIn("TimeUnit.SECONDS.toNanos(45)", probe)
        self.assertIn("Math.min(remaining, TimeUnit.SECONDS.toNanos(5))", probe)
        self.assertIn('assertTrue("VQ_AD_SDK_NO_ACCOUNT", System.nanoTime() < homeDeadline', probe)
        self.assertIn("page.getCount() == 0 && signedOut.get()", probe)
        self.assertEqual(source.count("InterstitialAd.load("), 1)

    def test_member_instrumentation_uses_the_available_capacitor_bridge(self):
        source = (Path(__file__).resolve().parents[1] / "mobile/native/android/ViralQuizAdPrivacyTest.java").read_text()
        expression = re.search(r'ADS_PLUGIN_JS\s*=\s*("[^"\n]+");', source)
        self.assertIsNotNone(expression, "Read the actual instrumented bridge expression")
        script = r"""
const assert = require('node:assert/strict'), vm = require('node:vm');
const expression = JSON.parse(process.argv[1]);
const resolve = Capacitor => vm.runInNewContext(expression, {Capacitor});
(async () => {
  for (const mode of ['injected', 'registered', 'both', 'registration-unavailable']) {
    const calls = [];
    const plugin = {};
    for (const method of ['readiness', 'requestConsent', 'loadInterstitial', 'showInterstitial']) {
      plugin[method] = async value => { calls.push([method, value]); return {method}; };
    }
    const sentinel = {readiness: () => { throw Error('wrong bridge selected'); }};
    const register = name => { assert.equal(name, 'ViralQuizAds'); return plugin; };
    const bridge = mode === 'injected' ? {Plugins: {ViralQuizAds: plugin}}
      : mode === 'registered' ? {registerPlugin: register}
      : mode === 'both' ? {registerPlugin: register, Plugins: {ViralQuizAds: sentinel}}
      : {registerPlugin: () => undefined, Plugins: {ViralQuizAds: plugin}};
    const actual = resolve(bridge);
    assert.equal(actual, plugin);
    const argument = {entitlement: {verified: true, isAdFree: true}};
    for (const method of ['readiness', 'requestConsent', 'loadInterstitial', 'showInterstitial']) {
      assert.deepEqual(await actual[method](argument), {method});
    }
    assert.deepEqual(calls.map(([method]) => method), ['readiness', 'requestConsent', 'loadInterstitial', 'showInterstitial']);
    assert.ok(calls.every(([, value]) => value === argument));
  }
  assert.throws(() => resolve({}).readiness(), TypeError);
  assert.throws(() => resolve({Plugins: {ViralQuizAds: {}}}).readiness(), TypeError);
  assert.throws(() => resolve({registerPlugin: () => { throw Error('registration-failed'); },
    Plugins: {ViralQuizAds: {}}}), /registration-failed/);
})().catch(error => { console.error(error); process.exitCode = 1; });
"""
        result = subprocess.run(["node", "-e", script, expression.group(1)], capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_one_exact_completed_phase_is_required(self):
        cls, method = "com.playviralquiz.mobile.ViralQuizAdPrivacyTest", "memberFirstSessionPrivacy"
        runner.phase_result(phase(cls, method), cls, method, set())
        invalid = ["", phase().replace("INSTRUMENTATION_STATUS_CODE: 0", "INSTRUMENTATION_STATUS_CODE: -3"),
                   phase().replace("numtests=1", "numtests=0"), phase().replace("OK (1 test)", "OK (0 tests)"),
                   phase().replace("INSTRUMENTATION_CODE: -1", "INSTRUMENTATION_CODE: 0"),
                   phase(method="memberColdStartAndSignout"), phase() + phase()]
        for value in invalid:
            with self.subTest(value=value[-70:]), self.assertRaises(runner.CheckFailed):
                runner.phase_result(value, cls, method, set())

    def test_failure_export_contains_only_a_source_defined_tag(self):
        raw = phase().replace("INSTRUMENTATION_STATUS_CODE: 0", "INSTRUMENTATION_STATUS_CODE: -2")
        raw += "private@invalid.test token-canary VQ_AD_QA_NOT_ALLOWED VQ_AD_QA_REAL_AD_FREE_REQUIRED"
        with self.assertRaises(runner.CheckFailed) as caught:
            runner.phase_result(raw, "com.playviralquiz.mobile.ViralQuizAdPrivacyTest", "memberFirstSessionPrivacy",
                                {"VQ_AD_QA_REAL_AD_FREE_REQUIRED"})
        self.assertEqual(str(caught.exception), "VQ_AD_QA_REAL_AD_FREE_REQUIRED")

    def test_member_evidence_requires_both_processes_and_actual_protected_state(self):
        first, cold = member()
        self.assertEqual(runner.member_evidence(first, cold)["cold_start"], cold)
        changes = [("real_ad_free_entitlement", False), ("entitlement_reason", "none"),
                   ("entitlement_environment", "test"), ("normal_ui_signed_out", False),
                   ("different_process", False), ("same_account_restored", False),
                   ("gma_not_initialized", False), ("privacy_form_displayed", True),
                   ("second_account_tested", True), ("account_email", "private@invalid.test")]
        for key, value in changes:
            altered = {**cold, key: value}
            with self.subTest(key=key), self.assertRaises(runner.CheckFailed):
                runner.member_evidence(first, altered)
        with self.assertRaises(runner.CheckFailed):
            runner.member_evidence(first, {})
        with self.assertRaises(runner.CheckFailed):
            runner.member_evidence(first, {**cold, "entitlement_reason": "permanent_monthly"})

    def test_member_diagnostic_does_not_promote_http_or_later_state_to_the_decision(self):
        value = member_diagnostic()
        self.assertEqual(runner.member_diagnostic(value), value)
        # Header observation with an unfinished clone is not a parsed body and
        # must never delay or become the entitlement decision.
        value.update(transport="http_success", request_count="one")
        pending = runner.member_diagnostic(value)
        self.assertEqual(pending["response_body"], "not_observed")
        self.assertEqual(pending["response"]["read_state"], "null")
        self.assertEqual(pending["decision"]["classification"], "unknown")
        value.update(transport="http_success", request_count="one", response_body="parsed")
        value["response"] = rights_snapshot("production")
        value["final_read"] = rights_snapshot("production")
        result = runner.member_diagnostic(value)
        self.assertEqual(result["decision"]["classification"], "unknown")
        self.assertEqual(result["final_read"]["classification"], "production_ad_free")
        self.assertNotIn("passed", result)
        for environment in ("production", "test"):
            for ad_free in (False, True):
                value["decision"] = rights_snapshot(environment, ad_free)
                self.assertEqual(runner.member_diagnostic(value)["decision"], rights_snapshot(environment, ad_free))
        value["decision"].update(policy_valid=False, checked_at_fresh=False, classification="invalid")
        self.assertEqual(runner.member_diagnostic(value)["decision"]["classification"], "invalid")
        with self.assertRaises(runner.CheckFailed):
            runner.member_evidence(result, result)

    def test_member_diagnostic_rejects_private_fields_and_non_allowlisted_values(self):
        value = member_diagnostic()
        alterations = [((), "email", "private-canary"), (("decision",), "token", "private-canary"),
                       (("response",), "checkedAt", "2026-12-14T00:00:00Z"),
                       (("final_context",), "identity", "private-canary"),
                       (("decision",), "environment", "private-canary"),
                       (("decision",), "reason", "private-canary"), (("decision",), "ok", 1),
                       (("decision",), "checked_at_fresh", "true"), (("decision_context",), "controller_busy", 0),
                       ((), "transport", "https://private.invalid"), ((), "request_count", 1),
                       ((), "passed", True), (("decision",), "classification", "production_ad_free")]
        for path, key, item in alterations:
            changed = copy.deepcopy(value)
            target = changed
            for field in path:
                target = target[field]
            target[key] = item
            with self.subTest(path=path, key=key), self.assertRaises(runner.CheckFailed):
                runner.member_diagnostic(changed)
        changed = copy.deepcopy(value)
        del changed["decision"]["policy_valid"]
        with self.assertRaises(runner.CheckFailed):
            runner.member_diagnostic(changed)
        with self.assertRaises(runner.CheckFailed):
            runner.member_diagnostic({**value, "transport": "http_success"})
        with self.assertRaises(runner.CheckFailed):
            runner.member_diagnostic({**value, "response": rights_snapshot("production")})

    def test_sdk_proof_needs_real_show_impression_label_and_dismissal(self):
        value = sdk()
        self.assertEqual(runner.sdk_evidence(value), value)
        for key in ("shown_callback", "impression_callback", "test_ad_label_visible", "dismissed_callback"):
            with self.subTest(key=key), self.assertRaises(runner.CheckFailed):
                runner.sdk_evidence({**value, key: False})
        for key, altered in [("ad_clicks", 1), ("sdk_version", "fake"), ("demo_app_id", "ca-app-pub-real"),
                             ("product_ad_journey_verified", True), ("publisher_cmp_verified", True),
                             ("account_login_performed", True), ("shown_callback", 1), ("private_token", "canary")]:
            with self.subTest(key=key), self.assertRaises(runner.CheckFailed):
                runner.sdk_evidence({**value, key: altered})

    def test_sample_app_ump_failure_is_not_upgraded_to_publisher_acceptance(self):
        value = {**sdk(), "ump_update_succeeded": False, "ump_consent_status": -1, "ump_error_code": 3,
                 "ump_signals": ump_signals(False)}
        result = runner.sdk_evidence(value)
        self.assertFalse(result["ump_update_succeeded"])
        self.assertFalse(result["publisher_cmp_verified"])
        self.assertFalse(result["product_ad_journey_verified"])
        with self.assertRaises(runner.CheckFailed):
            runner.sdk_evidence({**value, "ump_update_succeeded": True})

    def test_sdk_failure_details_distinguish_callback_state_without_granting_success(self):
        value = sdk_diagnostics("failed")
        self.assertEqual(runner.sdk_diagnostic_evidence(value), value)
        self.assertNotIn("passed", value)
        for kind in ("no_fill", "no_ad_config", "network_error", "timeout", "account_not_approved", "other"):
            for device in ("TRUE", "FALSE", "NOT_OBSERVED", "READ_FAILED"):
                changed = copy.deepcopy(value)
                changed["load"]["error"]["message_kind"] = kind
                changed["request_is_test_device"] = device
                self.assertEqual(runner.sdk_diagnostic_evidence(changed), changed)
        with self.assertRaises(runner.CheckFailed):
            runner.sdk_evidence({**sdk(), "sdk_diagnostics": value})
        response_error = copy.deepcopy(value)
        response_error["load"].update(adapter_count=1, adapter_error_count=1, google_adapter_present=True,
                                     first_adapter_error=value["load"]["error"].copy())
        self.assertEqual(runner.sdk_diagnostic_evidence(response_error), response_error)

    def test_sdk_diagnostics_reject_raw_provider_data_and_impossible_counts(self):
        value = sdk_diagnostics("failed")
        cases = [((), "response_id", "private-canary"), ((), "request_is_test_device", True),
                 ((), "request_is_test_device", []), (("initialization",), "description", "private-canary"),
                 (("initialization",), "ready_count", 2), (("initialization",), "adapter_count", True),
                 (("load",), "credentials", {"token": "private-canary"}), (("load",), "response_id", "private-canary"),
                 (("load",), "adapter_error_count", 1), (("load",), "google_adapter_present", True),
                 (("load",), "response_present", False), (("load", "error"), "raw_message", "private-canary"),
                 (("load", "error"), "domain", "private-canary"), (("load", "error"), "message_kind", "private-canary"),
                 (("load", "error"), "code", True), (("load", "cause"), "present", True)]
        for path, key, altered in cases:
            changed = copy.deepcopy(value)
            target = changed
            for part in path:
                target = target[part]
            target[key] = altered
            with self.subTest(path=path, key=key), self.assertRaises(runner.CheckFailed):
                runner.sdk_diagnostic_evidence(changed)

    def test_unavailable_sdk_diagnostics_stay_unknown_and_do_not_replace_real_callbacks(self):
        value = sdk_diagnostics()
        value["initialization"] = {"observation_status": "read_failed", "adapter_count": -1, "ready_count": -1}
        value["request_is_test_device"] = "READ_FAILED"
        value["load"].update(observation_status="read_failed", response_present=False, response_id_present=False)
        result = runner.sdk_evidence({**sdk(), "sdk_diagnostics": value})
        self.assertEqual(result["sdk_diagnostics"], value)
        self.assertFalse(result["product_ad_journey_verified"])
        self.assertFalse(result["publisher_cmp_verified"])
        with self.assertRaises(runner.CheckFailed):
            runner.sdk_evidence({**sdk(), "shown_callback": False, "sdk_diagnostics": value})
        for key in ("response_present", "google_adapter_present"):
            changed = copy.deepcopy(value)
            changed["load"][key] = True
            with self.assertRaises(runner.CheckFailed):
                runner.sdk_diagnostic_evidence(changed)

    def test_ump_observations_preserve_missing_without_changing_sdk_acceptance(self):
        value = sdk()
        for signal in ("MISSING", "ZERO", "ONE", "INVALID"):
            for allowed in (False, True):
                observed = {**value["ump_signals"], "gdpr_signal_after": signal,
                            "product_consent_policy_allows": allowed}
                result = runner.sdk_evidence({**value, "ump_signals": observed})
                self.assertEqual(result["ump_signals"], observed)
                self.assertFalse(result["product_ad_journey_verified"])
                self.assertFalse(result["publisher_cmp_verified"])
        # Failure to read preference diagnostics must not become a privacy grant
        # or an added demo-SDK eligibility requirement.
        unreadable = {**ump_signals(False), "observation_status": "read_failed"}
        self.assertEqual(runner.sdk_evidence({**value, "ump_signals": unreadable})["ump_signals"], unreadable)
        for code in (-1, 3):  # timeout and actual provider error are both unobserved
            pending = {**value, "ump_update_succeeded": False, "ump_consent_status": -1,
                       "ump_error_code": code, "ump_signals": ump_signals(False)}
            self.assertEqual(runner.sdk_evidence(pending)["ump_signals"]["gdpr_signal_after"], "NOT_OBSERVED")

    def test_ump_signal_schema_rejects_raw_data_and_unsupported_claims(self):
        value = sdk()
        for key, altered in [("raw_tcf", "private-canary"), ("region", "private-canary"),
                             ("gdpr_signal_after", 0), ("gdpr_signal_before", "unset-default-zero"),
                             ("privacy_options_status", "private-canary"), ("can_request_ads", 1),
                             ("product_consent_policy_allows", "true"), ("gpp_signal_recognized", True),
                             ("us_privacy_signal_recognized", True), ("debug_geography_enabled", True),
                             ("production_admission_verified", True), ("observation_status", "assumed")]:
            with self.subTest(key=key), self.assertRaises(runner.CheckFailed):
                runner.sdk_evidence({**value, "ump_signals": {**value["ump_signals"], key: altered}})
        missing = copy.deepcopy(value)
        del missing["ump_signals"]["gdpr_signal_before"]
        with self.assertRaises(runner.CheckFailed):
            runner.sdk_evidence(missing)
        with self.assertRaises(runner.CheckFailed):
            runner.sdk_evidence({**value, "ump_update_succeeded": False})
        for observed_flag in ("can_request_ads", "product_consent_policy_allows"):
            false_claim = {**ump_signals(False), observed_flag: True}
            with self.assertRaises(runner.CheckFailed):
                runner.ump_signal_evidence(false_claim, False)

    def test_private_input_uses_stdin_and_is_not_in_child_environment(self):
        payload = b'{"email":"private-canary","password":"password-canary"}'
        completed = subprocess.CompletedProcess([], 0, stdout=b"ok")
        with patch.dict(os.environ, {"VQ_QA_EMAIL": "private-canary", "VQ_QA_PASSWORD": "password-canary"}), \
                patch.object(runner.subprocess, "run", return_value=completed) as call:
            runner.command(["adb", "shell", "private-input"], payload=payload)
        args, kwargs = call.call_args
        self.assertNotIn("canary", str(args))
        self.assertNotIn("VQ_QA_EMAIL", kwargs["env"])
        self.assertNotIn("VQ_QA_PASSWORD", kwargs["env"])
        self.assertEqual(kwargs["input"], payload)


if __name__ == "__main__":
    unittest.main()
