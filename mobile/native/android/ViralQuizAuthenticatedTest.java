package com.playviralquiz.mobile;

import static org.junit.Assert.assertTrue;
import android.app.Instrumentation;
import android.content.Intent;
import android.graphics.Bitmap;
import android.os.Handler;
import android.os.Looper;
import android.view.PixelCopy;
import android.view.View;
import android.webkit.WebView;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Manual ordinary-account acceptance. No auth/session/entitlement shortcuts. */
@RunWith(AndroidJUnit4.class)
public class ViralQuizAuthenticatedTest {
    private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
    private MainActivity activity;
    private boolean signedOut;
    private boolean handoffReady;
    private String accountEmail;

    private static final class Input {
        String email;
        String password;
        boolean requirePremium;
    }

    private Input consumeInput() {
        File file = new File(instrumentation.getTargetContext().getFilesDir(), "qa-credentials.json");
        try {
            String raw = new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8);
            assertTrue("VQ_QA_INPUT_DELETE", file.delete());
            JSONObject data = new JSONObject(raw);
            Input input = new Input();
            input.email = data.getString("email");
            input.password = data.getString("password");
            assertTrue("VQ_QA_INPUT_SHAPE", data.length() == 3 && data.get("require_premium") instanceof Boolean);
            input.requirePremium = data.getBoolean("require_premium");
            assertTrue("VQ_QA_INPUT_INVALID", input.email.contains("@") && input.email.length() <= 254 &&
                !input.password.isEmpty() && input.password.length() <= 1024);
            return input;
        } catch (Exception ignored) {
            // Never attach parsing/IO exceptions containing private input.
            throw new AssertionError("VQ_QA_INPUT_INVALID");
        } finally {
            file.delete();
        }
    }

    private File checkpointFile() {
        return new File(instrumentation.getTargetContext().getFilesDir(), "qa-auth-checkpoint.json");
    }

    private JSONObject consumeCheckpoint() {
        File file = checkpointFile();
        try {
            JSONObject checkpoint = new JSONObject(new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8));
            assertTrue("VQ_QA_CHECKPOINT_DELETE", file.delete());
            assertTrue("VQ_QA_CHECKPOINT_SHAPE", checkpoint.length() == 4 &&
                checkpoint.get("require_premium") instanceof Boolean && checkpoint.get("receipt") instanceof JSONObject &&
                checkpoint.getString("email").contains("@"));
            assertTrue("VQ_QA_NEW_PROCESS_REQUIRED", checkpoint.getInt("process_id") != android.os.Process.myPid());
            return checkpoint;
        } catch (Exception ignored) {
            throw new AssertionError("VQ_QA_CHECKPOINT_INVALID");
        } finally { file.delete(); }
    }

    private void launch() throws Exception {
        Intent intent = new Intent(instrumentation.getTargetContext(), MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        activity = (MainActivity) instrumentation.startActivitySync(intent);
        eventually("document.documentElement.dataset.localeReady==='true' && !!document.querySelector('#hero-title')", "VQ_QA_APP_LAUNCH");
    }

    private void verifyOrdinaryAccount() throws Exception {
        // Keep the real user response inside the app. The checkpoint contains
        // only the expected email, never a token, password or user metadata.
        perform("(()=>{window.__vqQaOrdinary='pending';call('/auth/v1/user','GET',null,token).then(u=>{" +
            "window.__vqQaOrdinary=u.role==='authenticated'&&!!u.email_confirmed_at&&u.is_anonymous===false&&" +
            "u.app_metadata?.premium_editor!==true&&u.email?.toLowerCase()===" + JSONObject.quote(accountEmail.toLowerCase(Locale.ROOT)) +
            "?'allowed':'rejected';}).catch(()=>{window.__vqQaOrdinary='unexpected'});return true})()", "VQ_QA_USER_READ");
        eventually("window.__vqQaOrdinary==='allowed'", "VQ_QA_NON_ADMIN_ACCOUNT_REQUIRED");
        perform("delete window.__vqQaOrdinary;true", "VQ_QA_USER_READ_CLEANUP");
    }

    private void verifyAgeAndMarketingWithoutSaving() throws Exception {
        eventually("!document.querySelector('#preference-fields').disabled && !document.querySelector('#account-age-fields').hidden", "VQ_QA_PROFILE_READY");
        // Fail closed if a regression tries to save a declaration or consent
        // while this test changes an unsaved control. Real reads pass through.
        perform("(()=>{const original=window.fetch;window.__vqQaProfile={original,writes:0,state:'pending'};" +
            "window.fetch=function(url,options){if(String(url).endsWith('/functions/v1/player-analytics')){" +
            "const action=JSON.parse(options?.body||'{}').action;if(['age_update','profile_update'].includes(action)){" +
            "window.__vqQaProfile.writes++;return Promise.reject(Error('qa_mutation_blocked'));}}return original.apply(this,arguments);};" +
            "profileCall('profile_get').then(r=>{const p=r.profile,q=window.__vqQaProfile,s=document.querySelector('#profile-age-band'),m=document.querySelector('#marketing-opt-in');" +
            "q.before=JSON.stringify(p);q.state=r.ok===true&&p.age_policy_version==='2026-12-12'&&" +
            "[null,'13_17','18_or_over'].includes(p.age_band)&&p.marketing_eligible===(p.age_band==='18_or_over')&&" +
            "s.value===(p.age_band||'')&&m.disabled===(p.age_band!=='18_or_over')&&m.checked===(p.marketing_opt_in===true)&&" +
            "(p.age_band==='18_or_over'||p.marketing_opt_in===false)?'matched':'unexpected';" +
            "}).catch(()=>{window.__vqQaProfile.state='unexpected'});return true})()", "VQ_QA_PROFILE_READ");
        eventually("window.__vqQaProfile.state==='matched'", "VQ_QA_PROFILE_UI_MATCH");
        perform("(()=>{const s=document.querySelector('#profile-age-band'),m=document.querySelector('#marketing-opt-in');" +
            "s.value='13_17';s.dispatchEvent(new Event('change',{bubbles:true}));return m.disabled&&!m.checked})()", "VQ_QA_TEEN_MARKETING_DISABLED");
        perform("(()=>{const s=document.querySelector('#profile-age-band'),m=document.querySelector('#marketing-opt-in');" +
            "s.value='18_or_over';s.dispatchEvent(new Event('change',{bubbles:true}));return !m.disabled&&!m.checked})()", "VQ_QA_ADULT_NO_AUTO_OPTIN");
        perform("(()=>{const s=document.querySelector('#profile-age-band'),m=document.querySelector('#marketing-opt-in');" +
            "s.value='';s.dispatchEvent(new Event('change',{bubbles:true}));return m.disabled&&!m.checked})()", "VQ_QA_UNKNOWN_MARKETING_DISABLED");
        perform("window.__vqQaProfile.state='pending';loadPreferences().then(()=>{" +
            "return profileCall('profile_get').then(r=>{const q=window.__vqQaProfile;q.state=JSON.stringify(r.profile)===q.before&&q.writes===0?'unchanged':'unexpected'});" +
            "}).catch(()=>{window.__vqQaProfile.state='unexpected'});true", "VQ_QA_PROFILE_RELOAD");
        eventually("window.__vqQaProfile.state==='unchanged'", "VQ_QA_PROFILE_NOT_MUTATED");
        perform("window.fetch=window.__vqQaProfile.original;delete window.__vqQaProfile;true", "VQ_QA_PROFILE_GUARD_CLEANUP");
    }

    private void verifyManualRestoreStatus(boolean requirePremium) throws Exception {
        String expected = requirePremium ? "active" : "free";
        try {
            eventually("VQNativeMemberState.read().status==='" + expected + "' && document.body.dataset.nativeMember==='" + expected + "'", "VQ_QA_COLD_MEMBER_PRESENTATION");
        } catch (AssertionError failure) {
            // Export only fixed source-defined tags. These distinguish a
            // stalled startup, an unavailable read and a repaint mismatch;
            // no DOM text, account identity or network response is retained.
            if (!evaluateBoolean("!!window.VQNativeMemberState && typeof VQNativeMemberState.read==='function'"))
                throw new AssertionError("VQ_QA_COLD_MEMBER_CONTROLLER_MISSING");
            if (evaluateBoolean("VQNativeMemberState.read().status==='checking'"))
                throw new AssertionError("VQ_QA_COLD_MEMBER_CHECKING");
            if (evaluateBoolean("VQNativeMemberState.read().status==='unavailable'"))
                throw new AssertionError("VQ_QA_COLD_MEMBER_UNAVAILABLE");
            if (evaluateBoolean("VQNativeMemberState.read().status==='signed-out'"))
                throw new AssertionError("VQ_QA_COLD_MEMBER_SIGNED_OUT");
            if (evaluateBoolean("VQNativeMemberState.read().status==='" + expected + "'"))
                throw new AssertionError("VQ_QA_COLD_MEMBER_BODY_MISMATCH");
            if (evaluateBoolean("VQNativeMemberState.read().status==='free'"))
                throw new AssertionError("VQ_QA_COLD_MEMBER_FREE_UNEXPECTED");
            if (evaluateBoolean("VQNativeMemberState.read().status==='active'"))
                throw new AssertionError("VQ_QA_COLD_MEMBER_ACTIVE_UNEXPECTED");
            throw failure;
        }
        perform("(()=>{const original=window.fetch;window.__vqQaRestore={original,reads:0,outcome:''};" +
            "window.fetch=async function(url,options){const probe=String(url).endsWith('/functions/v1/general-premium-game')&&JSON.parse(options?.body||'{}').action==='list';" +
            "const response=await original.apply(this,arguments);if(probe){const q=window.__vqQaRestore,d=await response.clone().json();q.reads++;" +
            "q.outcome=response.ok&&d.ok===true?'active':response.status===403&&d.ok===false&&d.reason==='entitlement_not_available'?'free':'unexpected';}return response;};" +
            "const box=document.querySelector('#native-membership-settings');if(box)box.open=true;" +
            "const b=document.querySelector('#refresh-membership');b.click();return b.disabled})()", "VQ_QA_RESTORE_CONTROL_START");
        eventually("!document.querySelector('#refresh-membership').disabled && window.__vqQaRestore.reads>0 && " +
            "window.__vqQaRestore.outcome==='" + expected + "' && VQNativeMemberState.read().status==='" + expected + "' && " +
            "document.body.dataset.nativeMember==='" + expected + "' && " +
            "document.querySelector('#native-member-status').hidden===" + (!requirePremium) + "", "VQ_QA_RESTORE_AUTHORITATIVE_STATUS");
        perform("window.fetch=window.__vqQaRestore.original;delete window.__vqQaRestore;true", "VQ_QA_RESTORE_GUARD_CLEANUP");
    }

    private void verifyTrainingClearCancel() throws Exception {
        open("premium-curriculum.html?lang=en");
        eventually("typeof VQTrainingAPI==='object' && VQTrainingAPI.hasSession() && !!document.querySelector('#clear-training')", "VQ_QA_CLEAR_ENTRY");
        eventually("document.querySelectorAll('#training-progress .metric').length===3 || " +
            "document.querySelector('#training-access p')?.textContent===VQLocale.message('training.memberNeeded')", "VQ_QA_CLEAR_PAGE_READY");
        perform("(()=>{const original=window.fetch;window.__vqQaReset={original,writes:0};window.fetch=function(url,options){" +
            "if(String(url).endsWith('/functions/v1/premium-training')&&JSON.parse(options?.body||'{}').action==='reset'){" +
            "window.__vqQaReset.writes++;return Promise.reject(Error('qa_mutation_blocked'));}return original.apply(this,arguments);};" +
            "document.querySelector('#training-data').open=true;document.querySelector('#clear-training').click();return true})()", "VQ_QA_CLEAR_CONFIRM_OPEN");
        eventually("document.querySelectorAll('#training-reset button').length===2", "VQ_QA_CLEAR_CONFIRMATION");
        perform("(()=>{const buttons=document.querySelectorAll('#training-reset button');if(buttons[0].textContent!==VQLocale.message('training.cancel'))return false;" +
            "buttons[0].click();return document.querySelector('#training-reset').children.length===0&&window.__vqQaReset.writes===0&&VQTrainingAPI.hasSession()})()", "VQ_QA_CLEAR_CANCEL_NO_WRITE");
        perform("window.fetch=window.__vqQaReset.original;delete window.__vqQaReset;true", "VQ_QA_CLEAR_GUARD_CLEANUP");
    }

    private boolean evaluateBoolean(String script) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> value = new AtomicReference<>();
        instrumentation.runOnMainSync(() -> activity.getBridge().getWebView().evaluateJavascript(script, result -> {
            value.set(result);
            done.countDown();
        }));
        // This helper is deliberately separate from public smoke's diagnostic
        // helper. Neither the script nor its result may appear in a failure.
        assertTrue("VQ_QA_JS_TIMEOUT", done.await(15, TimeUnit.SECONDS));
        return "true".equals(value.get());
    }

    private void perform(String script, String label) throws Exception {
        assertTrue(label, evaluateBoolean(script));
    }

    private void eventually(String condition, String label) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(30);
        while (System.nanoTime() < deadline) {
            if (evaluateBoolean("Boolean(" + condition + ")")) return;
            Thread.sleep(100);
        }
        throw new AssertionError(label);
    }

    private void open(String page) {
        instrumentation.runOnMainSync(() -> activity.getBridge().getWebView().loadUrl("https://localhost/" + page));
    }

    private File evidence(String name) {
        File directory = new File(activity.getExternalFilesDir(null), "auth-evidence");
        assertTrue("VQ_QA_EVIDENCE_DIRECTORY", directory.isDirectory() || directory.mkdir());
        return new File(directory, name);
    }

    private void capture(String name, String safePage) throws Exception {
        assertTrue("VQ_QA_SCREEN_IDENTITY_GUARD", accountEmail != null && !accountEmail.isEmpty());
        perform("Boolean((" + safePage + ") && !document.querySelector('#user-email,#email,#code,input[type=password]') && " +
            "!document.body.innerText.toLowerCase().includes(" + JSONObject.quote(accountEmail.toLowerCase(Locale.ROOT)) + ") && " +
            "document.documentElement.scrollWidth<=document.documentElement.clientWidth)", "VQ_QA_SAFE_SCREEN");
        CountDownLatch ready = new CountDownLatch(1);
        instrumentation.runOnMainSync(() -> activity.getBridge().getWebView().postVisualStateCallback(
            System.nanoTime(), new WebView.VisualStateCallback() {
                @Override public void onComplete(long requestId) { ready.countDown(); }
            }));
        assertTrue("VQ_QA_VISUAL_READY", ready.await(15, TimeUnit.SECONDS));
        CountDownLatch committed = new CountDownLatch(1);
        instrumentation.runOnMainSync(() -> {
            View decor = activity.getWindow().getDecorView();
            decor.getViewTreeObserver().registerFrameCommitCallback(committed::countDown);
            activity.getBridge().getWebView().invalidate();
            decor.postInvalidateOnAnimation();
        });
        assertTrue("VQ_QA_FRAME_COMMITTED", committed.await(15, TimeUnit.SECONDS));
        CountDownLatch copied = new CountDownLatch(1);
        AtomicReference<Bitmap> pixels = new AtomicReference<>();
        AtomicReference<Integer> result = new AtomicReference<>();
        instrumentation.runOnMainSync(() -> {
            View decor = activity.getWindow().getDecorView();
            Bitmap bitmap = Bitmap.createBitmap(decor.getWidth(), decor.getHeight(), Bitmap.Config.ARGB_8888);
            pixels.set(bitmap);
            PixelCopy.request(activity.getWindow(), bitmap, code -> {
                result.set(code);
                copied.countDown();
            }, new Handler(Looper.getMainLooper()));
        });
        assertTrue("VQ_QA_FRAME_COPIED", copied.await(15, TimeUnit.SECONDS));
        assertTrue("VQ_QA_FRAME_VALID", Integer.valueOf(PixelCopy.SUCCESS).equals(result.get()));
        Bitmap bitmap = pixels.get();
        try (FileOutputStream output = new FileOutputStream(evidence(name))) {
            assertTrue("VQ_QA_PNG_WRITTEN", bitmap.compress(Bitmap.CompressFormat.PNG, 100, output));
        } finally { bitmap.recycle(); }
    }

    private void signOut() throws Exception {
        open("member-login.html?lang=en");
        eventually("!!window.VQNative && !!document.querySelector('#logout')", "VQ_QA_SIGNOUT_PAGE");
        eventually("!document.querySelector('#account').classList.contains('hidden') && !document.querySelector('#logout').disabled", "VQ_QA_SIGNOUT_READY");
        perform("document.querySelector('#logout').click();true", "VQ_QA_SIGNOUT_CLICK");
        eventually("VQNative.session()===null && !document.querySelector('#request').classList.contains('hidden')", "VQ_QA_SIGNOUT");
        signedOut = true;
    }

    private void trainingQuestion(int number, String locale) throws Exception {
        eventually("VQLocale.get()===" + JSONObject.quote(locale) + " && " +
            "document.querySelector('.question-top span')?.textContent===VQLocale.message('training.questionCount',{current:" + number + ",total:5}) && " +
            "!!document.querySelector('.training-question')?.textContent.trim() && " +
            "document.querySelectorAll('#training-options button').length===4 && " +
            "Array.from(document.querySelectorAll('#training-options button')).every(b=>!b.disabled)", "VQ_QA_TRAINING_QUESTION");
    }

    private void openTraining(String page) throws Exception {
        // The same route is reopened for resumption and saved-result checks.
        // Require a fresh document, not a matching DOM from the outgoing page.
        perform("window.__vqQaLeavingTraining=true;true", "VQ_QA_TRAINING_NAVIGATION_MARK");
        open(page);
        eventually("window.__vqQaLeavingTraining!==true && location.pathname==='/premium-curriculum.html' && " +
            "typeof VQTrainingAPI==='object'", "VQ_QA_TRAINING_NAVIGATION");
    }

    private void trainingRound(String locale, boolean ongoing) throws Exception {
        String page = "premium-curriculum.html?lang=" + locale + "&track=logic&unit=logic-ordering";
        String mode = ongoing ? "practice" : "learn";
        String resultKey = ongoing ? "last_practice" : "last_guided";
        String titleKey = ongoing ? "lastOngoing" : "lastGuided";
        String action = ongoing ? ".ongoing-practice button" : ".unit-practice .unit-round button";
        openTraining(page);
        eventually("VQLocale.get()===" + JSONObject.quote(locale) + " && " +
            "document.querySelectorAll('#training-progress .metric').length===3 && " +
            "!!document.querySelector('#training-workspace .course-units li.selected') && " +
            "!!document.querySelector('" + action + "') && !document.querySelector('" + action + "').disabled", "VQ_QA_TRAINING_READY");
        // Keep only opaque learning-session IDs and counters in this private
        // app tab. They establish that a new result was saved after reload;
        // no Auth token, question text or user object is copied or replaced.
        perform("(()=>{sessionStorage.removeItem('vq-qa-training-round');window.__vqQaTrainingCheck='pending';" +
            "VQTrainingAPI.request('overview',{locale:" + JSONObject.quote(locale) + "}).then(r=>{" +
            "const u=r.units?.find(x=>x.id==='logic-ordering');if(r.ok!==true||r.locale!==" + JSONObject.quote(locale) +
            "||!u||!Number.isInteger(r.totals?.completed_sessions))throw Error();" +
            "sessionStorage.setItem('vq-qa-training-round',JSON.stringify({previous:u['" + resultKey + "']?.session_id||null," +
            "completed:r.totals.completed_sessions}));window.__vqQaTrainingCheck='ready';" +
            "}).catch(()=>{window.__vqQaTrainingCheck='unexpected'});return true})()", "VQ_QA_TRAINING_BASELINE_READ");
        eventually("window.__vqQaTrainingCheck==='ready'", "VQ_QA_TRAINING_BASELINE");
        perform("document.querySelector('" + action + "').click();true", "VQ_QA_TRAINING_START");
        int correct = 0;
        for (int number = 1; number <= 5; number++) {
            trainingQuestion(number, locale);
            if (number == 1) {
                eventually("!!document.querySelector('#training-hint-button') && !document.querySelector('#training-hint-button').disabled", "VQ_QA_TRAINING_HINT_READY");
                perform("document.querySelector('#training-hint-button').click();true", "VQ_QA_TRAINING_HINT_CLICK");
                eventually("document.querySelectorAll('#training-hints p').length===1 && " +
                    "!!document.querySelector('#training-hints p').textContent.trim() && " +
                    "Array.from(document.querySelectorAll('#training-options button')).every(b=>!b.disabled)", "VQ_QA_TRAINING_HINT");
            }
            perform("document.querySelector('#training-options button').click();true", "VQ_QA_TRAINING_ANSWER");
            eventually("document.querySelectorAll('#training-options button.correct').length===1 && " +
                "Array.from(document.querySelectorAll('#training-options button')).every(b=>b.disabled) && " +
                "!!document.querySelector('#training-feedback strong') && " +
                "!!document.querySelector('#training-feedback p:not(.small-note)')?.textContent.trim() && " +
                "!!document.querySelector('#training-feedback button')", "VQ_QA_TRAINING_FEEDBACK");
            if (evaluateBoolean("document.querySelector('#training-options button').classList.contains('correct')")) correct++;
            perform("document.querySelector('#training-feedback button').click();true", "VQ_QA_TRAINING_NEXT");
            if (number == 1) {
                trainingQuestion(2, locale);
                perform("(()=>{window.__vqQaTrainingCheck='pending';VQTrainingAPI.request('overview',{locale:" + JSONObject.quote(locale) + "}).then(r=>{" +
                    "const a=r.active_session,s=JSON.parse(sessionStorage.getItem('vq-qa-training-round'));" +
                    "if(r.ok!==true||!s||a?.unit_id!=='logic-ordering'||a.track!=='logic'||a.mode!=='" + mode + "'||" +
                    "a.locale!==" + JSONObject.quote(locale) + "||a.answered_count!==1||a.question_ids?.length!==5||" +
                    "typeof a.id!=='string'||a.id===s.previous)throw Error();s.active=a.id;" +
                    "sessionStorage.setItem('vq-qa-training-round',JSON.stringify(s));window.__vqQaTrainingCheck='recorded';" +
                    "}).catch(()=>{window.__vqQaTrainingCheck='unexpected'});return true})()", "VQ_QA_TRAINING_PROGRESS_READ");
                eventually("window.__vqQaTrainingCheck==='recorded'", "VQ_QA_TRAINING_PROGRESS");
                openTraining(page);
                eventually("document.querySelectorAll('#training-progress .metric').length===3 && " +
                    "document.querySelector('#training-next .recommendation button')?.textContent===VQLocale.message('training.resume')", "VQ_QA_TRAINING_RESUME_READY");
                perform("document.querySelector('#training-next .recommendation button').click();true", "VQ_QA_TRAINING_RESUME_CLICK");
                trainingQuestion(2, locale);
                perform("(()=>{window.__vqQaTrainingCheck='pending';VQTrainingAPI.request('overview',{locale:" + JSONObject.quote(locale) + "}).then(r=>{" +
                    "const a=r.active_session,s=JSON.parse(sessionStorage.getItem('vq-qa-training-round'));" +
                    "window.__vqQaTrainingCheck=r.ok===true&&a?.id===s?.active&&a?.answered_count===1?'resumed':'unexpected';" +
                    "}).catch(()=>{window.__vqQaTrainingCheck='unexpected'});return true})()", "VQ_QA_TRAINING_RESUME_READ");
                eventually("window.__vqQaTrainingCheck==='resumed'", "VQ_QA_TRAINING_RESUMED");
            }
        }
        eventually("document.querySelector('#training-workspace .workspace-heading h2')?.textContent===VQLocale.message('training.roundComplete') && " +
            "Array.from(document.querySelectorAll('.unit-saved-result h4')).some(e=>e.textContent===VQLocale.message('training." + titleKey + "'))", "VQ_QA_TRAINING_COMPLETE");
        openTraining(page);
        eventually("document.querySelectorAll('#training-progress .metric').length===3 && " +
            "Array.from(document.querySelectorAll('.unit-saved-result h4')).some(e=>e.textContent===VQLocale.message('training." + titleKey + "'))", "VQ_QA_TRAINING_SAVED_UI");
        perform("(()=>{window.__vqQaTrainingCheck='pending';VQTrainingAPI.request('overview',{locale:" + JSONObject.quote(locale) + "}).then(r=>{" +
            "const u=r.units?.find(x=>x.id==='logic-ordering'),v=u?.['" + resultKey + "'],s=JSON.parse(sessionStorage.getItem('vq-qa-training-round'));" +
            "window.__vqQaTrainingCheck=r.ok===true&&r.locale===" + JSONObject.quote(locale) + "&&!!s?.active&&v?.session_id===s.active&&" +
            "v.session_id!==s.previous&&v.total===5&&v.correct===" + correct + "&&Number.isFinite(Date.parse(v.completed_at))&&" +
            "r.totals?.completed_sessions>=s.completed+1&&!r.active_session?'saved':'unexpected';" +
            "}).catch(()=>{window.__vqQaTrainingCheck='unexpected'});return true})()", "VQ_QA_TRAINING_SAVED_READ");
        eventually("window.__vqQaTrainingCheck==='saved'", "VQ_QA_TRAINING_SAVED_RESULT");
        perform("sessionStorage.removeItem('vq-qa-training-round');delete window.__vqQaTrainingCheck;true", "VQ_QA_TRAINING_CLEANUP");
    }

    @After public void close() {
        if (activity == null) return;
        try {
            if (!signedOut && !handoffReady) signOut();
        } catch (Exception | AssertionError ignored) {
            // Cleanup is best effort after a failing test. It never changes
            // the test outcome to success; the runner always clears app data.
        } finally {
            accountEmail = null;
            instrumentation.runOnMainSync(() -> activity.finish());
        }
    }

    @Test public void normalLoginFreeRoundAndMembershipRead() throws Exception {
        Input input = consumeInput();
        accountEmail = input.email.trim();
        boolean requirePremium = input.requirePremium;
        launch();
        open("member-login.html?lang=en&next=index.html%3Fquiz%3Dfeatured%26seed%3D20261211%26lang%3Den");
        eventually("!!window.VQNative && !!document.querySelector('.native-password-toggle')", "VQ_QA_PASSWORD_UI");
        perform("VQNative.session()===null", "VQ_QA_FRESH_ACCOUNT_STATE");
        perform("document.querySelector('.native-password-toggle').click();true", "VQ_QA_PASSWORD_MODE");
        eventually("!document.querySelector('#native-password').disabled && document.querySelector('#login-age-fields').hidden && " +
            "!document.querySelector('#login-age-band').required", "VQ_QA_PASSWORD_INPUT");
        try {
            // Ordinary form inputs and its ordinary submit handler. The app
            // itself obtains and stores the real Supabase session after login.
            perform("(()=>{const e=document.querySelector('#email'),p=document.querySelector('#native-password');" +
                "e.value=" + JSONObject.quote(input.email) + ";p.value=" + JSONObject.quote(input.password) + ";" +
                "e.dispatchEvent(new Event('input',{bubbles:true}));p.dispatchEvent(new Event('input',{bubbles:true}));" +
                "document.querySelector('#request').requestSubmit();return true})()", "VQ_QA_LOGIN_SUBMIT");
        } finally { input.email = null; input.password = null; }
        eventually("!document.querySelector('#account').classList.contains('hidden') && " +
            "VQNative.session()!==null && document.querySelector('#native-password').value===''", "VQ_QA_LOGIN");
        verifyOrdinaryAccount();
        perform("document.querySelector('#continue-play').click();true", "VQ_QA_CONTINUE_GAME");

        int score = 0;
        for (int question = 1; question <= 5; question++) {
            eventually("location.pathname==='/index.html' && !!document.querySelector('.game-panel h2') && " +
                "document.querySelector('.game-panel > p.muted').textContent.includes('" + question + "/5') && " +
                "document.querySelectorAll('.answers button').length===4 && " +
                "Array.from(document.querySelectorAll('.answers button')).every(b=>!b.disabled)", "VQ_QA_FREE_QUESTION");
            if (question == 1) capture("free-question-en.png", "location.pathname==='/index.html' && !!document.querySelector('.game-panel')");
            perform("document.querySelector('.answers button').click();true", "VQ_QA_FREE_ANSWER_CLICK");
            eventually("document.querySelectorAll('.answers button.correct').length===1 && " +
                "Array.from(document.querySelectorAll('.answers button')).every(b=>b.disabled) && " +
                "!!document.querySelector('.game-panel p[role=status]') && !!document.querySelector('.game-panel button[onclick=\"next()\"]')", "VQ_QA_FREE_FEEDBACK");
            if (evaluateBoolean("document.querySelector('.answers button').classList.contains('correct')")) score++;
            if (question == 1) {
                perform("Boolean(document.querySelector('.game-panel p.muted strong') && " +
                    "document.querySelector('.game-panel p.muted strong').parentElement.textContent.length>10)", "VQ_QA_FREE_EXPLANATION");
                perform("document.querySelector('.game-panel p[role=status]').scrollIntoView({block:'center'});true", "VQ_QA_FEEDBACK_VIEW");
                capture("free-feedback-en.png", "location.pathname==='/index.html' && !!document.querySelector('.answers button.correct')");
            }
            perform("document.querySelector('.game-panel button[onclick=\"next()\"]').click();true", "VQ_QA_NEXT_QUESTION");
        }
        eventually("!!document.querySelector('.result-panel h1') && document.querySelector('.result-panel h1').textContent==='" + score + "/5'", "VQ_QA_FREE_RESULT");
        perform("document.querySelector('.result-panel').scrollIntoView({block:'start'});true", "VQ_QA_RESULT_VIEW");
        capture("free-result-en.png", "location.pathname==='/index.html' && !!document.querySelector('.result-panel')");

        // Exercise Android Back after the real signed-in game. The compact
        // shell hides its bottom tabs during play, so do not click hidden UI.
        eventually("document.body.dataset.nativeScreen==='game' && document.querySelector('#native-tabbar').getClientRects().length===0", "VQ_QA_GAME_SHELL");
        instrumentation.runOnMainSync(() -> activity.getOnBackPressedDispatcher().onBackPressed());
        eventually("document.body.dataset.nativeScreen==='home' && !!document.querySelector('#hero-daily-play') && " +
            "document.querySelector('#native-tabbar [data-native-tab=home]').getClientRects().length>0 && " +
            "document.querySelector('#native-tabbar [data-native-tab=home]').getAttribute('aria-current')==='page' && " +
            "VQNative.session()!==null", "VQ_QA_GAME_TO_HOME");

        open("premium-curriculum.html?lang=en");
        eventually("typeof VQTrainingAPI==='object' && document.querySelectorAll('.track-card').length===6", "VQ_QA_MEMBER_PAGE");
        // Use the shipped read-only client and the session created by the real
        // login. Only a fixed, non-sensitive outcome returns to the test.
        perform("(()=>{window.__vqQaMembership='pending';VQTrainingAPI.request('overview',{locale:'en'})" +
            ".then(r=>{window.__vqQaMembership=r?.ok===true?'allowed':'unexpected'})" +
            ".catch(e=>{window.__vqQaMembership=e.status===403&&e.message==='entitlement_not_available'?'denied':'unexpected'});return true})()", "VQ_QA_MEMBER_READ");
        eventually("window.__vqQaMembership===" + (requirePremium ? "'allowed'" : "'denied'"), "VQ_QA_MEMBERSHIP_EXPECTATION");
        perform("delete window.__vqQaMembership;true", "VQ_QA_MEMBER_READ_CLEANUP");
        if (requirePremium) {
            eventually("document.querySelectorAll('#training-progress .metric').length===3 && " +
                "!document.querySelector('#training-access p')", "VQ_QA_MEMBER_OVERVIEW");
            open("premium-library.html?lang=en&mode=learn");
            eventually("!document.querySelector('#courses').classList.contains('hidden') && " +
                "document.querySelectorAll('#question button.option').length===4 && !!document.querySelector('#question h3')", "VQ_QA_PREMIUM_QUESTION");
            perform("document.querySelector('#question').scrollIntoView({block:'center'});true", "VQ_QA_PREMIUM_VIEW");
            capture("premium-question-en.png", "location.pathname==='/premium-library.html' && !!document.querySelector('#question h3')");
            for (String locale : new String[]{"en", "zh-CN"}) {
                trainingRound(locale, false);
                trainingRound(locale, true);
            }
        } else {
            eventually("!!document.querySelector('#training-access p') && " +
                "document.querySelector('#training-access p').textContent===VQLocale.message('training.memberNeeded') && " +
                "document.querySelector('#training-status').textContent==='' && " +
                "document.querySelectorAll('#training-access p').length===1 && " +
                "!document.querySelector('#training-access a[href*=\"member-login.html\"]') && " +
                "!!document.querySelector('#training-access a[href*=\"plans.html\"]') && " +
                "document.querySelector('#training-workspace').hidden && !document.querySelector('#training-options')", "VQ_QA_MEMBER_PAYWALL");
            perform("document.querySelector('#training-access').scrollIntoView({block:'center'});true", "VQ_QA_PAYWALL_VIEW");
            capture("member-paywall-en.png", "location.pathname==='/premium-curriculum.html' && !!document.querySelector('#training-access p')");
        }
        JSONObject receipt = new JSONObject();
        receipt.put("normal_password_login", true).put("ordinary_account_verified", true).put("free_questions_completed", 5).put("free_score", score)
            .put("membership_check", requirePremium ? "real_premium_read" : "real_entitlement_denial")
            .put("normal_ui_signed_out", false).put("locale", "en");
        if (requirePremium) {
            receipt.put("training", new JSONObject().put("locales", new JSONArray(new String[]{"en", "zh-CN"}))
                .put("guided_rounds_completed", 2).put("ongoing_rounds_completed", 2).put("questions_answered", 20)
                .put("hints_verified", 4).put("resumes_verified", 4).put("saved_results_verified", 4));
        }
        // The runner must kill the app process between these two selected
        // tests. Only the app's encrypted credential store restores login.
        JSONObject checkpoint = new JSONObject().put("email", accountEmail).put("require_premium", requirePremium)
            .put("process_id", android.os.Process.myPid()).put("receipt", receipt);
        try (FileOutputStream output = new FileOutputStream(checkpointFile())) {
            output.write(checkpoint.toString().getBytes(StandardCharsets.UTF_8));
        }
        handoffReady = true;
    }

    @Test public void coldStartAndRestoreRead() throws Exception {
        JSONObject checkpoint = consumeCheckpoint();
        accountEmail = checkpoint.getString("email");
        boolean requirePremium = checkpoint.getBoolean("require_premium");
        JSONObject receipt = checkpoint.getJSONObject("receipt");
        launch();
        eventually("!!window.VQNative && VQNative.session()!==null", "VQ_QA_COLD_SESSION_RESTORED");
        open("member-login.html?lang=en");
        eventually("!!window.VQNative && !document.querySelector('#account').classList.contains('hidden') && " +
            "VQNative.session()!==null && document.querySelector('#native-password')?.value===''", "VQ_QA_COLD_ACCOUNT_RESTORED");
        verifyOrdinaryAccount();
        verifyAgeAndMarketingWithoutSaving();
        verifyManualRestoreStatus(requirePremium);
        verifyTrainingClearCancel();
        signOut();
        eventually("VQNativeMemberState.read().status==='signed-out' && document.body.dataset.nativeMember==='signed-out'", "VQ_QA_SIGNOUT_PRESENTATION");
        receipt.put("normal_ui_signed_out", signedOut)
            .put("cold_start", new JSONObject().put("different_process", true).put("stored_session_restored", true)
                .put("same_ordinary_account_verified", true).put("membership_presentation_verified", true))
            .put("account_controls", new JSONObject().put("profile_matches_server", true).put("teen_marketing_disabled", true)
                .put("unknown_marketing_disabled", true).put("adult_not_auto_subscribed", true).put("unsaved_profile_unchanged", true)
                .put("age_or_marketing_writes", 0).put("training_clear_confirmation_cancelled", true).put("training_reset_requests", 0))
            .put("manual_restore", new JSONObject().put("control_completed", true).put("post_control_server_read", true)
                .put("presentation_matches_server", true).put("play_receipt_restoration", "not_tested"));
        try (FileOutputStream output = new FileOutputStream(evidence("result.json"))) {
            output.write(receipt.toString().getBytes(StandardCharsets.UTF_8));
        }
    }
}

