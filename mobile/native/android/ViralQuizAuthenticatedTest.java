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

    @After public void close() {
        if (activity == null) return;
        try {
            if (!signedOut) signOut();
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
        Intent intent = new Intent(instrumentation.getTargetContext(), MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        activity = (MainActivity) instrumentation.startActivitySync(intent);
        eventually("document.documentElement.dataset.localeReady==='true' && !!document.querySelector('#hero-title')", "VQ_QA_APP_LAUNCH");
        open("member-login.html?lang=en&next=index.html%3Fquiz%3Dfeatured%26seed%3D20261211%26lang%3Den");
        eventually("!!window.VQNative && !!document.querySelector('.native-password-toggle')", "VQ_QA_PASSWORD_UI");
        perform("VQNative.session()===null", "VQ_QA_FRESH_ACCOUNT_STATE");
        perform("document.querySelector('.native-password-toggle').click();true", "VQ_QA_PASSWORD_MODE");
        eventually("!document.querySelector('#native-password').disabled", "VQ_QA_PASSWORD_INPUT");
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
        // Verify server-managed account metadata through the app's normal
        // authenticated user read. Do not copy any user object or token out.
        perform("(()=>{window.__vqQaOrdinary='pending';call('/auth/v1/user','GET',null,token).then(u=>{" +
            "window.__vqQaOrdinary=u.role==='authenticated'&&!!u.email_confirmed_at&&u.is_anonymous===false&&" +
            "u.app_metadata?.premium_editor!==true?'allowed':'rejected';" +
            "}).catch(()=>{window.__vqQaOrdinary='unexpected'});return true})()", "VQ_QA_USER_READ");
        eventually("window.__vqQaOrdinary==='allowed'", "VQ_QA_NON_ADMIN_ACCOUNT_REQUIRED");
        perform("delete window.__vqQaOrdinary;true", "VQ_QA_USER_READ_CLEANUP");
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
        signOut();
        JSONObject receipt = new JSONObject();
        receipt.put("normal_password_login", true).put("ordinary_account_verified", true).put("free_questions_completed", 5).put("free_score", score)
            .put("membership_check", requirePremium ? "real_premium_read" : "real_entitlement_denial")
            .put("normal_ui_signed_out", signedOut).put("locale", "en");
        try (FileOutputStream output = new FileOutputStream(evidence("result.json"))) {
            output.write(receipt.toString().getBytes(StandardCharsets.UTF_8));
        }
    }
}
