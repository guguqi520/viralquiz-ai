package com.playviralquiz.mobile;

import static org.junit.Assert.assertTrue;
import android.app.Instrumentation;
import android.content.Intent;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;
import org.json.JSONTokener;
import org.junit.After;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Protected manual lane: real password login and real server rights, no fixtures. */
@RunWith(AndroidJUnit4.class)
public final class ViralQuizAdPrivacyTest {
    // Match the app resolver: Android's injected bridge exposes Plugins,
    // while a bundled Capacitor JS client may also expose registerPlugin.
    private static final String ADS_PLUGIN_JS =
        "(Capacitor.registerPlugin?.('ViralQuizAds')||Capacitor.Plugins?.ViralQuizAds)";
    private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
    private MainActivity activity;
    private String email;
    private boolean handoff;
    private boolean signedOut;

    private JSONObject consume(String name) {
        File file = new File(instrumentation.getTargetContext().getFilesDir(), name);
        try {
            assertTrue("VQ_AD_QA_INPUT_SIZE", file.length() > 0 && file.length() <= 4096);
            JSONObject value = new JSONObject(new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8));
            assertTrue("VQ_AD_QA_INPUT_DELETE", file.delete());
            return value;
        } catch (Exception ignored) { throw new AssertionError("VQ_AD_QA_PRIVATE_INPUT"); }
        finally { file.delete(); }
    }

    private String evaluateValue(String script) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        instrumentation.runOnMainSync(() -> activity.getBridge().getWebView().evaluateJavascript(script, value -> {
            result.set(value); done.countDown();
        }));
        assertTrue("VQ_AD_QA_SCRIPT_TIMEOUT", done.await(10, TimeUnit.SECONDS));
        return result.get();
    }

    private boolean evaluate(String script) throws Exception { return "true".equals(evaluateValue(script)); }

    private void perform(String script, String tag) throws Exception { assertTrue(tag, evaluate(script)); }

    private void eventually(String condition, String tag) throws Exception {
        long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(45);
        while (System.nanoTime() < end) {
            if (evaluate("Boolean(" + condition + ")")) return;
            Thread.sleep(150);
        }
        throw new AssertionError(tag);
    }

    private void launch() throws Exception {
        assertTrue("VQ_AD_QA_BUILD_MODE", BuildConfig.DEBUG && BuildConfig.VQ_ADS_ENABLED
            && "test".equals(BuildConfig.VQ_ADS_MODE) && !BuildConfig.VQ_PRODUCTION_PURCHASES
            && !BuildConfig.VQ_LICENSE_TEST_PURCHASES
            && "ca-app-pub-3940256099942544/1033173712".equals(BuildConfig.VQ_ADMOB_INTERSTITIAL_ID));
        Intent intent = new Intent(instrumentation.getTargetContext(), MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        activity = (MainActivity) instrumentation.startActivitySync(intent);
        eventually("document.documentElement.dataset.localeReady==='true' && !!document.querySelector('#hero-title') && !!window.VQNativeAds", "VQ_AD_QA_HOME_READY");
    }

    private void open(String page) throws Exception {
        perform("window.__vqAdQaLeaving=true;true", "VQ_AD_QA_NAV_MARK");
        instrumentation.runOnMainSync(() -> activity.getBridge().getWebView().loadUrl("https://localhost/" + page));
        eventually("window.__vqAdQaLeaving!==true && document.documentElement.dataset.localeReady==='true'", "VQ_AD_QA_NAV_READY");
    }

    private void ordinaryIdentity() throws Exception {
        perform("(()=>{window.__vqAdQaIdentity='pending';call('/auth/v1/user','GET',null,token).then(u=>{" +
            "window.__vqAdQaIdentity=u.role==='authenticated'&&!!u.email_confirmed_at&&u.is_anonymous===false&&" +
            "u.app_metadata?.premium_editor!==true&&u.email?.toLowerCase()===" + JSONObject.quote(email.toLowerCase(Locale.ROOT)) +
            "?'matched':'unexpected';}).catch(()=>{window.__vqAdQaIdentity='unexpected'});return true})()", "VQ_AD_QA_IDENTITY_READ");
        eventually("window.__vqAdQaIdentity==='matched'", "VQ_AD_QA_ORDINARY_ACCOUNT");
    }

    private void login(JSONObject input) throws Exception {
        assertTrue("VQ_AD_QA_INPUT_SHAPE", input.length() == 2 && input.get("email") instanceof String && input.get("password") instanceof String);
        email = input.getString("email").trim();
        String password = input.getString("password");
        assertTrue("VQ_AD_QA_INPUT_INVALID", email.contains("@") && email.length() <= 254 && !password.isEmpty() && password.length() <= 1024);
        open("member-login.html?lang=en&next=index.html%3Flang%3Den");
        eventually("!!window.VQNative && !!document.querySelector('.native-password-toggle')", "VQ_AD_QA_LOGIN_UI");
        perform("VQNative.session()===null", "VQ_AD_QA_FRESH_LOGIN");
        perform("document.querySelector('.native-password-toggle').click();true", "VQ_AD_QA_PASSWORD_MODE");
        eventually("!document.querySelector('#native-password').disabled && document.querySelector('#login-age-fields').hidden", "VQ_AD_QA_PASSWORD_READY");
        try {
            perform("(()=>{const e=document.querySelector('#email'),p=document.querySelector('#native-password');" +
                "e.value=" + JSONObject.quote(email) + ";p.value=" + JSONObject.quote(password) + ";" +
                "e.dispatchEvent(new Event('input',{bubbles:true}));p.dispatchEvent(new Event('input',{bubbles:true}));" +
                "document.querySelector('#request').requestSubmit();return true})()", "VQ_AD_QA_LOGIN_SUBMIT");
        } finally { password = null; input.remove("password"); input.remove("email"); }
        eventually("!document.querySelector('#account').classList.contains('hidden') && VQNative.session()!==null && " +
            "document.querySelector('#native-password').value===''") ;
        ordinaryIdentity();
    }

    private void eventually(String condition) throws Exception { eventually(condition, "VQ_AD_QA_LOGIN_COMPLETE"); }

    private String verifyRights(String phase) throws Exception {
        try {
            // androidTest observation only. Forward the original fetch arguments
            // and original Response unchanged; never inject rights or retry them.
            perform("""
                (()=>{
                  window.__vqAdQaRights='pending';
                  const reasons=new Set(['permanent_monthly','permanent_annual','permanent_purchase','three_day',
                    'active_membership','none','entitlement_unavailable','authentication_unavailable',
                    'login_required','verified_account_required','invalid_origin','invalid_request']);
                  const inspect=e=>{
                    const now=Date.now(),present=e!==null&&typeof e==='object'&&!Array.isArray(e),valid=VQAdPolicy.valid(e,now);
                    const at=Date.parse(e?.checkedAt||'');
                    const bool=v=>typeof v==='boolean'?v:null;
                    return {read_state:e==null?'null':present?'object':'other',ok:bool(e?.ok),verified:bool(e?.verified),
                      environment:['production','test'].includes(e?.environment)?e.environment:'unknown',
                      reason:reasons.has(e?.reason)?e.reason:'unknown',is_ad_free:bool(e?.isAdFree),
                      active_membership:bool(e?.activeMembership),checked_at_fresh:Number.isFinite(at)&&at<=now+30000&&now-at<=VQAdPolicy.LIMITS.freshMs,
                      policy_valid:valid,classification:e==null?'unknown':!valid?'invalid':
                        e.environment==='production'?(e.isAdFree?'production_ad_free':'production_free'):(e.isAdFree?'test_ad_free':'test_free')};
                  };
                  const context=()=>({page_visible:document.visibilityState==='visible',browser_online:navigator.onLine===true,
                    session_present:VQNative.session()!==null,player_identity_scope_present:!!window.VQPlayer?.identityScope,
                    controller_busy:VQNative.controller.isBusy()===true,
                    privacy_control_unhidden:document.querySelector('#native-ad-privacy')?.hidden===false});
                  const d={scope:'member_entitlement_observation_only',phase:__PHASE__,refresh_outcome:'pending',
                    decision:inspect(null),final_read:inspect(null),decision_context:context(),final_context:context(),
                    transport:'not_observed',request_count:'none',response_body:'not_observed',response:inspect(null)};
                  let closed=false,count=0,responseGeneration=0;
                  const original=window.fetch;
                  const observer=function(input,options){
                    const match=input==='https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing'&&
                      options?.method==='POST'&&options.body==='{"action":"ad_entitlement"}';
                    if(match&&!closed){count++;d.request_count=count===1?'one':'multiple';}
                    const pending=original.apply(this,arguments);
                    if(match)void pending.then(response=>{
                      if(closed)return;
                      const generation=++responseGeneration;
                      d.response=inspect(null);d.response_body='not_observed';
                      d.transport=response.status>=200&&response.status<300?'http_success':
                        [401,403].includes(response.status)?'http_auth_rejected':
                        [400,422].includes(response.status)?'http_request_rejected':
                        response.status>=500&&response.status<600?'http_server_failure':'http_other';
                      const unreadable=()=>{if(!closed&&generation===responseGeneration)d.response_body='unreadable';};
                      try {void response.clone().text().then(text=>{
                        if(closed||generation!==responseGeneration)return;
                        if(text.length>32768){unreadable();return;}
                        d.response=inspect(JSON.parse(text));d.response_body='parsed';
                      }).catch(unreadable);}catch(ignored){unreadable();}
                    },()=>{if(!closed){responseGeneration++;d.transport='network_or_abort';
                      d.response_body='not_observed';d.response=inspect(null);}}).catch(()=>{});
                    return pending;
                  };
                  const restore=()=>{closed=true;if(window.fetch===observer)window.fetch=original;};
                  window.__vqAdQaDiagnosticFinish=()=>{restore();d.final_read=inspect(VQNativeAds.read());
                    d.final_context=context();return JSON.stringify(d);};
                  window.fetch=observer;
                  VQNativeAds.refresh().then(()=>{const e=VQNativeAds.read();d.decision=inspect(e);
                    d.decision_context=context();d.refresh_outcome='resolved';
                    window.__vqAdQaRights=VQAdPolicy.valid(e)&&e.isAdFree===true&&e.environment==='production'?'protected':'unexpected';
                  }).catch(()=>{d.refresh_outcome='rejected';d.decision=inspect(VQNativeAds.read());
                    d.decision_context=context();window.__vqAdQaRights='unexpected';}).finally(restore);
                  return true;
                })()
                """.replace("__PHASE__", JSONObject.quote(phase)), "VQ_AD_QA_RIGHTS_READ");
            eventually("window.__vqAdQaRights==='protected'", "VQ_AD_QA_REAL_AD_FREE_REQUIRED");
            for (String reason : new String[]{"active_membership", "three_day", "permanent_monthly", "permanent_annual", "permanent_purchase"})
                if (evaluate("VQNativeAds.read().reason===" + JSONObject.quote(reason))) return reason;
            throw new AssertionError("VQ_AD_QA_RIGHTS_REASON");
        } finally {
            try {
                Object encoded = new JSONTokener(evaluateValue("window.__vqAdQaDiagnosticFinish?.()")).nextValue();
                if (encoded instanceof String) writeEvidence("rights-diagnostic.json", new JSONObject((String) encoded));
            } catch (Exception | AssertionError ignored) { /* Optional evidence never changes the rights assertion. */ }
        }
    }

    private void blockedNativeCalls() throws Exception {
        perform("(()=>{window.__vqAdQaBlocked='pending';const p=" + ADS_PLUGIN_JS + ",e=VQNativeAds.read();" +
            "(async()=>{for(const method of ['requestConsent','loadInterstitial','showInterstitial']){" +
            "const r=await p[method]({entitlement:e,placement:'between_rounds',roundCompleted:true});" +
            "if(r.state!=='skipped'||r.reason!=='entitlement_unverified_or_ad_free')throw Error();}" +
            "const r=await p.readiness();window.__vqAdQaBlocked=r.state==='not_initialized'&&r.consentReady===false&&r.interstitialReady===false?'blocked':'unexpected';" +
            "})().catch(()=>{window.__vqAdQaBlocked='unexpected'});return true})()", "VQ_AD_QA_NATIVE_GUARDS_START");
        eventually("window.__vqAdQaBlocked==='blocked'", "VQ_AD_QA_NATIVE_GUARDS");
        perform("!document.querySelector('.vq-ad-offer')", "VQ_AD_QA_NO_SALES_OFFER");
    }

    private void privacyEntry() throws Exception {
        eventually("!!document.querySelector('#native-ad-privacy') && !document.querySelector('#native-ad-privacy').hidden && !VQNative.controller.isBusy()", "VQ_AD_QA_PRIVACY_ENTRY");
        // Invoke the same public handler used by this visible account control.
        // Keep the provider response in the app; export only the fixed outcome.
        perform("(()=>{window.__vqAdQaPrivacy='pending';VQNativeAds.privacy().then(r=>{" +
            "window.__vqAdQaPrivacy=r?.state==='skipped'&&r.reason==='not_required'?'not_required':'unexpected';" +
            "}).catch(()=>{window.__vqAdQaPrivacy='unexpected'});return true})()", "VQ_AD_QA_PRIVACY_START");
        // This rollout uses TFUA=true. A synthetic adult/consent response must
        // not be substituted to make a privacy form appear during this test.
        eventually("window.__vqAdQaPrivacy==='not_required'", "VQ_AD_QA_UMP_PRIVACY_RESPONSE");
        blockedNativeCalls();
    }

    private void writeEvidence(String name, JSONObject value) throws Exception {
        File directory = new File(activity.getExternalFilesDir(null), "ad-privacy-evidence");
        assertTrue("VQ_AD_QA_EVIDENCE_DIR", directory.isDirectory() || directory.mkdir());
        Files.write(new File(directory, name).toPath(), value.toString().getBytes(StandardCharsets.UTF_8));
    }

    private JSONObject receipt(String phase, String reason) throws Exception {
        return new JSONObject().put("phase", phase).put("ordinary_account_verified", true)
            .put("real_ad_free_entitlement", true).put("entitlement_environment", "production")
            .put("entitlement_reason", reason).put("native_ad_calls_suppressed", true)
            .put("no_sales_offer", true).put("privacy_entry_available", true)
            .put("ump_privacy_outcome", "not_required").put("gma_not_initialized", true)
            .put("privacy_form_displayed", false).put("production_ads_enabled", false)
            .put("new_purchase_tested", false).put("second_account_tested", false);
    }

    private void signOut() throws Exception {
        open("member-login.html?lang=en");
        eventually("!!window.VQNative && !document.querySelector('#account').classList.contains('hidden') && !document.querySelector('#logout').disabled", "VQ_AD_QA_SIGNOUT_READY");
        perform("document.querySelector('#logout').click();true", "VQ_AD_QA_SIGNOUT_CLICK");
        eventually("VQNative.session()===null && !document.querySelector('#request').classList.contains('hidden')", "VQ_AD_QA_SIGNOUT");
        signedOut = true;
    }

    @Test public void memberFirstSessionPrivacy() throws Exception {
        JSONObject input = consume("qa-ad-credentials.json");
        launch(); login(input);
        String reason = verifyRights("first_session");
        perform("(()=>{window.__vqAdQaFirst=false;" + ADS_PLUGIN_JS + ".readiness().then(r=>{window.__vqAdQaFirst=r.firstSession===true});return true})()", "VQ_AD_QA_FIRST_READ");
        eventually("window.__vqAdQaFirst===true", "VQ_AD_QA_FIRST_SESSION");
        blockedNativeCalls(); privacyEntry();
        writeEvidence("first.json", receipt("first_session", reason).put("first_session_verified", true));
        JSONObject checkpoint = new JSONObject().put("pid", android.os.Process.myPid()).put("email", email);
        Files.write(new File(activity.getFilesDir(), "qa-ad-checkpoint.json").toPath(), checkpoint.toString().getBytes(StandardCharsets.UTF_8));
        handoff = true;
    }

    @Test public void memberColdStartAndSignout() throws Exception {
        JSONObject checkpoint = consume("qa-ad-checkpoint.json");
        assertTrue("VQ_AD_QA_CHECKPOINT_SHAPE", checkpoint.length() == 2 && checkpoint.get("pid") instanceof Integer && checkpoint.get("email") instanceof String);
        assertTrue("VQ_AD_QA_DIFFERENT_PROCESS", checkpoint.getInt("pid") != android.os.Process.myPid());
        email = checkpoint.getString("email");
        launch(); open("member-login.html?lang=en");
        eventually("!!window.VQNative && VQNative.session()!==null && !document.querySelector('#account').classList.contains('hidden')", "VQ_AD_QA_SESSION_RESTORED");
        ordinaryIdentity(); String reason = verifyRights("cold_start");
        perform("(()=>{window.__vqAdQaLater=false;" + ADS_PLUGIN_JS + ".readiness().then(r=>{window.__vqAdQaLater=r.firstSession===false});return true})()", "VQ_AD_QA_LATER_READ");
        eventually("window.__vqAdQaLater===true", "VQ_AD_QA_LATER_SESSION");
        blockedNativeCalls(); privacyEntry(); signOut();
        perform("(()=>{window.__vqAdQaOut='pending';VQNativeAds.refresh().then(()=>{" +
            "window.__vqAdQaOut=VQNativeAds.read()===null?'unknown':'unexpected'});return true})()", "VQ_AD_QA_SIGNED_OUT_READ");
        eventually("window.__vqAdQaOut==='unknown'", "VQ_AD_QA_SIGNED_OUT_UNKNOWN");
        blockedNativeCalls();
        writeEvidence("cold.json", receipt("cold_start", reason).put("different_process", true)
            .put("same_account_restored", true).put("normal_ui_signed_out", true).put("signed_out_unknown_suppressed", true));
    }

    @After public void close() {
        if (activity == null) return;
        try { if (!handoff && !signedOut && email != null) signOut(); }
        catch (Exception | AssertionError ignored) { /* Runner clears app data after any failure. */ }
        finally { email = null; instrumentation.runOnMainSync(() -> activity.finish()); }
    }
}
