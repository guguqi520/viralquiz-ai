package com.playviralquiz.mobile;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import android.app.Instrumentation;
import android.content.Intent;
import android.graphics.Bitmap;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.view.PixelCopy;
import android.view.View;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.io.File;
import java.io.FileOutputStream;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Runs against the packaged app in Android, with no login, payment or fake entitlement. */
@RunWith(AndroidJUnit4.class)
public class ViralQuizSmokeTest {
    private static final String[] LOCALES = {"en", "zh-CN", "es", "pt-BR", "ja", "de", "fr"};
    private Instrumentation instrumentation;
    private MainActivity activity;

    @Before public void launch() throws Exception {
        instrumentation = InstrumentationRegistry.getInstrumentation();
        Intent intent = new Intent(instrumentation.getTargetContext(), MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        activity = (MainActivity) instrumentation.startActivitySync(intent);
        assertEventually("document.documentElement.dataset.localeReady==='true' && !!document.querySelector('#hero-title')");
        awaitVisualFrame();
    }

    @After public void close() {
        if (activity != null) instrumentation.runOnMainSync(() -> activity.finish());
    }

    private String evaluate(String script) throws Exception {
        CountDownLatch latch = new CountDownLatch(1);
        AtomicReference<String> value = new AtomicReference<>();
        instrumentation.runOnMainSync(() -> activity.getBridge().getWebView().evaluateJavascript(script, result -> {
            value.set(result);
            latch.countDown();
        }));
        // A fresh API37 emulator recorded a six-second first-frame stall. Keep
        // the callback bound finite while allowing the actual cold renderer.
        assertTrue("WebView did not finish JavaScript evaluation: " + script, latch.await(15, TimeUnit.SECONDS));
        return value.get();
    }

    private void awaitVisualFrame() throws Exception {
        CountDownLatch frame = new CountDownLatch(1);
        instrumentation.runOnMainSync(() -> activity.getBridge().getWebView().postVisualStateCallback(
            System.nanoTime(), new WebView.VisualStateCallback() {
                @Override public void onComplete(long requestId) { frame.countDown(); }
            }
        ));
        assertTrue("WebView did not render the requested visual state", frame.await(15, TimeUnit.SECONDS));
        instrumentation.waitForIdleSync();
    }

    private void assertEventually(String condition) {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
        Throwable last = null;
        while (System.nanoTime() < deadline) {
            try {
                if ("true".equals(evaluate("Boolean(" + condition + ")"))) return;
                Thread.sleep(100);
            } catch (Exception e) { last = e; }
        }
        throw new AssertionError("Packaged app condition failed: " + condition, last);
    }

    private void capture(String name) throws Exception {
        awaitVisualFrame();
        // A WebView visual-state callback means "ready for the next draw", not
        // "presented on the display". Wait for a submitted hardware frame, then
        // copy that Window buffer as recommended by the Android PixelCopy API.
        CountDownLatch committed = new CountDownLatch(1);
        instrumentation.runOnMainSync(() -> {
            View decor = activity.getWindow().getDecorView();
            if (Build.VERSION.SDK_INT >= 29) {
                decor.getViewTreeObserver().registerFrameCommitCallback(committed::countDown);
                activity.getBridge().getWebView().invalidate();
                decor.postInvalidateOnAnimation();
            } else {
                decor.postOnAnimation(() -> decor.postOnAnimation(committed::countDown));
            }
        });
        assertTrue("Android did not commit the requested page frame", committed.await(15, TimeUnit.SECONDS));
        CountDownLatch copied = new CountDownLatch(1);
        AtomicReference<Bitmap> pixels = new AtomicReference<>();
        AtomicReference<Integer> copyResult = new AtomicReference<>();
        instrumentation.runOnMainSync(() -> {
            View decor = activity.getWindow().getDecorView();
            Bitmap bitmap = Bitmap.createBitmap(decor.getWidth(), decor.getHeight(), Bitmap.Config.ARGB_8888);
            pixels.set(bitmap);
            PixelCopy.request(activity.getWindow(), bitmap, result -> {
                copyResult.set(result);
                copied.countDown();
            }, new Handler(Looper.getMainLooper()));
        });
        assertTrue("Android did not finish copying the page frame", copied.await(15, TimeUnit.SECONDS));
        assertEquals(Integer.valueOf(PixelCopy.SUCCESS), copyResult.get());
        Bitmap screenshot = pixels.get();
        try (FileOutputStream file = new FileOutputStream(new File(activity.getExternalFilesDir(null), name))) {
            assertTrue(screenshot.compress(Bitmap.CompressFormat.PNG, 100, file));
        }
        screenshot.recycle();
        if ("home-en.png".equals(name)) {
            // One whole-display image additionally records the real system-bar
            // appearance; the 35 page images above come from committed buffers.
            Thread.sleep(250);
            Bitmap device = instrumentation.getUiAutomation().takeScreenshot();
            assertTrue("Android system-bar screenshot unavailable", device != null);
            try (FileOutputStream file = new FileOutputStream(new File(activity.getExternalFilesDir(null), "system-bars-en.png"))) {
                assertTrue(device.compress(Bitmap.CompressFormat.PNG, 100, file));
            }
            device.recycle();
        }
    }

    private void openPage(String page, String locale, String ready) throws Exception {
        instrumentation.runOnMainSync(() -> activity.getBridge().getWebView().loadUrl(
            "https://localhost/" + page + "?lang=" + locale
        ));
        assertEventually("location.pathname==='/" + page + "'" +
            " && new URLSearchParams(location.search).get('lang')==='" + locale + "'" +
            " && document.documentElement.dataset.localeReady==='true'" +
            " && document.documentElement.lang==='" + locale + "'" +
            " && typeof window.VQNative==='object'" +
            " && !!document.querySelector('h1') && document.querySelector('h1').textContent.trim().length>0" +
            " && (" + ready + ")");
        assertEquals("\"https://localhost\"", evaluate("location.origin"));
        assertEquals("true", evaluate("VQNative.session()===null"));
        assertEquals("true", evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"));
        awaitVisualFrame();
    }

    @Test public void packagedHomepageRendersAllSevenLanguagesWithoutOverflow() throws Exception {
        for (String locale : LOCALES) {
            assertEquals("true", evaluate("(function(){var select=document.querySelector('select[data-locale-selector]');" +
                "if(!select)return false;select.value='" + locale + "';" +
                "setTimeout(function(){select.dispatchEvent(new Event('change',{bubbles:true}));},0);return true;})()"));
            // The selector updates document.lang before reloading. Wait for the
            // newly requested URL and fully localized page before capturing it.
            assertEventually("new URLSearchParams(location.search).get('lang')==='" + locale + "'" +
                " && document.documentElement.dataset.localeReady==='true'" +
                " && document.documentElement.lang==='" + locale + "'" +
                " && !!document.querySelector('#hero-title')" +
                " && document.querySelector('#hero-title').textContent.trim().length>0");
            assertEquals("true", evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"));
            assertEquals("false", evaluate("!!document.querySelector('.money-cta')"));
            capture("home-" + locale + ".png");
        }
    }

    @Test public void packagedAccountDeletionAndPlansRenderAllSevenLanguages() throws Exception {
        for (String locale : LOCALES) {
            openPage("member-login.html", locale,
                "!!document.querySelector('#email') && !!document.querySelector('.native-password-toggle')");
            assertEquals("\"email\"", evaluate("document.querySelector('#email').type"));
            assertEquals("true", evaluate("document.querySelector('#request').getClientRects().length>0"));
            capture("signin-" + locale + ".png");

            // Show the ordinary password form without entering or submitting
            // any account information, creating a session or requesting email.
            evaluate("document.querySelector('.native-password-toggle').click();true");
            assertEventually("!document.querySelector('.native-password-panel').hidden");
            assertEquals("\"password\"", evaluate("document.querySelector('#native-password').type"));
            assertEquals("true", evaluate("document.querySelector('#send').getClientRects().length===0"));
            assertEquals("true", evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"));
            capture("signin-password-" + locale + ".png");

            openPage("account-deletion.html", locale,
                "!!document.querySelector('[data-account-deletion-mail]')");
            assertEquals("true", evaluate("document.querySelector('[data-account-deletion-mail]').href.startsWith('mailto:viralquizai@gmail.com?subject=')"));
            capture("delete-account-" + locale + ".png");

            openPage("plans.html", locale,
                "!!document.querySelector('#native-billing-status') && " +
                "document.querySelector('#native-billing-status').textContent===VQNative.message('signIn')");
            assertEquals("true", evaluate("!!VQNative.plugin"));
            assertEquals("0", evaluate("document.querySelectorAll('#native-products button').length"));
            capture("plans-" + locale + ".png");
        }
    }

    @Test public void launcherUsesBundledHttpsOriginAndPreservesBackHandling() throws Exception {
        assertEquals("\"https://localhost\"", evaluate("location.origin"));
        assertEquals("true", evaluate("typeof window.Capacitor==='object'"));
        assertEquals("false", evaluate("!!document.querySelector('script[src*=\"general-live-checkout\"]')"));
        AtomicReference<Boolean> alternatePortBlocked = new AtomicReference<>();
        AtomicReference<Boolean> webCheckoutBlocked = new AtomicReference<>();
        AtomicReference<Boolean> darkStatusIcons = new AtomicReference<>();
        instrumentation.runOnMainSync(() -> {
            WebView view = activity.getBridge().getWebView();
            alternatePortBlocked.set(view.getWebViewClient().shouldOverrideUrlLoading(view, "https://localhost:8443/"));
            webCheckoutBlocked.set(view.getWebViewClient().shouldOverrideUrlLoading(view, "https://checkout.stripe.com/"));
            darkStatusIcons.set(WindowCompat.getInsetsController(activity.getWindow(), activity.getWindow().getDecorView()).isAppearanceLightStatusBars());
        });
        assertEquals(Boolean.TRUE, alternatePortBlocked.get());
        assertEquals(Boolean.TRUE, webCheckoutBlocked.get());
        assertEquals("The dark app background needs light status-bar icons", Boolean.FALSE, darkStatusIcons.get());
        evaluate("window.addEventListener('vq:native-back',function(e){e.preventDefault();document.documentElement.dataset.androidBackTest='handled';},{once:true})");
        instrumentation.runOnMainSync(() -> activity.getOnBackPressedDispatcher().onBackPressed());
        assertEventually("document.documentElement.dataset.androidBackTest==='handled'");
    }
}
