package com.playviralquiz.mobile;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import android.app.Instrumentation;
import android.content.Intent;
import android.graphics.Bitmap;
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
    private Instrumentation instrumentation;
    private MainActivity activity;

    @Before public void launch() {
        instrumentation = InstrumentationRegistry.getInstrumentation();
        Intent intent = new Intent(instrumentation.getTargetContext(), MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        activity = (MainActivity) instrumentation.startActivitySync(intent);
        assertEventually("document.documentElement.dataset.localeReady==='true' && !!document.querySelector('#hero-title')");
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
        assertTrue("WebView did not finish JavaScript evaluation", latch.await(5, TimeUnit.SECONDS));
        return value.get();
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
        instrumentation.waitForIdleSync();
        Bitmap screenshot = instrumentation.getUiAutomation().takeScreenshot();
        assertTrue("Android screenshot unavailable", screenshot != null);
        try (FileOutputStream file = new FileOutputStream(new File(activity.getExternalFilesDir(null), name))) {
            assertTrue(screenshot.compress(Bitmap.CompressFormat.PNG, 100, file));
        }
        screenshot.recycle();
    }

    @Test public void packagedHomepageRendersAllSevenLanguagesWithoutOverflow() throws Exception {
        for (String locale : new String[]{"en", "zh-CN", "es", "pt-BR", "ja", "de", "fr"}) {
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

    @Test public void launcherUsesBundledHttpsOriginAndPreservesBackHandling() throws Exception {
        assertEquals("\"https://localhost\"", evaluate("location.origin"));
        assertEquals("true", evaluate("typeof window.Capacitor==='object'"));
        assertEquals("false", evaluate("!!document.querySelector('script[src*=\"general-live-checkout\"]')"));
        evaluate("window.addEventListener('vq:native-back',function(e){e.preventDefault();document.documentElement.dataset.androidBackTest='handled';},{once:true})");
        instrumentation.runOnMainSync(() -> activity.getOnBackPressedDispatcher().onBackPressed());
        assertEventually("document.documentElement.dataset.androidBackTest==='handled'");
    }
}
