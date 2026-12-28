package com.playviralquiz.mobile;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import android.app.Instrumentation;
import android.app.LocaleManager;
import android.app.UiModeManager;
import android.content.Intent;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Resources;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Rect;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.LocaleList;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.PixelCopy;
import android.view.View;
import android.view.ViewGroup;
import android.view.inspector.WindowInspector;
import android.webkit.WebView;
import android.widget.ListView;
import android.widget.TextView;
import android.util.TypedValue;
import com.getcapacitor.JSObject;
import com.google.android.gms.tasks.Task;
import com.google.android.gms.tasks.TaskCompletionSource;
import com.google.android.play.core.appupdate.testing.FakeAppUpdateManager;
import com.google.android.play.core.install.model.AppUpdateType;
import androidx.core.graphics.ColorUtils;
import androidx.core.view.WindowCompat;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;
import java.io.File;
import java.io.FileOutputStream;
import java.security.KeyStore;
import java.util.UUID;
import java.util.Locale;
import java.util.Scanner;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.json.JSONArray;
import org.json.JSONObject;

/** Runs against the packaged app in Android, without login, payments or member access.
 * Member-shell status and explicitly marked public-game prerequisites are
 * synthetic UI fixtures, not live Play provider or entitlement acceptance. */
@RunWith(AndroidJUnit4.class)
public class ViralQuizSmokeTest {
    private static final String[] LOCALES = {"en", "zh-CN", "zh-TW", "es", "pt-BR", "ja", "de", "fr", "id", "ko"};
    private Instrumentation instrumentation;
    private MainActivity activity;

    /** Real Android Keystore tests use an isolated store, never app credentials. */
    private final class SessionFixture implements AutoCloseable {
        final Context context = instrumentation.getTargetContext();
        final String name = "vq_session_test_" + UUID.randomUUID().toString();
        final String alias = "com.playviralquiz.mobile.test.session." + UUID.randomUUID().toString();
        final SharedPreferences preferences = context.getSharedPreferences(name, Context.MODE_PRIVATE);
        ViralQuizSessionStore fresh() { return new ViralQuizSessionStore(context, name, alias); }
        @Override public void close() throws Exception {
            preferences.edit().clear().commit();
            context.deleteSharedPreferences(name);
            KeyStore keys = KeyStore.getInstance("AndroidKeyStore");
            keys.load(null);
            if (keys.containsAlias(alias)) keys.deleteEntry(alias);
        }
    }

    @Test public void encryptedSessionSurvivesFreshStoreAndRotatesCiphertext() throws Exception {
        try (SessionFixture fixture = new SessionFixture()) {
            ViralQuizSessionStore store = fixture.fresh();
            ViralQuizSessionStore.Snapshot empty = store.load();
            assertTrue(empty.session == null);
            String token = "e30.eyJzdWIiOiJzdG9yZS10ZXN0In0.c2lnbmF0dXJl";
            String refresh = "synthetic-store-refresh-0000000001";
            String saved = store.save(token, refresh, empty.revision);
            String first = fixture.preferences.getString(ViralQuizSessionStore.RECORD_KEY, "");
            assertTrue("The preferences record must be encrypted", first.startsWith("v1."));
            assertTrue("Tokens must not appear in preferences", !fixture.preferences.getAll().toString().contains(token));
            assertTrue("Refresh tokens must not appear in preferences", !fixture.preferences.getAll().toString().contains(refresh));
            ViralQuizSessionStore.Snapshot restored = fixture.fresh().load();
            assertEquals(saved, restored.revision);
            assertEquals(token, restored.session.token);
            assertEquals(refresh, restored.session.refresh);
            String rotated = fixture.fresh().save(token, refresh, restored.revision);
            String second = fixture.preferences.getString(ViralQuizSessionStore.RECORD_KEY, "");
            assertTrue("Repeated writes require a fresh IV", !first.split("\\.")[1].equals(second.split("\\.")[1]));
            assertTrue("Repeated writes must not reuse ciphertext", !first.equals(second));
            assertTrue("Rotation must advance the durable revision", !saved.equals(rotated));
            assertEquals(rotated, fixture.fresh().load().revision);
        }
    }

    @Test public void encryptedSessionRejectsStaleSaveAndStaleConditionalLogout() throws Exception {
        try (SessionFixture fixture = new SessionFixture()) {
            ViralQuizSessionStore oldView = fixture.fresh(), newView = fixture.fresh();
            String token = "e30.eyJzdWIiOiJzdG9yZS1jYXMifQ.c2lnbmF0dXJl";
            String first = oldView.save(token, "synthetic-store-refresh-first", oldView.load().revision);
            String newer = newView.save(token, "synthetic-store-refresh-second", first);
            try {
                oldView.clear(first);
                throw new AssertionError("An old invalid-refresh callback cleared a newer session");
            } catch (ViralQuizSessionStore.StoreException expected) {
                assertEquals("session_conflict", expected.code);
            }
            assertEquals("synthetic-store-refresh-second", fixture.fresh().load().session.refresh);
            String loggedOut = newView.clear();
            assertTrue("Logout must advance the durable revision", !newer.equals(loggedOut));
            assertTrue("Logout must remove ciphertext", !fixture.preferences.contains(ViralQuizSessionStore.RECORD_KEY));
            try {
                oldView.save(token, "synthetic-store-refresh-too-late", newer);
                throw new AssertionError("A late refresh resurrected a signed-out session");
            } catch (ViralQuizSessionStore.StoreException expected) {
                assertEquals("session_conflict", expected.code);
            }
            ViralQuizSessionStore.Snapshot empty = fixture.fresh().load();
            assertTrue(empty.session == null);
            assertEquals(loggedOut, empty.revision);
            assertTrue("Clearing an empty store must also fence older callers", !loggedOut.equals(newView.clear()));
        }
    }

    @Test public void encryptedSessionRejectsTamperingUntilExplicitClear() throws Exception {
        try (SessionFixture fixture = new SessionFixture()) {
            ViralQuizSessionStore store = fixture.fresh();
            String initial = store.load().revision;
            try {
                store.save("not-a-token", "synthetic-store-refresh-invalid", initial);
                throw new AssertionError("Malformed token was persisted");
            } catch (ViralQuizSessionStore.StoreException expected) {
                assertEquals("session_invalid", expected.code);
            }
            assertEquals(initial, fixture.fresh().load().revision);
            store.save("e30.eyJzdWIiOiJzdG9yZS10YW1wZXIifQ.c2lnbmF0dXJl", "synthetic-store-refresh-tamper", initial);
            String record = fixture.preferences.getString(ViralQuizSessionStore.RECORD_KEY, "");
            String tampered = record.substring(0, 3) + (record.charAt(3) == 'A' ? 'B' : 'A') + record.substring(4);
            assertTrue(fixture.preferences.edit().putString(ViralQuizSessionStore.RECORD_KEY, tampered).commit());
            try {
                fixture.fresh().load();
                throw new AssertionError("Tampered ciphertext was accepted");
            } catch (ViralQuizSessionStore.StoreException expected) {
                assertEquals("session_storage_unavailable", expected.code);
            }
            assertEquals("A failed read must not silently replace persisted data", tampered,
                fixture.preferences.getString(ViralQuizSessionStore.RECORD_KEY, ""));
            String cleared = fixture.fresh().clear();
            ViralQuizSessionStore.Snapshot empty = fixture.fresh().load();
            assertTrue(empty.session == null);
            assertEquals(cleared, empty.revision);
        }
    }

    @Before public void launch() throws Exception {
        instrumentation = InstrumentationRegistry.getInstrumentation();
        Intent intent = new Intent(instrumentation.getTargetContext(), MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        activity = (MainActivity) instrumentation.startActivitySync(intent);
        assertEventually("document.documentElement.dataset.localeReady==='true' && !!document.querySelector('#hero-title') && " +
            "document.body.dataset.nativeScreen==='home' && document.querySelectorAll('#native-tabbar a').length===3");
        awaitVisualFrame();
    }

    @After public void close() {
        if (activity != null) instrumentation.runOnMainSync(() -> activity.finish());
    }

    @Test public void launcherAndActivityResolveLocalizedNamesWithoutChangingDevicePreferences() throws Exception {
        JSONObject names;
        try (Scanner source = new Scanner(instrumentation.getContext().getAssets().open("app-names.json"), "UTF-8")) {
            names = new JSONObject(source.useDelimiter("\\A").next());
        }
        Context target = instrumentation.getTargetContext();
        assertEquals("com.playviralquiz.mobile", target.getPackageName());
        int appLabel = target.getApplicationInfo().labelRes;
        int activityLabel = target.getPackageManager().getActivityInfo(activity.getComponentName(), 0).labelRes;
        assertEquals("app_name", target.getResources().getResourceEntryName(appLabel));
        assertEquals("title_activity_main", target.getResources().getResourceEntryName(activityLabel));
        for (String tags : new String[]{"en-AU", "zh-CN", "zh-Hans-SG", "zh-Hant", "zh-TW", "zh-HK", "zh-MO",
                "es-MX", "pt-BR", "pt-PT", "de-DE", "fr-CA", "ja-JP", "ko-KR", "id-ID", "it-IT"}) {
            Configuration config = new Configuration(target.getResources().getConfiguration());
            config.setLocales(LocaleList.forLanguageTags(tags));
            Resources localized = target.createConfigurationContext(config).getResources();
            String expected = names.getString(supportedSystemLanguage(new JSONArray().put(tags)));
            assertEquals(tags + " application", expected, localized.getString(appLabel));
            assertEquals(tags + " launcher", expected, localized.getString(activityLabel));
        }
    }

    private String supportedSystemLanguage(JSONArray languages) throws Exception {
        for (int index = 0; index < languages.length(); index++) {
            String tag = languages.getString(index).toLowerCase(Locale.ROOT).replace('_', '-');
            String base = tag.split("-")[0];
            if (base.equals("zh")) {
                String delimited = "-" + tag + "-";
                boolean traditional = delimited.contains("-hant-") || (!delimited.contains("-hans-") &&
                    (delimited.contains("-tw-") || delimited.contains("-hk-") || delimited.contains("-mo-")));
                return traditional ? "zh-TW" : "zh-CN";
            }
            if (base.equals("pt")) return "pt-BR";
            for (String supported : new String[]{"en", "es", "ja", "de", "fr", "id", "ko"}) {
                if (supported.equals(base)) return supported;
            }
        }
        return "en";
    }

    private void restartLocaleActivity() throws Exception {
        instrumentation.runOnMainSync(() -> activity.finish());
        launch();
        assertEquals("The actual app launch must not pin a URL language", "null",
            evaluate("new URL(location.href).searchParams.get('lang')"));
    }

    private JSObject updateReply(Consumer<Consumer<JSObject>> action) throws Exception {
        CompletableFuture<JSObject> result = new CompletableFuture<>();
        action.accept(result::complete);
        return result.get(5, TimeUnit.SECONDS);
    }

    @Test public void flexibleUpdatesRequirePlayConsentAndExplicitDownloadedCompletion() throws Exception {
        // Google's self-contained test manager never contacts Play, shows store UI or installs an APK.
        class DeferredInfoFake extends FakeAppUpdateManager {
            boolean holdNext;
            com.google.android.play.core.appupdate.AppUpdateInfo held, replyOnce;
            TaskCompletionSource<com.google.android.play.core.appupdate.AppUpdateInfo> waiting;
            DeferredInfoFake() { super(instrumentation.getTargetContext()); }
            @Override public Task<com.google.android.play.core.appupdate.AppUpdateInfo> getAppUpdateInfo() {
                if (replyOnce != null) {
                    com.google.android.play.core.appupdate.AppUpdateInfo value = replyOnce;
                    replyOnce = null; return com.google.android.gms.tasks.Tasks.forResult(value);
                }
                Task<com.google.android.play.core.appupdate.AppUpdateInfo> value = super.getAppUpdateInfo();
                if (!holdNext || !value.isSuccessful()) return value;
                holdNext = false; held = value.getResult(); waiting = new TaskCompletionSource<>();
                return waiting.getTask();
            }
        }
        DeferredInfoFake fake = new DeferredInfoFake();
        AtomicReference<JSObject> observed = new AtomicReference<>();
        AtomicReference<TaskCompletionSource<Integer>> consent = new AtomicReference<>();
        ViralQuizUpdatesEngine engine = new ViralQuizUpdatesEngine(fake, () -> activity,
            activity.getPackageName(), BuildConfig.VERSION_NAME, BuildConfig.VERSION_CODE, observed::set,
            (info, host, options) -> {
                // SDK 2.1.0's fake returns RESULT_OK immediately. Control only this test
                // Task to exercise real asynchronous accept/decline handling as well.
                Task<Integer> started = fake.startUpdateFlow(info, host, options);
                if (!started.isSuccessful()) return started;
                TaskCompletionSource<Integer> result = new TaskCompletionSource<>();
                consent.set(result); return result.getTask();
            });
        try {
            fake.setUpdateAvailable(BuildConfig.VERSION_CODE + 1, AppUpdateType.IMMEDIATE);
            assertEquals("available", updateReply(engine::check).getString("state"));
            assertEquals(false, updateReply(engine::startUpdate).getBoolean("flexibleAllowed"));
            assertTrue("An immediate-only offer must not open either update flow",
                !fake.isImmediateFlowVisible() && !fake.isConfirmationDialogVisible());

            fake.setUpdateAvailable(BuildConfig.VERSION_CODE + 1, AppUpdateType.FLEXIBLE);
            JSObject available = updateReply(engine::check);
            assertEquals("available", available.getString("state"));
            assertTrue(available.getBoolean("flexibleAllowed"));
            assertTrue("Checking must not request consent", !fake.isConfirmationDialogVisible());
            assertEquals("available", updateReply(engine::completeUpdate).getString("state"));
            assertTrue("A premature completion call must not install", !fake.isInstallSplashScreenVisible());

            CompletableFuture<JSObject> cancelled = new CompletableFuture<>();
            engine.startUpdate(cancelled::complete); instrumentation.waitForIdleSync();
            assertTrue("Explicit start must request Play consent", fake.isConfirmationDialogVisible());
            instrumentation.runOnMainSync(() -> {
                fake.userRejectsUpdate(); consent.get().setResult(android.app.Activity.RESULT_CANCELED);
            });
            JSObject declined = cancelled.get(5, TimeUnit.SECONDS);
            assertEquals("available", declined.getString("state"));
            assertTrue(declined.getBoolean("cancelled"));
            assertTrue(!fake.isInstallSplashScreenVisible());

            CompletableFuture<JSObject> accepted = new CompletableFuture<>();
            engine.startUpdate(accepted::complete); instrumentation.waitForIdleSync();
            assertTrue("Retry must use fresh Play update information", fake.isConfirmationDialogVisible());
            instrumentation.runOnMainSync(() -> {
                fake.userAcceptsUpdate(); consent.get().setResult(android.app.Activity.RESULT_OK);
            });
            assertEquals("downloading", accepted.get(5, TimeUnit.SECONDS).getString("state"));
            assertEquals(Integer.valueOf(AppUpdateType.FLEXIBLE), fake.getTypeForUpdateInProgress());

            // The SDK fake itself exposes FAILED alongside UPDATE_AVAILABLE during
            // this callback. That undefined info status must not hide a retry offer.
            AtomicReference<com.google.android.play.core.appupdate.AppUpdateInfo> failedInfo = new AtomicReference<>();
            com.google.android.play.core.install.InstallStateUpdatedListener capture = value -> {
                if (value.installStatus() == com.google.android.play.core.install.model.InstallStatus.FAILED)
                    failedInfo.set(fake.getAppUpdateInfo().getResult());
            };
            instrumentation.runOnMainSync(() -> {
                fake.registerListener(capture); fake.downloadFails(); fake.unregisterListener(capture);
                fake.replyOnce = failedInfo.get();
            });
            assertEquals(com.google.android.play.core.install.model.UpdateAvailability.UPDATE_AVAILABLE,
                failedInfo.get().updateAvailability());
            assertEquals(com.google.android.play.core.install.model.InstallStatus.FAILED, failedInfo.get().installStatus());
            assertEquals("An undefined old install status must not replace an available offer",
                "available", updateReply(engine::check).getString("state"));
            CompletableFuture<JSObject> retried = new CompletableFuture<>();
            engine.startUpdate(retried::complete); instrumentation.waitForIdleSync();
            instrumentation.runOnMainSync(() -> {
                fake.userAcceptsUpdate(); consent.get().setResult(android.app.Activity.RESULT_OK);
            });
            assertEquals("downloading", retried.get(5, TimeUnit.SECONDS).getString("state"));
            instrumentation.runOnMainSync(() -> {
                fake.downloadStarts(); fake.setTotalBytesToDownload(1000); fake.setBytesDownloaded(400);
            });
            instrumentation.waitForIdleSync();
            assertEquals("downloading", observed.get().getString("state"));
            assertEquals(400L, observed.get().getLong("bytesDownloaded"));
            assertEquals(1000L, observed.get().getLong("totalBytes"));
            engine.close(); instrumentation.waitForIdleSync();
            ViralQuizUpdatesEngine resumed = new ViralQuizUpdatesEngine(fake, () -> activity,
                activity.getPackageName(), BuildConfig.VERSION_NAME, BuildConfig.VERSION_CODE, observed::set);
            try {
                // A fresh bridge has no target version. Hold the SDK's real DOWNLOADING
                // response while its listener advances to DOWNLOADED, then release it.
                instrumentation.runOnMainSync(() -> fake.holdNext = true);
                CompletableFuture<JSObject> recovered = new CompletableFuture<>();
                resumed.check(recovered::complete); instrumentation.waitForIdleSync();
                assertEquals(com.google.android.play.core.install.model.UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS,
                    fake.held.updateAvailability());
                assertEquals(com.google.android.play.core.install.model.InstallStatus.DOWNLOADING, fake.held.installStatus());
                instrumentation.runOnMainSync(fake::downloadCompletes); instrumentation.waitForIdleSync();
                assertEquals("downloaded", observed.get().getString("state"));
                assertTrue("The new bridge has not yet received version metadata", !observed.get().has("latestBuild"));
                instrumentation.runOnMainSync(() -> fake.waiting.setResult(fake.held));
                JSObject restored = recovered.get(5, TimeUnit.SECONDS);
                assertEquals("Late info must not roll the newer listener state back", "downloaded", restored.getString("state"));
                assertEquals(BuildConfig.VERSION_CODE + 1, restored.getInt("latestBuild"));
                assertEquals("The repaired event must also be usable by the JS listener",
                    BuildConfig.VERSION_CODE + 1, observed.get().getInt("latestBuild"));
                assertTrue("Old download byte counters must not overwrite the finished download", !restored.has("bytesDownloaded"));
                assertEquals("downloaded", updateReply(resumed::check).getString("state"));
                assertTrue("Downloaded events and checks must never install", !fake.isInstallSplashScreenVisible());
                assertEquals("installing", updateReply(resumed::completeUpdate).getString("state"));
                assertTrue("Only the explicit completion call may install", fake.isInstallSplashScreenVisible());
                assertTrue(!fake.isImmediateFlowVisible());
                JSObject lastEvent = observed.get();
                resumed.close(); instrumentation.waitForIdleSync();
                instrumentation.runOnMainSync(fake::installCompletes); instrumentation.waitForIdleSync();
                assertTrue("A destroyed bridge must stop emitting installer events", observed.get() == lastEvent);
            } finally { resumed.close(); instrumentation.waitForIdleSync(); }
        } finally { engine.close(); instrumentation.waitForIdleSync(); }
    }

    @Test public void freshLaunchFollowsSystemAndManualChoiceSurvivesNewActivity() throws Exception {
        // Uses the real emulator OS language list and native WebView bridge.
        // Only the three locale preference keys are a resettable test fixture;
        // this is not physical-phone acceptance or an OS-language mutation.
        String original = evaluate("['vq.locale.mode','vq.locale','vq2lang'].map(key=>localStorage.getItem(key))");
        JSONObject report = new JSONObject();
        report.put("actualAndroidWebView", true);
        report.put("usesActualSystemLanguages", true);
        report.put("localePreferenceFixtureReset", true);
        report.put("physicalDeviceAcceptance", false);
        JSONArray cases = new JSONArray();report.put("cases", cases);
        try {
            assertEquals("true", evaluate("['vq.locale.mode','vq.locale','vq2lang'].forEach(key=>localStorage.removeItem(key));true"));
            LocaleList systemLocales;
            if (Build.VERSION.SDK_INT >= 33) {
                LocaleManager manager = instrumentation.getTargetContext().getSystemService(LocaleManager.class);
                assertTrue("System locale service must be available on the actual emulator", manager != null);
                systemLocales = manager.getSystemLocales();
            } else systemLocales = Resources.getSystem().getConfiguration().getLocales();
            JSONArray expectedLanguages = new JSONArray();
            for (int i = 0; i < Math.min(systemLocales.size(), 32); i++) expectedLanguages.put(systemLocales.get(i).toLanguageTag());
            assertTrue("The actual OS must expose an ordered language preference", expectedLanguages.length() > 0);
            String expected = supportedSystemLanguage(expectedLanguages);
            report.put("systemLanguages", expectedLanguages);report.put("resolvedSystemLocale", expected);

            restartLocaleActivity();
            assertEquals(expectedLanguages.toString(), evaluate("VQNativeLocale.getLanguages()"));
            assertEventually("VQLocale.getPreference().mode==='system' && VQLocale.get()===" + JSONObject.quote(expected) +
                " && document.documentElement.lang===" + JSONObject.quote(expected));
            assertEquals("true", evaluate("localStorage.getItem('vq.locale')===null && localStorage.getItem('vq2lang')===null"));
            cases.put(new JSONObject().put("step", "fresh_launch_system").put("locale", expected).put("passed", true));
            capture("system-language-fresh");

            String manual = expected.equals("fr") ? "ja" : "fr";
            assertEquals("true", evaluate("VQLocale.set(" + JSONObject.quote(manual) + ",{reload:false})"));
            restartLocaleActivity();
            assertEventually("VQLocale.getPreference().mode==='manual' && VQLocale.get()===" + JSONObject.quote(manual) +
                " && document.documentElement.lang===" + JSONObject.quote(manual));
            assertEquals(JSONObject.quote(manual), evaluate("localStorage.getItem('vq.locale')"));
            cases.put(new JSONObject().put("step", "manual_survives_new_activity").put("locale", manual).put("passed", true));
            capture("system-language-manual");

            assertEquals("true", evaluate("VQLocale.set('system',{reload:false})"));
            restartLocaleActivity();
            assertEventually("VQLocale.getPreference().mode==='system' && VQLocale.get()===" + JSONObject.quote(expected));
            assertEquals("true", evaluate("localStorage.getItem('vq.locale.mode')==='system' && localStorage.getItem('vq.locale')===null && localStorage.getItem('vq2lang')===null"));
            cases.put(new JSONObject().put("step", "explicit_follow_system").put("locale", expected).put("passed", true));
        } finally {
            try (FileOutputStream file = new FileOutputStream(new File(activity.getExternalFilesDir(null), "system-language-evidence.json"))) {
                file.write(report.toString(2).getBytes(java.nio.charset.StandardCharsets.UTF_8));
            }
            evaluate("(()=>{const keys=['vq.locale.mode','vq.locale','vq2lang'],values=" + original +
                ";keys.forEach((key,i)=>values[i]===null?localStorage.removeItem(key):localStorage.setItem(key,values[i]));return true;})()");
        }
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
        if (!latch.await(15, TimeUnit.SECONDS)) {
            throw new IllegalStateException("WebView did not finish JavaScript evaluation");
        }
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
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(30);
        Throwable last = null;
        while (System.nanoTime() < deadline) {
            try {
                if ("true".equals(evaluate("Boolean(" + condition + ")"))) return;
                Thread.sleep(100);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new AssertionError("Interrupted while waiting for WebView", e);
            } catch (Exception e) { last = e; }
        }
        // Public navigation state only: no tokens, form data or full URLs.
        String state = "unavailable";
        try {
            state = evaluate("JSON.stringify({path:location.pathname,lang:document.documentElement.lang," +
                "requestedLang:new URLSearchParams(location.search).get('lang')," +
                "localeReady:document.documentElement.dataset.localeReady,readyState:document.readyState," +
                "screen:document.body?.dataset.nativeScreen})");
        } catch (Exception ignored) {}
        throw new AssertionError("Packaged app condition failed: " + condition + " | public state: " + state, last);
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
            // appearance; the locale page images come from committed buffers.
            Thread.sleep(250);
            Bitmap device = instrumentation.getUiAutomation().takeScreenshot();
            assertTrue("Android system-bar screenshot unavailable", device != null);
            try (FileOutputStream file = new FileOutputStream(new File(activity.getExternalFilesDir(null), "system-bars-en.png"))) {
                assertTrue(device.compress(Bitmap.CompressFormat.PNG, 100, file));
            }
            device.recycle();
        }
    }

    private String markCurrentDocument() throws Exception {
        String previousDocument = JSONObject.quote(UUID.randomUUID().toString());
        assertEquals(previousDocument, evaluate("window.__vqSmokePreviousDocument=" + previousDocument));
        return previousDocument;
    }

    private void awaitNewPage(String previousDocument, String page, String locale, String ready) throws Exception {
        assertEventually("window.__vqSmokePreviousDocument!==" + previousDocument +
            " && location.pathname==='/" + page + "'" +
            " && new URLSearchParams(location.search).get('lang')==='" + locale + "'" +
            " && document.documentElement.dataset.localeReady==='true'" +
            " && document.documentElement.lang==='" + locale + "'" +
            " && typeof window.VQNative==='object'" +
            " && !!document.querySelector('h1') && document.querySelector('h1').textContent.trim().length>0" +
            " && (" + ready + ")");
        assertEquals("\"https://localhost\"", evaluate("location.origin"));
        assertEquals("true", evaluate("VQNative.session()===null"));
        awaitVisualFrame();
    }

    private void tapPage(String selector, String page, String locale, String ready) throws Exception {
        String previousDocument = markCurrentDocument();
        // One real touch only: never retry a potentially delivered click or submit.
        tapVisible(selector);
        awaitNewPage(previousDocument, page, locale, ready);
    }

    private void openPage(String page, String locale, String ready) throws Exception {
        // Reloading the same page/locale must not satisfy the old document.
        String previousDocument = markCurrentDocument();
        instrumentation.runOnMainSync(() -> activity.getBridge().getWebView().loadUrl(
            "https://localhost/" + page + "?lang=" + locale
        ));
        awaitNewPage(previousDocument, page, locale, ready);
        assertEquals("Page overflow " + page + " / " + locale + ": " +
            evaluate("JSON.stringify({width:document.documentElement.clientWidth,documentWidth:document.documentElement.scrollWidth})"),
            "true", evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"));
    }

    private void assertNativeTabs(String active, String locale) throws Exception {
        assertEventually("(function(){var tabs=Array.from(document.querySelectorAll('#native-tabbar [data-native-tab]'));" +
            "var paths={home:'/index.html',premium:'/plans.html',account:'/member-login.html'};" +
            "return tabs.length===3 && tabs.every(function(tab){var key=tab.dataset.nativeTab,url=new URL(tab.href);" +
            "return url.origin===location.origin && url.pathname===paths[key] && url.searchParams.get('lang')==='" + locale + "' && " +
            "tab.querySelector('span').textContent===VQLocale.message('nativeShell.'+key) && tab.getClientRects().length>0;}) && " +
            "tabs.filter(function(tab){return tab.getAttribute('aria-current')==='page';}).length===1 && " +
            "document.querySelector('#native-tabbar [data-native-tab=\"" + active + "\"]').getAttribute('aria-current')==='page';})()");
        assertEquals("true", evaluate("VQNative.session()===null"));
        assertEquals("true", evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"));
    }

    private void assertDailyCardInsets() throws Exception {
        assertEquals("true", evaluate("(function(){var hero=document.querySelector('#app > .lobby-hero').getBoundingClientRect();" +
            "var nodes=['#hero-title','.native-daily-note','#hero-daily-play'].map(function(selector){return document.querySelector(selector).getBoundingClientRect();});" +
            "return nodes.every(function(r){return r.left>=hero.left+16 && r.right<=hero.right-16;}) && " +
            "nodes[0].top>=hero.top+16 && nodes[2].bottom<=hero.bottom-16;})()"));
        assertEquals("Narrow phones must give translated daily copy its own full-width row", "true", evaluate("(function(){" +
            "if(document.documentElement.clientWidth>360 || document.body.classList.contains('native-member'))return true;" +
            "var top=document.querySelector('.native-daily-top').getBoundingClientRect()," +
            "copy=document.querySelector('.lobby-hero .hero-copy').getBoundingClientRect()," +
            "art=document.querySelector('.lobby-hero .hero-art').getBoundingClientRect();" +
            "return copy.width>=top.width-42 && art.top>=copy.bottom-1;})()"));
    }

    private void assertRenderedCover(String selector, String key, int minimumWidth, int minimumHeight) throws Exception {
        // The shipped illustrations are inline SVGs. Check real rendered
        // geometry and the assigned artwork, rather than an obsolete PNG load.
        assertEventually("(function(){var art=document.querySelector(" + JSONObject.quote(selector) + ");" +
            "if(!art || art.namespaceURI!=='http://www.w3.org/2000/svg' || " +
            "art.getAttribute('data-cover-key')!==" + JSONObject.quote(key) + " || !art.getClientRects().length)return false;" +
            "var view=art.viewBox?.baseVal,r=art.getBoundingClientRect(),parent=art.parentElement?.getBoundingClientRect(),style=getComputedStyle(art);" +
            "return !!view && view.x===0 && view.y===0 && view.width===320 && view.height===160 && " +
            "art.querySelectorAll('path,rect,circle,ellipse,line,polyline,polygon').length>3 && " +
            "r.width>=" + minimumWidth + " && r.height>=" + minimumHeight + " && " +
            "!!parent && r.left>=parent.left-1 && r.right<=parent.right+1 && r.top>=parent.top-1 && r.bottom<=parent.bottom+1 && " +
            "style.display!=='none' && style.visibility==='visible' && Number(style.opacity)>0;})()");
    }

    private void assertSignedOutDailyJourney(String locale) throws Exception {
        assertEquals("Signed-out daily journey / " + locale, "true", evaluate("(function(){" +
            "var copy=VQDailyHabitCopy[" + JSONObject.quote(locale) + "],panel=document.querySelector('#signin-panel')," +
            "link=panel?.querySelector('a'),heading=document.querySelector('h1');" +
            "if(!copy || !heading || heading.textContent!==copy.title || document.title!==copy.title+' | '+VQLocale.appName() || " +
            "!panel || panel.hidden || !panel.getClientRects().length || !link?.getClientRects().length || link.textContent!==copy.signin)return false;" +
            "var url=new URL(link.href),next=url.searchParams.get('next');if(!next)return false;" +
            "var destination=new URL(next,location.origin+'/');" +
            "return url.origin===location.origin && url.pathname==='/member-login.html' && " +
            "url.searchParams.get('lang')===" + JSONObject.quote(locale) + " && " +
            "destination.origin===location.origin && !destination.username && !destination.password && destination.pathname==='/daily-journey.html' && " +
            "VQNative.session()===null && VQDailyHabitAPI.hasSession()===false && typeof VQNativeReminders==='object' && " +
            "['dashboard','question-panel','reminder-controls'].every(function(id){var node=document.getElementById(id);return node?.hidden===true && node.getClientRects().length===0;}) && " +
            "['reminder-panel','reminder-time','enable-reminder','disable-reminder'].every(function(id){var node=document.getElementById(id);return !!node && node.getClientRects().length===0;}) && " +
            "document.querySelector('#question').textContent.trim()==='' && document.querySelector('#options').children.length===0 && " +
            "document.querySelector('#explanation').textContent.trim()==='';})()"));
    }

    private void assertHomeArtworkAndGameCards() throws Exception {
        assertRenderedCover(".lobby-hero .hero-art svg.cover", "daily", 88, 88);
        assertEquals("true", evaluate("(function(){var cards=Array.from(document.querySelectorAll('.native-featured-games > .tile'));" +
            "if(cards.length!==6)return false;" +
            "var keys=cards.map(function(card){return card.querySelector('svg.cover')?.getAttribute('data-cover-key');});" +
            "if(new Set(keys).size!==6 || cards.some(function(card,index){return keys[index]!==card.dataset.nativeGame;}))return false;" +
            "if(new Set(cards.map(function(card){return card.querySelector('svg.cover')?.innerHTML;})).size!==6)return false;" +
            "var boxes=cards.map(function(card){return card.getBoundingClientRect();});" +
            "var twoColumns=boxes.every(function(box,i){if(i%2===1)return Math.abs(box.top-boxes[i-1].top)<4 && boxes[i-1].right<=box.left+1;" +
            "return i===0 || Math.abs(box.left-boxes[i-2].left)<4 && box.top>=boxes[i-2].bottom-1;});" +
            "return twoColumns && cards.every(function(card,index){var art=card.querySelector('svg.cover'),label=card.querySelector('b'),note=card.querySelector('.tile-subtitle');" +
            "if(!art || art.getAttribute('viewBox')!=='0 0 320 160' || !label || !note || !label.textContent.trim() || !note.textContent.trim() || !note.getClientRects().length)return false;" +
            "var r=boxes[index],a=art.getBoundingClientRect(),style=getComputedStyle(art),range=document.createRange();" +
            "range.selectNodeContents(label);var labels=Array.from(range.getClientRects());range.selectNodeContents(note);var notes=Array.from(range.getClientRects());" +
            "return a.width>=88 && a.height>=40 && a.width/a.height>1.7 && a.width/a.height<2.3 && " +
            "style.visibility==='visible' && Number(style.opacity)>0 && labels.length>0 && notes.length>0 && " +
            "labels.concat(notes).every(function(line){return line.left>=r.left-1 && line.right<=r.right+1 && " +
            "line.top>=a.bottom-1 && line.bottom<=r.bottom+1;}) && Math.min.apply(null,notes.map(x=>x.top))>=Math.max.apply(null,labels.map(x=>x.bottom))-1;});})()"));
    }

    private void assertPlanActionContrast() throws Exception {
        // Check the actual cascade: a green anchor on the green action
        // background can retain its textContent while being unreadable.
        assertEquals("true", evaluate("(function(){var signIn=document.querySelector('#native-account-action');" +
            "if(!signIn || !signIn.getClientRects().length || !signIn.textContent.trim())return false;" +
            "var hero=document.querySelector('.native-value-jump');" +
            "if(!hero || !hero.getClientRects().length || !hero.textContent.trim())return false;" +
            "function luminance(value){var channels=value.match(/[\\d.]+/g)?.map(Number);" +
            "if(!channels || channels.length<3 || (channels.length>3 && channels[3]!==1))return null;" +
            "var c=channels.slice(0,3).map(function(n){n/=255;return n<=0.04045?n/12.92:Math.pow((n+0.055)/1.055,2.4);});" +
            "return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2];}" +
            "return ['#native-account-action','#native-member-access','.native-value-jump'].every(function(selector){" +
            "var node=document.querySelector(selector);if(!node)return false;var style=getComputedStyle(node);" +
            "var foreground=luminance(style.color),background=luminance(style.backgroundColor);" +
            "return node.textContent.trim().length>0 && foreground!==null && background!==null && " +
            "(Math.max(foreground,background)+0.05)/(Math.min(foreground,background)+0.05)>=4.5;});})()"));
    }

    private void tapVisible(String selector) throws Exception {
        String quoted = JSONObject.quote(selector);
        // Wait for a visual frame and two consecutive unobscured, hit-tested
        // positions before sending one real Android touch.
        awaitVisualFrame();
        String hitPoint = "(function(){var node=document.querySelector(" + quoted + ");" +
            "if(!node || node.disabled || !node.getClientRects().length)return [];" +
            "var r=node.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;" +
            "var hit=document.elementFromPoint(x,y);return r.width>0 && r.height>0 && " +
            "x>=0 && x<innerWidth && y>=0 && y<innerHeight && (hit===node || node.contains(hit))" +
            "?[x,y,innerWidth]:[];})()";
        JSONArray previous = null, point = null;
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
        while (System.nanoTime() < deadline) {
            JSONArray current = new JSONArray(evaluate(hitPoint));
            if (current.length() == 3 && previous != null && previous.length() == 3 &&
                    Math.abs(current.getDouble(0)-previous.getDouble(0)) <= 0.5 &&
                    Math.abs(current.getDouble(1)-previous.getDouble(1)) <= 0.5 &&
                    Math.abs(current.getDouble(2)-previous.getDouble(2)) <= 0.5) {
                point = current;
                break;
            }
            previous = current;
            Thread.sleep(100);
        }
        assertTrue("WebView touch target did not become stable and unobscured: " + selector, point != null);
        float cssX = (float) point.getDouble(0), cssY = (float) point.getDouble(1);
        float viewportWidth = (float) point.getDouble(2);
        AtomicReference<float[]> position = new AtomicReference<>();
        instrumentation.runOnMainSync(() -> {
            WebView view = activity.getBridge().getWebView();
            int[] origin = new int[2];
            view.getLocationOnScreen(origin);
            float scale = view.getWidth() / viewportWidth;
            position.set(new float[]{origin[0] + cssX * scale, origin[1] + cssY * scale});
        });
        float[] target = position.get();
        long downTime = SystemClock.uptimeMillis();
        MotionEvent down = MotionEvent.obtain(downTime, downTime, MotionEvent.ACTION_DOWN, target[0], target[1], 0);
        MotionEvent up = MotionEvent.obtain(downTime, downTime + 60, MotionEvent.ACTION_UP, target[0], target[1], 0);
        down.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        up.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        try {
            instrumentation.sendPointerSync(down);
            Thread.sleep(60);
            instrumentation.sendPointerSync(up);
        } finally { down.recycle(); up.recycle(); }
        instrumentation.waitForIdleSync();
    }

    private ListView selectList(View view) {
        if (!view.isShown()) return null;
        if (view instanceof ListView) return (ListView) view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                ListView found = selectList(group.getChildAt(i));
                if (found != null) return found;
            }
        }
        return null;
    }

    private ListView nativeSelectList() {
        AtomicReference<ListView> found = new AtomicReference<>();
        instrumentation.runOnMainSync(() -> {
            for (View root : WindowInspector.getGlobalWindowViews()) {
                if (root != activity.getWindow().getDecorView()) {
                    ListView list = selectList(root);
                    if (list != null) { found.set(list); break; }
                }
            }
        });
        return found.get();
    }

    private void inspectNativeSelectPopup(String selector, String name, JSONArray cases) throws Exception {
        String quoted = JSONObject.quote(selector);
        String before = evaluate("[location.href,VQLocale.getPreference(),document.querySelector(" + quoted + ").value]");
        JSONArray labels = new JSONArray(evaluate("Array.from(document.querySelector(" + quoted + ").options,o=>o.textContent)"));
        JSONObject result = new JSONObject().put("control", selector).put("screenshot", name);
        cases.put(result);
        evaluate("document.querySelector(" + quoted + ").scrollIntoView({behavior:'instant',block:'center'});true");
        awaitVisualFrame();
        tapVisible(selector);
        long deadline = SystemClock.elapsedRealtime() + 10000;
        ListView list;
        while ((list = nativeSelectList()) == null && SystemClock.elapsedRealtime() < deadline) Thread.sleep(50);
        assertTrue("Touch did not open the native select list: " + selector, list != null);
        instrumentation.waitForIdleSync();
        Thread.sleep(250); // Let the platform dialog's opening animation finish.
        Bitmap display = instrumentation.getUiAutomation().takeScreenshot();
        assertTrue("Native popup display screenshot unavailable", display != null);
        if (display.getConfig() == Bitmap.Config.HARDWARE) {
            Bitmap readable = display.copy(Bitmap.Config.ARGB_8888, false);
            display.recycle(); display = readable;
        }
        final Bitmap pixels = display;
        final ListView actualList = list;
        try {
            // Main-window PixelCopy omits this separate framework dialog window.
            try (FileOutputStream file = new FileOutputStream(new File(activity.getExternalFilesDir(null), name))) {
                assertTrue(display.compress(Bitmap.CompressFormat.PNG, 100, file));
            }
            AtomicReference<Throwable> failure = new AtomicReference<>();
            instrumentation.runOnMainSync(() -> {
                try {
                    assertEquals("Native option count", labels.length(), actualList.getCount());
                    assertTrue("Native list must display options", actualList.getChildCount() > 1);
                    JSONArray rows = new JSONArray(); result.put("rows", rows);
                    for (int i = 0; i < actualList.getChildCount(); i++) {
                        View child = actualList.getChildAt(i);
                        assertTrue("Native option is a text control", child instanceof TextView);
                        TextView row = (TextView) child;
                        Rect visible = new Rect(); assertTrue(row.getLocalVisibleRect(visible));
                        int[] screen = new int[2]; row.getLocationOnScreen(screen);
                        float density = row.getResources().getDisplayMetrics().density;
                        float expectedText = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 16,
                            row.getResources().getDisplayMetrics());
                        int x = screen[0] + visible.centerX();
                        int y = screen[1] + visible.top + Math.min(visible.height() / 4, Math.max(1, Math.round(3 * density)));
                        assertTrue("Native row sample must be inside the display", x >= 0 && x < pixels.getWidth() && y >= 0 && y < pixels.getHeight());
                        int background = pixels.getPixel(x, y);
                        TypedValue surface = new TypedValue();
                        assertTrue(row.getContext().getTheme().resolveAttribute(android.R.attr.colorBackground, surface, true));
                        JSONObject evidence = new JSONObject().put("text", row.getText().toString())
                            .put("textPixels", row.getTextSize()).put("expected16spPixels", expectedText)
                            .put("rowHeightDp", row.getHeight() / density)
                            .put("foreground", String.format(Locale.ROOT, "#%08x", row.getCurrentTextColor()))
                            .put("sampledBackground", String.format(Locale.ROOT, "#%08x", background));
                        rows.put(evidence);
                        assertEquals(labels.getString(actualList.getFirstVisiblePosition() + i), row.getText().toString());
                        assertEquals("Native row must retain scaled 16sp text: " + evidence, expectedText, row.getTextSize(), 1f);
                        assertTrue("Native row touch height: " + evidence, row.getHeight() / density >= 47.5f);
                        assertEquals("Dialog must use the app navy surface", Color.rgb(18, 28, 46), surface.data);
                        assertTrue("Native popup must render dark navy: " + evidence,
                            ColorUtils.calculateLuminance(background) < 0.12 && Color.blue(background) > Color.red(background));
                        assertTrue("Native popup text contrast: " + evidence,
                            ColorUtils.calculateContrast(row.getCurrentTextColor(), background) >= 4.5);
                    }
                } catch (Throwable error) { failure.set(error); }
            });
            if (failure.get() != null) throw new AssertionError("Native popup inspection " + selector + ": " + result, failure.get());
        } finally {
            display.recycle();
            instrumentation.sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        }
        deadline = SystemClock.elapsedRealtime() + 10000;
        while (nativeSelectList() != null && SystemClock.elapsedRealtime() < deadline) Thread.sleep(50);
        assertTrue("Back must dismiss the native menu", nativeSelectList() == null);
        assertEquals("Dismissing must not change the value, locale preference or page", before,
            evaluate("[location.href,VQLocale.getPreference(),document.querySelector(" + quoted + ").value]"));
        result.put("dismissedWithoutChange", true);
    }

    private void setSystemNightMode(UiModeManager manager, int mode) {
        instrumentation.getUiAutomation().adoptShellPermissionIdentity("android.permission.MODIFY_DAY_NIGHT_MODE");
        try { manager.setNightMode(mode); }
        finally { instrumentation.getUiAutomation().dropShellPermissionIdentity(); }
    }

    private void inspectSelectPopupsWithLightSystemTheme() throws Exception {
        UiModeManager manager = instrumentation.getTargetContext().getSystemService(UiModeManager.class);
        int originalMode = manager.getNightMode();
        float originalFontScale = Resources.getSystem().getConfiguration().fontScale;
        JSONArray cases = new JSONArray();
        JSONObject report = new JSONObject().put("cases", cases).put("originalNightMode", originalMode)
            .put("fontScale", originalFontScale).put("actualNativePopups", true);
        try {
            setSystemNightMode(manager, UiModeManager.MODE_NIGHT_NO);
            restartLocaleActivity();
            assertEquals(UiModeManager.MODE_NIGHT_NO, manager.getNightMode());
            assertEquals(Configuration.UI_MODE_NIGHT_NO,
                Resources.getSystem().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK);
            report.put("systemTheme", "light");
            openPage("index.html", "zh-CN", "!!document.querySelector('select[data-locale-selector]')");
            inspectNativeSelectPopup("select[data-locale-selector]", "native-language-popup-light-zh-CN.png", cases);
            openPage("member-login.html", "zh-CN", "!!document.querySelector('#login-age-band') && document.querySelector('#login-age-band').getClientRects().length>0");
            inspectNativeSelectPopup("#login-age-band", "native-age-popup-light-zh-CN.png", cases);
            assertEquals("true", evaluate("VQNative.session()===null && document.querySelector('#email').value==='' && document.querySelector('#login-age-band').value===''") );
            // Inspect the real packaged preference controls in a signed-out
            // presentation fixture. Moving them out of the disabled account
            // fieldset exposes only their menus; no account, save or API call is made.
            report.put("preferenceControls", "signed-out presentation fixture; no account save");
            openPage("member-login.html", "en", "!!document.querySelector('#preferred-minutes')");
            evaluate("(function(){var host=document.createElement('section');host.className='native-card';host.dataset.uiFixture='select-theme';" +
                "['preferred-difficulty','preferred-minutes','profile-age-band'].forEach(function(id){var field=document.getElementById(id);host.append(field);});" +
                "document.querySelector('main').append(host);return true;})()");
            inspectNativeSelectPopup("#preferred-difficulty", "native-difficulty-popup-light-en-presentation.png", cases);
            inspectNativeSelectPopup("#preferred-minutes", "native-duration-popup-light-en-presentation.png", cases);
            inspectNativeSelectPopup("#profile-age-band", "native-profile-age-popup-light-en-presentation.png", cases);
            assertEquals("true", evaluate("VQNative.session()===null && document.querySelector('#email').value===''") );
            openPage("contact.html", "zh-CN", "!!window.VQQuestionFeedback && !!document.querySelector('#contact-form')");
            // The shared question/contact form uses one topic selector. Open
            // its real dialog with an explicit UI-only reference; never submit.
            report.put("feedbackControl", "presentation fixture; no feedback submitted");
            evaluate("VQQuestionFeedback.open({questionRef:'ui:select-theme',mode:'logic',locale:'zh-CN'});true");
            inspectNativeSelectPopup(".vq-feedback-dialog select[name=topic]", "native-feedback-topic-popup-light-zh-CN-presentation.png", cases);
            tapVisible(".vq-feedback-close");
            assertEventually("!document.querySelector('.vq-feedback-dialog') && VQNative.session()===null");
            assertEquals(originalFontScale, Resources.getSystem().getConfiguration().fontScale, 0f);
            report.put("passed", true);
        } finally {
            setSystemNightMode(manager, originalMode);
            restartLocaleActivity();
            assertEquals("Restore the original system night-mode setting", originalMode, manager.getNightMode());
            report.put("originalNightModeRestored", true);
            try (FileOutputStream file = new FileOutputStream(new File(activity.getExternalFilesDir(null), "native-select-popup-evidence.json"))) {
                file.write(report.toString(2).getBytes(java.nio.charset.StandardCharsets.UTF_8));
            }
        }
    }

    private void memberPresentationFixture(String status) throws Exception {
        // This replaces only the read-only presentation adapter in this isolated
        // test WebView. No token, account, receipt or server permission is created.
        String value = JSONObject.quote(status);
        assertEquals("true", evaluate("(function(){var status=" + value + ";" +
            "window.VQNativeMemberState=Object.freeze({read:function(){return {status:status};}," +
            "refresh:function(){return Promise.resolve({status:status});}});" +
            "window.dispatchEvent(new CustomEvent('vq:member-state',{detail:{status:status}}));" +
            "return VQNative.session()===null;})()"));
        assertEventually("document.body.dataset.nativeMember===" + value);
        awaitVisualFrame();
    }

    private void assertMemberPresentationTabs(String active, String locale) throws Exception {
        assertEquals("true", evaluate("(function(){var tabs=Array.from(document.querySelectorAll('#native-tabbar [data-native-tab]'));" +
            "var paths={home:'/index.html',premium:'/premium-library.html',training:'/premium-curriculum.html',account:'/member-login.html'};" +
            "var labels={home:'home',premium:'memberTabChallenges',training:'memberTabTraining',account:'account'};" +
            "return tabs.length===4 && tabs.every(function(tab){var key=tab.dataset.nativeTab,url=new URL(tab.href),r=tab.getBoundingClientRect();" +
            "return url.origin===location.origin && url.pathname===paths[key] && url.searchParams.get('lang')==='" + locale + "' && " +
            "tab.querySelector('span').textContent===VQLocale.message('nativeShell.'+labels[key]) && " +
            "r.width>=44 && r.height>=44 && r.left>=0 && r.right<=innerWidth+1;}) && " +
            "tabs.filter(function(tab){return tab.getAttribute('aria-current')==='page';}).length===1 && " +
            "document.querySelector('#native-tabbar [data-native-tab=\"" + active + "\"]').getAttribute('aria-current')==='page';})()"));
        assertEquals("true", evaluate("VQNative.session()===null && document.documentElement.scrollWidth<=document.documentElement.clientWidth"));
    }

    private void assertMemberHomeGeometry(String locale, String variant) throws Exception {
        assertRenderedCover("#native-member-challenges .native-member-action-art svg.cover", "premium", 88, 40);
        awaitVisualFrame();
        // Measure rendered rectangles and text fragments, not DOM presence or
        // expected CSS declarations. The fixture remains signed out throughout.
        JSONObject geometry = new JSONObject(evaluate("(function(){var errors=[],bounds={},epsilon=1.5;" +
            "function fail(name){errors.push(name);}function box(node,name){if(!node||!node.getClientRects().length){fail(name+':missing');return null;}" +
            "var r=node.getBoundingClientRect();bounds[name]={left:r.left,top:r.top,right:r.right,bottom:r.bottom};" +
            "if(r.width<=0||r.height<=0)fail(name+':empty');return r;}" +
            "function inside(inner,outer,name){if(!inner||!outer||inner.left<outer.left-epsilon||inner.right>outer.right+epsilon||" +
            "inner.top<outer.top-epsilon||inner.bottom>outer.bottom+epsilon)fail(name+':outside');}" +
            "function apart(a,b){return a&&b&&(a.right<=b.left+epsilon||b.right<=a.left+epsilon||a.bottom<=b.top+epsilon||b.bottom<=a.top+epsilon);}" +
            "function textFits(node,outer,name){if(!node||!outer)return;var walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),text,count=0;" +
            "while((text=walker.nextNode())){if(!text.textContent.trim())continue;var range=document.createRange();range.selectNodeContents(text);" +
            "Array.from(range.getClientRects()).forEach(function(r){if(r.width>0&&r.height>0){count++;inside(r,outer,name+':text');}});}if(!count)fail(name+':no-text');}" +
            "function noOverflow(node,name){if(node&&(node.scrollWidth>node.clientWidth+epsilon||node.scrollHeight>node.clientHeight+epsilon))fail(name+':clipped-content');}" +
            "var hub=document.querySelector('#native-member-hub'),status=document.querySelector('#native-member-status'),intro=hub?.querySelector('.native-member-intro'),actions=hub?.querySelector('.native-member-actions');" +
            "var h=box(hub,'hub'),s=box(status,'status'),i=box(intro,'intro'),a=box(actions,'actions');" +
            "if(!h||!s||!i||!a)return {ok:false,errors:errors,bounds:bounds};" +
            "if(s.bottom>h.top+epsilon)fail('status-overlaps-hub');if(i.bottom>a.top+epsilon)fail('intro-overlaps-actions');" +
            "inside(i,h,'intro');inside(a,h,'actions');textFits(status,s,'status');noOverflow(status,'status');" +
            "var introCopy=intro.querySelector('div'),introArt=intro.querySelector('img'),ic=box(introCopy,'intro-copy'),ia=box(introArt,'intro-art');" +
            "inside(ic,i,'intro-copy');inside(ia,i,'intro-art');if(!apart(ic,ia))fail('intro-copy-overlaps-art');textFits(introCopy,ic,'intro-copy');noOverflow(introCopy,'intro-copy');" +
            "var cards=Array.from(actions.querySelectorAll('.native-member-action'));if(cards.length!==2)fail('expected-two-cards');" +
            "var boxes=cards.map(function(card,index){var name='card-'+index,c=box(card,name),art=card.querySelector('.native-member-action-art'),copy=card.querySelector('.native-member-action-copy');" +
            "var ar=box(art,name+'-art'),cr=box(copy,name+'-copy');inside(c,a,name);inside(ar,c,name+'-art');inside(cr,c,name+'-copy');" +
            "if(!apart(ar,cr))fail(name+':art-overlaps-copy');noOverflow(copy,name+'-copy');" +
            "var title=copy?.querySelector('h3'),note=copy?.querySelector('p'),open=copy?.querySelector('.native-member-action-open');" +
            "var tr=box(title,name+'-title'),nr=box(note,name+'-note'),or=box(open,name+'-open');" +
            "[[title,tr,'title'],[note,nr,'note'],[open,or,'open']].forEach(function(part){inside(part[1],cr,name+'-'+part[2]);inside(part[1],c,name+'-'+part[2]);" +
            "if(!apart(part[1],ar))fail(name+':'+part[2]+'-overlaps-art');textFits(part[0],part[1],name+'-'+part[2]);});" +
            "if(tr&&nr&&tr.bottom>nr.top+epsilon)fail(name+':title-overlaps-note');if(nr&&or&&nr.bottom>or.top+epsilon)fail(name+':note-overlaps-open');" +
            "var tag=art?.querySelector('.native-member-action-tag'),tagBox=box(tag,name+'-tag');inside(tagBox,ar,name+'-tag');textFits(tag,tagBox,name+'-tag');" +
            "Array.from(art?.querySelectorAll('.native-member-steps span')||[]).forEach(function(step,n){var r=box(step,name+'-step-'+n);inside(r,ar,name+'-step-'+n);textFits(step,r,name+'-step-'+n);});" +
            "return c;});if(boxes.length===2&&!apart(boxes[0],boxes[1]))fail('cards-overlap');" +
            "if(h.left<-epsilon||h.right>document.documentElement.clientWidth+epsilon)fail('hub-outside-viewport');" +
            "if(document.documentElement.scrollWidth>document.documentElement.clientWidth+epsilon)fail('horizontal-overflow');" +
            "if(VQNative.session()!==null)fail('unexpected-authenticated-session');return {ok:errors.length===0,errors:errors,bounds:bounds};})()"));
        assertTrue("Member home geometry " + locale + " / " + variant + ": " + geometry, geometry.getBoolean("ok"));
    }

    @Test public void memberPresentationProvidesDirectRoutesAndResetsWithoutGrantingAccess() throws Exception {
        for (String locale : LOCALES) {
            openPage("index.html", locale,
                "document.body.dataset.nativeScreen==='home' && window.VQNativeMemberState?.read().status==='signed-out'");
            memberPresentationFixture("active");
            assertMemberPresentationTabs("home", locale);
            assertMemberHomeGeometry(locale, "default");
            assertEquals("true", evaluate("(function(){var hub=document.querySelector('#native-member-hub'),status=document.querySelector('#native-member-status');" +
                "if(!hub?.getClientRects().length || !status?.getClientRects().length || !document.body.classList.contains('native-member'))return false;" +
                "return [['#native-member-challenges','/premium-library.html'],['#native-member-training','/premium-curriculum.html']].every(function(pair){" +
                "var a=document.querySelector(pair[0]);if(!a?.getClientRects().length || !a.textContent.trim())return false;var url=new URL(a.href);" +
                "return url.origin===location.origin && url.pathname===pair[1] && url.searchParams.get('lang')==='" + locale + "';});})()"));
            capture("member-home-" + locale + "-presentation-only.png");
            // A UI event is not evidence of a completed purchase. Reading the
            // presentation adapter prevents an arbitrary event from painting it.
            memberPresentationFixture("free");
            assertNativeTabs("home", locale);
            assertEquals("true", evaluate("(function(){window.dispatchEvent(new CustomEvent('vq:member-state',{detail:{status:'active'}}));" +
                "return !document.body.classList.contains('native-member') && document.body.dataset.nativeMember==='free' && " +
                "!document.querySelector('#native-member-hub')?.getClientRects().length && !!document.querySelector('#hero-daily-play')?.getClientRects().length;})()"));
            for (String uncertain : new String[]{"checking", "unavailable"}) {
                memberPresentationFixture(uncertain);
                assertEquals("true", evaluate("(function(){var strip=document.querySelector('#native-member-status'),premium=document.querySelector('#native-tabbar [data-native-tab=premium]');" +
                    "return !document.body.classList.contains('native-member') && strip?.getClientRects().length>0 && " +
                    "document.querySelectorAll('#native-tabbar a').length===3 && new URL(premium.href).pathname==='/premium-library.html' && " +
                    "VQNative.session()===null && document.documentElement.scrollWidth<=document.documentElement.clientWidth;})()"));
            }
            memberPresentationFixture("active");
            memberPresentationFixture("signed-out");
            assertNativeTabs("home", locale);
            assertEquals("true", evaluate("!document.body.classList.contains('native-member') && !document.querySelector('#native-member-status')?.getClientRects().length"));
        }
        // Use the real Android touch path for the direct member question tab.
        // Its destination still has no session and cannot authorize content.
        openPage("index.html", "en", "window.VQNativeMemberState?.read().status==='signed-out'");
        memberPresentationFixture("active");
        tapVisible("#native-tabbar [data-native-tab='premium']");
        assertEventually("location.pathname==='/member-login.html' && document.documentElement.lang==='en' && VQNative.session()===null && " +
            "new URL(new URLSearchParams(location.search).get('next'),location.origin+'/').pathname==='/premium-library.html'");
    }

    @Test public void memberPresentationHomeRemainsContainedAtNarrowWidthAndLargeText() throws Exception {
        for (String locale : LOCALES) {
            openPage("index.html", locale, "window.VQNativeMemberState?.read().status==='signed-out'");
            memberPresentationFixture("active");
            double originalCssWidth = Double.parseDouble(evaluate("document.documentElement.clientWidth"));
            AtomicReference<int[]> previous = new AtomicReference<>();
            instrumentation.runOnMainSync(() -> {
                WebView view = activity.getBridge().getWebView();
                ViewGroup.LayoutParams layout = view.getLayoutParams();
                previous.set(new int[]{layout.width, view.getSettings().getTextZoom()});
                // Resize the actual Android WebView. A CSS max-width alone
                // would not exercise the viewport or its media queries.
                layout.width = (int) Math.round(view.getWidth() * 320.0 / originalCssWidth);
                view.setLayoutParams(layout);
                view.getSettings().setTextZoom(200);
                view.requestLayout();
            });
            try {
                assertEventually("Math.abs(document.documentElement.clientWidth-320)<=1.5");
                assertMemberHomeGeometry(locale, "320-css-px-200-percent-text");
                assertEquals("true", evaluate("scrollTo(0,0);VQNative.session()===null"));
                capture("member-home-" + locale + "-320css-200text-top-presentation-only.png");
                assertEquals("true", evaluate("document.querySelector('.native-member-actions').scrollIntoView({behavior:'instant',block:'start'});VQNative.session()===null"));
                capture("member-home-" + locale + "-320css-200text-actions-presentation-only.png");
            } finally {
                instrumentation.runOnMainSync(() -> {
                    WebView view = activity.getBridge().getWebView();
                    ViewGroup.LayoutParams layout = view.getLayoutParams();
                    layout.width = previous.get()[0];
                    view.setLayoutParams(layout);
                    view.getSettings().setTextZoom(previous.get()[1]);
                    view.requestLayout();
                });
                awaitVisualFrame();
            }
        }
    }

    private JSONObject puzzleGeometry(String locale, String kind, String phase) throws Exception {
        JSONObject result = new JSONObject(evaluate("(function(){var errors=[],root=document.querySelector('.puzzle-lab'),width=document.documentElement.clientWidth;" +
            "if(!root)errors.push('missing-puzzle');if(document.documentElement.scrollWidth>width+1)errors.push('page-overflow');" +
            "Array.from(root?.querySelectorAll('h2,h3,h4,p,li,button,summary,.puzzle-equation,.puzzle-grid-number')||[]).forEach(function(el){" +
            "var closed=el.closest('details:not([open])');if(!el.getClientRects().length || (closed&&el!==closed.querySelector(':scope > summary')))return;" +
            "var r=el.getBoundingClientRect(),name=el.dataset.puzzleAction||el.className||el.tagName;" +
            "if(r.left < -1 || r.right > width+1)errors.push(name+':outside-viewport');" +
            "if(el.scrollWidth>el.clientWidth+2)errors.push(name+':clipped-content');" +
            "if(el.tagName==='BUTTON'&&(r.width<47.5||r.height<47.5))errors.push(name+':small-touch-target');" +
            "var walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),node;while(node=walk.nextNode()){if(!node.textContent.trim())continue;" +
            "var range=document.createRange();range.selectNodeContents(node);Array.from(range.getClientRects()).forEach(function(t){" +
            "if(t.left<r.left-2||t.right>r.right+2||t.top<r.top-2||t.bottom>r.bottom+2)errors.push(name+':text-outside-box');});}});" +
            "return {ok:errors.length===0,errors:errors,width:width,documentWidth:document.documentElement.scrollWidth," +
            "sessionAbsent:VQNative.session()===null,syntheticPrerequisites:window.__vqPuzzleUiFixture===true};})()"));
        result.put("locale", locale); result.put("game", kind); result.put("phase", phase); result.put("textZoomPercent", 200);
        assertTrue("Puzzle reflow " + kind + " / " + locale + " / " + phase + ": " + result, result.getBoolean("ok"));
        assertTrue(result.getBoolean("sessionAbsent")); assertTrue(result.getBoolean("syntheticPrerequisites"));
        return result;
    }

    @Test public void originalPuzzlesReflowAndRespondToTouchesInAllTenLanguages() throws Exception {
        // First exercise the shipped account gate for all three continuation routes.
        for (String kind : new String[]{"rules", "balance", "repair"}) {
            openPage("index.html", "en", "!!window.VQPuzzleLab && document.querySelectorAll('.native-featured-games>.tile').length===6");
            String card = "[data-native-game='" + kind + "']";
            evaluate("document.querySelector(" + JSONObject.quote(card) + ").scrollIntoView({behavior:'instant',block:'center'});true");
            awaitVisualFrame(); tapVisible(card);
            assertEventually("location.pathname==='/member-login.html' && VQNative.session()===null && " +
                "(function(){var next=new URL(new URLSearchParams(location.search).get('next'),location.origin+'/');" +
                "return next.origin===location.origin&&next.pathname==='/index.html'&&next.searchParams.get('quiz')==='puzzle-" + kind + "';})()");
        }
        openPage("index.html", "en", "!!window.VQPuzzleLab");
        double originalCssWidth = Double.parseDouble(evaluate("document.documentElement.clientWidth"));
        AtomicReference<int[]> previous = new AtomicReference<>();
        JSONArray evidence = new JSONArray();
        instrumentation.runOnMainSync(() -> {
            WebView view = activity.getBridge().getWebView();
            ViewGroup.LayoutParams layout = view.getLayoutParams();
            previous.set(new int[]{layout.width, view.getSettings().getTextZoom()});
            layout.width = (int) Math.round(view.getWidth() * 320.0 / originalCssWidth);
            view.setLayoutParams(layout); view.getSettings().setTextZoom(200); view.requestLayout();
        });
        try {
            assertEventually("Math.abs(document.documentElement.clientWidth-320)<=1.5");
            for (String locale : LOCALES) {
                openPage("index.html", locale, "!!window.VQPuzzleLab");
                assertDailyCardInsets(); assertHomeArtworkAndGameCards();
                evaluate("scrollTo({top:0,left:0,behavior:'instant'});true");
                capture("home-" + locale + "-320css-200text.png");
                // Public, bundled questions only. These ephemeral frontend fixtures
                // let geometry/touch testing run without an account or provider call.
                // No fixture is injected by the release app, and no session is saved.
                assertEquals("true", evaluate("(function(){window.__vqPuzzleUiFixture=true;" +
                    "window.VQPlayer={require:()=>true,route:id=>'index.html?quiz='+id,begin:()=>{},answer:()=>{},end:()=>{}};" +
                    "window.VQNativeAge={enabled:true,allowed:()=>true,require:()=>true};return VQNative.session()===null;})()"));
                for (String kind : new String[]{"rules", "balance", "repair"}) {
                    evaluate("VQPuzzleLab.start('" + kind + "');true");
                    assertEventually("mode==='puzzleLab'&&document.body.dataset.nativeScreen==='game'&&!!document.querySelector('[data-puzzle-kind=\"" + kind + "\"]')");
                    evidence.put(puzzleGeometry(locale, kind, "question"));
                    evaluate("scrollTo({top:0,left:0,behavior:'instant'});true"); capture("puzzle-" + kind + "-" + locale + "-320css-200text-question-ui-fixture.png");
                    String answer = ".puzzle-lab [data-puzzle-action='answer'][data-puzzle-index='0']";
                    evaluate("document.querySelector(" + JSONObject.quote(answer) + ").scrollIntoView({behavior:'instant',block:'center'});true");
                    awaitVisualFrame(); tapVisible(answer);
                    assertEventually("!!document.querySelector('#puzzle-feedback-title')&&Array.from(document.querySelectorAll('[data-puzzle-action=answer]')).every(x=>x.disabled)");
                    evidence.put(puzzleGeometry(locale, kind, "explanation"));
                    evaluate("document.querySelector('#puzzle-feedback-title').scrollIntoView({behavior:'instant',block:'start'});true");
                    capture("puzzle-" + kind + "-" + locale + "-320css-200text-feedback-ui-fixture.png");
                    String next = "[data-puzzle-action='next']";
                    evaluate("document.querySelector(" + JSONObject.quote(next) + ").scrollIntoView({behavior:'instant',block:'center'});true");
                    awaitVisualFrame(); tapVisible(next);
                    assertEventually("document.querySelector('.puzzle-progress-label')?.textContent===VQLocale.message('puzzleLab.progress',{current:2,total:5})&&!document.querySelector('#puzzle-feedback-title')");
                    evaluate("document.querySelector('[data-puzzle-action=home]').scrollIntoView({behavior:'instant',block:'center'});true");
                    awaitVisualFrame(); tapVisible("[data-puzzle-action='home']");
                    assertEventually("mode==='home'&&document.body.dataset.nativeScreen==='home'&&document.querySelectorAll('.native-featured-games>.tile').length===6");
                }
            }
        } finally {
            instrumentation.runOnMainSync(() -> {
                WebView view = activity.getBridge().getWebView(); ViewGroup.LayoutParams layout = view.getLayoutParams();
                layout.width = previous.get()[0]; view.setLayoutParams(layout);
                view.getSettings().setTextZoom(previous.get()[1]); view.requestLayout();
            });
            JSONObject report = new JSONObject(); report.put("cases", evidence); report.put("actualAndroidWebView", true);
            report.put("syntheticPrerequisites", true); report.put("scope", "Public puzzle rendering and touch only; shipped signed-out route gates checked separately");
            try (FileOutputStream file = new FileOutputStream(new File(activity.getExternalFilesDir(null), "puzzle-reflow-evidence.json"))) {
                file.write(report.toString(2).getBytes(java.nio.charset.StandardCharsets.UTF_8));
            }
        }
    }

    @Test public void publicRoutesRemainReadableAndReachableWithLargeText() throws Exception {
        openPage("index.html", "en", "window.VQNativeMemberState?.read().status==='signed-out'");
        double originalCssWidth = Double.parseDouble(evaluate("document.documentElement.clientWidth"));
        AtomicReference<int[]> previous = new AtomicReference<>();
        JSONArray evidence = new JSONArray();
        instrumentation.runOnMainSync(() -> {
            WebView view = activity.getBridge().getWebView();
            ViewGroup.LayoutParams layout = view.getLayoutParams();
            previous.set(new int[]{layout.width, view.getSettings().getTextZoom()});
            layout.width = (int) Math.round(view.getWidth() * 320.0 / originalCssWidth);
            view.setLayoutParams(layout);
            view.getSettings().setTextZoom(200);
            view.requestLayout();
        });
        String[][] routes = {
            {"free-library.html", "!!document.querySelector('#category-list:not([hidden])')"},
            {"about.html", "!!document.querySelector('main')"},
            {"contact.html", "!!document.querySelector('main')"},
            {"community.html", "document.querySelectorAll('.community-social').length===2 && document.title===VQCommunityCopy[VQLocale.get()].title"},
            {"privacy.html", "!!document.querySelector('main')"},
            {"offline.html", "!!document.querySelector('main')"},
            {"password-reset.html", "!!document.querySelector('#reset-request:not([hidden])')"},
            {"plans.html", "!!document.querySelector('#native-plan-preview:not([hidden])') && document.querySelector('#native-purchase').hidden"},
            {"daily-journey.html", "!!window.VQDailyHabitAPI && !!document.querySelector('#signin-panel:not([hidden])')"},
            {"account-deletion.html", "!!document.querySelector('#deletion-signin:not([hidden])')"},
            {"premium-curriculum.html", "document.querySelectorAll('#training-tracks button').length===6"}
        };
        try {
            assertEventually("Math.abs(document.documentElement.clientWidth-320)<=1.5");
            for (String locale : LOCALES) {
                for (String[] route : routes) {
                    boolean isolatedRecovery = "password-reset.html".equals(route[0]);
                    if (isolatedRecovery) {
                        // Recovery intentionally has no ordinary account runtime.
                        // Verify that isolation instead of injecting a session bridge.
                        instrumentation.runOnMainSync(() -> activity.getBridge().getWebView().loadUrl(
                            "https://localhost/password-reset.html?lang=" + locale));
                        assertEventually("location.pathname==='/password-reset.html' && " +
                            "new URLSearchParams(location.search).get('lang')==='" + locale + "' && " +
                            "document.documentElement.dataset.localeReady==='true' && document.documentElement.lang==='" + locale + "' && " +
                            "typeof window.VQNative==='undefined' && typeof window.VQNativeSession==='undefined' && " +
                            "!!document.querySelector('h1') && (" + route[1] + ")");
                        awaitVisualFrame();
                    } else openPage(route[0], locale, route[1]);
                    if ("daily-journey.html".equals(route[0])) {
                        // Read the actual signed-out page. Do not supply an account,
                        // request a challenge, or invoke notification permission.
                        assertSignedOutDailyJourney(locale);
                    }
                    if ("premium-curriculum.html".equals(route[0])) {
                        evaluate("document.querySelector('#training-tracks button').click();true");
                        assertEventually("!!document.querySelector('#training-workspace:not([hidden]) .workspace-heading button')");
                    }
                    assertEventually("(function(){var bar=document.querySelector('#native-tabbar'),main=document.querySelector('main');" +
                        "return !bar || !!main && Math.abs(parseFloat(getComputedStyle(main).getPropertyValue('--native-tabbar-height'))-Math.ceil(bar.getBoundingClientRect().height))<=1;})()");
                    JSONObject geometry = new JSONObject(evaluate("(function(){var errors=[],width=document.documentElement.clientWidth;" +
                        "if(document.documentElement.scrollWidth>width+1)errors.push('page-overflow');" +
                        "Array.from(document.querySelectorAll('main h1,main h2,main h3,main p,main button,main input,main select,main summary,main .category b,main .category span')).forEach(function(el){" +
                        "if(!el.getClientRects().length)return;var r=el.getBoundingClientRect();" +
                        "if(r.left < -1 || r.right > width+1)errors.push((el.id||el.tagName)+':outside-viewport');" +
                        "if(el.tagName!=='INPUT' && el.tagName!=='SELECT' && el.scrollWidth>el.clientWidth+2)errors.push((el.id||el.tagName)+':clipped-content');});" +
                        "return {ok:errors.length===0,errors:errors,width:width,documentWidth:document.documentElement.scrollWidth,sessionAbsent:" +
                        (isolatedRecovery ? "typeof window.VQNative==='undefined' && typeof window.VQNativeSession==='undefined'" : "VQNative.session()===null") + "};})()"));
                    geometry.put("page", route[0]); geometry.put("locale", locale);
                    geometry.put("textZoomPercent", 200); evidence.put(geometry);
                    assertTrue("Public reflow " + route[0] + " / " + locale + ": " + geometry, geometry.getBoolean("ok"));
                    assertTrue(geometry.getBoolean("sessionAbsent"));
                    // The course page enables smooth scrolling. Inspect its final
                    // position, rather than an intermediate animation frame.
                    evaluate("scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});true");
                    awaitVisualFrame();
                    JSONObject bottom = new JSONObject(evaluate("(function(){var bar=document.querySelector('#native-tabbar'),links=Array.from(document.querySelectorAll('main a,main button')).filter(function(el){return el.getClientRects().length>0;});" +
                        "var last=links[links.length-1],r=last?.getBoundingClientRect(),b=bar?.getBoundingClientRect();" +
                        "return {applicable:!!r&&!!b,ok:!r||!b||r.bottom<=b.top+1,lastBottom:r?.bottom||null,barTop:b?.top||null};})()"));
                    geometry.put("bottomReachability", bottom);
                    assertTrue("Bottom control hidden " + route[0] + " / " + locale + ": " + bottom, bottom.getBoolean("ok"));
                    if ("en".equals(locale) || "de".equals(locale)) {
                        capture("public-reflow-" + route[0].replace(".html", "") + "-" + locale + "-320css-200text-bottom.png");
                    }
                }
            }
        } finally {
            JSONObject report = new JSONObject(); report.put("cases", evidence);
            report.put("actualAndroidWebView", true); report.put("authenticatedSession", false);
            report.put("paymentOrMembershipAcceptance", false);
            try (FileOutputStream file = new FileOutputStream(new File(activity.getExternalFilesDir(null), "public-reflow-evidence.json"))) {
                file.write(report.toString(2).getBytes("UTF-8"));
            }
            instrumentation.runOnMainSync(() -> {
                WebView view = activity.getBridge().getWebView();
                ViewGroup.LayoutParams layout = view.getLayoutParams();
                layout.width = previous.get()[0]; view.setLayoutParams(layout);
                view.getSettings().setTextZoom(previous.get()[1]); view.requestLayout();
            });
            awaitVisualFrame();
        }
    }

    @Test public void uncheckedAgeNoticeRemainsReadableAndReachableWithLargeText() throws Exception {
        openPage("index.html", "en", "window.VQNativeAge?.enabled===true && VQNative.session()===null");
        double originalCssWidth = Double.parseDouble(evaluate("document.documentElement.clientWidth"));
        AtomicReference<int[]> previous = new AtomicReference<>();
        JSONArray evidence = new JSONArray();
        instrumentation.runOnMainSync(() -> {
            WebView view = activity.getBridge().getWebView();
            ViewGroup.LayoutParams layout = view.getLayoutParams();
            previous.set(new int[]{layout.width, view.getSettings().getTextZoom()});
            layout.width = (int) Math.round(view.getWidth() * 320.0 / originalCssWidth);
            view.setLayoutParams(layout);
            view.getSettings().setTextZoom(200);
            view.requestLayout();
        });
        String[][] controls = {
            {"check", "#native-age-notice .native-age-actions > button"},
            {"account", "#native-age-notice a[href*='member-login.html']"},
            {"deletion", "#native-age-notice a[href*='account-deletion.html']"}
        };
        try {
            for (String locale : LOCALES) {
                // Every navigation reinstates the real age controller. Showing
                // its unchecked prompt neither queries Play nor grants access.
                openPage("index.html", locale, "window.VQNativeAge?.enabled===true && VQNative.session()===null");
                assertEventually("Math.abs(document.documentElement.clientWidth-320)<=1.5");
                assertEquals("true", evaluate("typeof window.__vqSyntheticAgePrerequisite==='undefined' && " +
                    "VQNativeAge.state().started===false && VQNativeAge.allowed()===false"));
                assertEquals("true", evaluate("VQNativeAge.show();VQNativeAge.state().started===false"));
                assertEventually("!!document.querySelector('#native-age-notice:not([hidden])') && " +
                    "document.querySelector('#native-age-heading').textContent===VQNativeAge.message('title')");
                awaitVisualFrame();
                JSONObject geometry = new JSONObject(evaluate("(function(){var errors=[],epsilon=2,width=document.documentElement.clientWidth," +
                    "notice=document.querySelector('#native-age-notice'),outer=notice.getBoundingClientRect(),actions=notice.querySelector('.native-age-actions');" +
                    "function fail(value){errors.push(value);}function inside(r,b){return r.left>=b.left-epsilon && r.right<=b.right+epsilon && r.top>=b.top-epsilon && r.bottom<=b.bottom+epsilon;}" +
                    "if(document.documentElement.scrollWidth>width+epsilon)fail('page-overflow');" +
                    "if(outer.left<-epsilon || outer.right>width+epsilon)fail('notice-outside-viewport');" +
                    "if(notice.scrollWidth>notice.clientWidth+epsilon)fail('notice-clipped');" +
                    "Array.from(notice.querySelectorAll('h2,p,summary,button,a')).forEach(function(node){" +
                    "var closed=node.closest('details:not([open])');if(!node.getClientRects().length || (closed && node!==closed.querySelector(':scope > summary')))return;var r=node.getBoundingClientRect(),name=node.tagName;" +
                    "if(!inside(r,outer))fail(name+':outside-notice');if(node.scrollWidth>node.clientWidth+epsilon)fail(name+':clipped');" +
                    "var walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),text;while((text=walker.nextNode())){" +
                    "if(!text.textContent.trim())continue;var range=document.createRange();range.selectNodeContents(text);" +
                    "Array.from(range.getClientRects()).forEach(function(line){if(line.width>0&&line.height>0&&!inside(line,r))fail(name+':text-outside-control');});}});" +
                    "var items=Array.from(actions.children),boxes=items.map(function(node){return node.getBoundingClientRect();});" +
                    "boxes.forEach(function(a,i){if(a.width<44||a.height<44)fail('small-action-'+i);boxes.slice(i+1).forEach(function(b){" +
                    "if(!(a.right<=b.left+epsilon||b.right<=a.left+epsilon||a.bottom<=b.top+epsilon||b.bottom<=a.top+epsilon))fail('actions-overlap');});});" +
                    "var check=actions.querySelector('button'),account=actions.querySelector('a[href*=\"member-login.html\"]'),deletion=actions.querySelector('a[href*=\"account-deletion.html\"]');" +
                    "if(!check||check.disabled||check.textContent!==VQNativeAge.message('check'))fail('check-action');" +
                    "if(!account||new URL(account.href).origin!==location.origin||new URL(account.href).searchParams.get('access')!=='manage')fail('account-management-route');" +
                    "if(!deletion||new URL(deletion.href).origin!==location.origin||new URL(deletion.href).pathname!=='/account-deletion.html')fail('deletion-route');" +
                    "return {ok:errors.length===0,errors:errors,width:width,documentWidth:document.documentElement.scrollWidth," +
                    "sessionAbsent:VQNative.session()===null,ageRequestStarted:VQNativeAge.state().started,syntheticUi:true};})()"));
                geometry.put("locale", locale); geometry.put("textZoomPercent", 200); evidence.put(geometry);
                assertTrue("Age notice reflow / " + locale + ": " + geometry, geometry.getBoolean("ok"));
                assertTrue(geometry.getBoolean("sessionAbsent"));
                assertEquals(false, geometry.getBoolean("ageRequestStarted"));
                JSONArray reachable = new JSONArray();
                for (String[] control : controls) {
                    String selector = JSONObject.quote(control[1]);
                    evaluate("document.querySelector(" + selector + ").scrollIntoView({behavior:'instant',block:'center',behavior:'instant'});true");
                    awaitVisualFrame();
                    assertEventually("(function(){var node=document.querySelector(" + selector + "),r=node.getBoundingClientRect()," +
                        "x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y),style=getComputedStyle(node);" +
                        "node.focus({preventScroll:true});return !node.disabled && node.tabIndex>=0 && document.activeElement===node && " +
                        "r.width>=44 && r.height>=44 && x>=0 && x<innerWidth && y>=0 && y<innerHeight && " +
                        "style.visibility!=='hidden' && style.pointerEvents!=='none' && Number(style.opacity)>0 && " +
                        "(hit===node||node.contains(hit));})()");
                    reachable.put(control[0]);
                }
                geometry.put("focusableHitTestedControls", reachable);
                assertEquals("true", evaluate("VQNativeAge.state().started===false && VQNativeAge.allowed()===false && VQNative.session()===null"));
                if ("en".equals(locale) || "zh-CN".equals(locale) || "de".equals(locale)) {
                    evaluate("document.querySelector('#native-age-notice').scrollIntoView({behavior:'instant',block:'start',behavior:'instant'});true");
                    capture("age-notice-" + locale + "-320css-200text-top-synthetic-ui.png");
                    evaluate("document.querySelector('#native-age-notice .native-age-actions').scrollIntoView({behavior:'instant',block:'start',behavior:'instant'});true");
                    capture("age-notice-" + locale + "-320css-200text-actions-synthetic-ui.png");
                }
            }
        } finally {
            JSONObject report = new JSONObject(); report.put("cases", evidence);
            report.put("actualAndroidWebView", true); report.put("synthetic_ui", true);
            report.put("synthetic_age_prerequisite", false); report.put("real_age_signals_verified", false);
            report.put("provider_requests_performed", false); report.put("authenticatedSession", false);
            report.put("scope", "Unchecked age prompt layout, focus and hit testing only");
            try (FileOutputStream file = new FileOutputStream(new File(activity.getExternalFilesDir(null), "native-age-notice-layout-evidence.json"))) {
                file.write(report.toString(2).getBytes("UTF-8"));
            }
            instrumentation.runOnMainSync(() -> {
                WebView view = activity.getBridge().getWebView();
                ViewGroup.LayoutParams layout = view.getLayoutParams();
                layout.width = previous.get()[0]; view.setLayoutParams(layout);
                view.getSettings().setTextZoom(previous.get()[1]); view.requestLayout();
            });
            awaitVisualFrame();
        }
    }

    @Test public void memberPresentationKeepsAccountActionsVisibleAndReplacesPlanUpsell() throws Exception {
        for (String locale : new String[]{"en", "zh-CN"}) {
            openPage("member-login.html", locale, "window.VQNativeMemberState?.read().status==='signed-out' && !!document.querySelector('#account')");
            // DOM-only account fixture lets the real layout be checked. Login
            // handlers are not invoked and the native credential store is empty.
            assertEquals("true", evaluate("(function(){document.querySelector('#request').classList.add('hidden');" +
                "document.querySelector('#account').classList.remove('hidden');return VQNative.session()===null;})()"));
            memberPresentationFixture("active");
            assertMemberPresentationTabs("account", locale);
            assertEquals("true", evaluate("(function(){var actions=document.querySelector('#native-account-member-actions');" +
                "if(!actions?.getClientRects().length || actions.closest('details'))return false;" +
                "return ['/premium-library.html','/premium-curriculum.html'].every(function(path){return Array.from(actions.querySelectorAll('a')).some(function(a){" +
                "return new URL(a.href).pathname===path && a.getClientRects().length>0 && !a.closest('details:not([open])');});});})()"));
            // A late legacy account response must not replace verified or
            // uncertain shared presentation with an incorrect expired label.
            evaluate("document.querySelector('#membership-status').textContent='Not active';" +
                "document.querySelector('#membership-note').textContent='Legacy status write';true");
            assertEventually("document.querySelector('#membership-status').textContent===VQLocale.message('nativeShell.memberStatus') && " +
                "document.querySelector('#membership-note').textContent===VQLocale.message('nativeShell.memberHomeNote')");
            for (String uncertain : new String[]{"checking", "unavailable"}) {
                memberPresentationFixture(uncertain);
                String key = "checking".equals(uncertain) ? "memberChecking" : "memberUnavailable";
                assertEquals("true", evaluate("!document.querySelector('#native-account-member-actions')?.getClientRects().length && " +
                    "document.querySelector('#membership-note').textContent===VQLocale.message('nativeShell." + key + "') && VQNative.session()===null"));
            }
            memberPresentationFixture("signed-out");
            assertEquals("true", evaluate("!document.body.classList.contains('native-member') && !document.querySelector('#native-account-member-actions')?.getClientRects().length && VQNative.session()===null"));

            openPage("plans.html", locale, "window.VQNativeMemberState?.read().status==='signed-out' && " +
                "document.querySelector('#native-billing-status')?.textContent===VQNative.message('signIn') && " +
                "!!document.querySelector('#native-plan-preview')?.getClientRects().length");
            assertEquals("Signed-out plan preview / " + locale, "true", evaluate(
                "document.querySelector('#native-purchase').hidden && document.querySelector('#native-purchase').disabled && VQNative.session()===null"));
            for (String status : new String[]{"active", "checking", "unavailable"}) {
                memberPresentationFixture(status);
                assertEquals("Plan visibility / " + locale + " / " + status + ": " +
                    evaluate("JSON.stringify({visible:['.native-plan-heading','.native-benefits','#native-plan-preview','#native-offer-section'].filter(function(selector){" +
                        "return !!document.querySelector(selector)?.getClientRects().length;}),width:document.documentElement.clientWidth,documentWidth:document.documentElement.scrollWidth})"),
                    "true", evaluate("(function(){return ['.native-plan-heading','.native-benefits','#native-plan-preview','#native-offer-section'].every(function(selector){" +
                    "return !document.querySelector(selector)?.getClientRects().length;}) && VQNative.session()===null && " +
                    "document.documentElement.scrollWidth<=document.documentElement.clientWidth;})()"));
            }
            memberPresentationFixture("free");
            assertEquals("Free plan preview / " + locale, "true", evaluate("!!document.querySelector('.native-plan-heading')?.getClientRects().length && " +
                "!!document.querySelector('#native-plan-preview')?.getClientRects().length && " +
                "document.querySelector('#native-purchase').hidden && document.querySelector('#native-purchase').disabled && VQNative.session()===null"));
        }
    }

    private void awaitGuestEditorClosed() throws Exception {
        // Selecting a topic focuses the textarea. The WebView and the native
        // IME can resize independently, even when innerHeight == visualViewport.height.
        awaitVisualFrame();
        long deadline = SystemClock.uptimeMillis() + 12_000;
        long stableSince = 0, nextHide = 0;
        String previous = null;
        while (SystemClock.uptimeMillis() < deadline) {
            AtomicReference<String> window = new AtomicReference<>();
            boolean requestHide = SystemClock.uptimeMillis() >= nextHide;
            instrumentation.runOnMainSync(() -> {
                WebView view = activity.getBridge().getWebView();
                androidx.core.view.WindowInsetsCompat insets = androidx.core.view.ViewCompat.getRootWindowInsets(view);
                if (insets == null || !view.isShown() || !view.hasWindowFocus()) return;
                if (insets.isVisible(androidx.core.view.WindowInsetsCompat.Type.ime())) {
                    if (requestHide) {
                        android.view.inputmethod.InputMethodManager keyboard =
                            (android.view.inputmethod.InputMethodManager) activity.getSystemService(Context.INPUT_METHOD_SERVICE);
                        keyboard.hideSoftInputFromWindow(view.getWindowToken(), 0);
                    }
                    return;
                }
                int[] origin = new int[2];
                view.getLocationOnScreen(origin);
                window.set(origin[0] + ":" + origin[1] + ":" + view.getWidth() + ":" + view.getHeight());
            });
            if (requestHide && window.get() == null) nextHide = SystemClock.uptimeMillis() + 750;
            String viewport = evaluate("(()=>{const v=window.visualViewport;" +
                "if(document.activeElement?.matches('input,textarea')||" +
                "(v&&(v.height<innerHeight-2||Math.abs(v.offsetTop)>1)))return null;" +
                "return [innerWidth,innerHeight,scrollY,v?.height];})()");
            long now = SystemClock.uptimeMillis();
            String current = window.get() == null || viewport == null || "null".equals(viewport)
                ? null : window.get() + viewport;
            if (current == null || !current.equals(previous)) stableSince = now;
            else if (now - stableSince >= 500) return;
            previous = current;
            Thread.sleep(125);
        }
        throw new AssertionError("Guest editor or native keyboard did not settle before Send");
    }

    @Test public void guestReportsUseVisibleFieldsAndReturnAReceiptInAllTenLanguages() throws Exception {
        for (String locale : LOCALES) {
            openPage("contact.html", locale, "!!document.querySelector('#contact-form .vq-feedback-send') && !!document.querySelector('#ios-community-entry')");
            // Exercise the packaged form and Android touch handling. This isolated
            // test document captures its own requests, never opening a real ticket.
            assertEquals("true", evaluate("(()=>{window.__feedbackProbe=[];const stub=async(url,init)=>{" +
                "if(typeof url!=='string'||!url.endsWith('/functions/v1/player-feedback')||init?.method!=='POST')throw Error('Unexpected request');" +
                "const body=JSON.parse(init.body);window.__feedbackProbe.push({body,auth:new Headers(init.headers).has('Authorization')});" +
                "return new Response(JSON.stringify({ok:true,duplicate:false,ticket_reference:'VQ-1234567890ABCDEF1234',received_at:'2026-12-17T00:00:00Z'})," +
                "{status:200,headers:{'Content-Type':'application/json'}});};window.fetch=stub;return window.fetch===stub;})()"));
            String topic = "[data-support-topic=unclear_question]";
            evaluate("document.querySelector('" + topic + "').scrollIntoView({behavior:'instant',block:'center'});true");
            awaitVisualFrame();
            tapVisible(topic);
            assertEventually("document.querySelector('[data-support-topic=unclear_question]').getAttribute('aria-pressed')==='true' && " +
                "document.querySelector('#contact-form [name=question_id]').required && document.querySelector('#contact-form [name=reply_email]').value===''");
            // Remove a manually entered address before submitting as a guest.
            assertEquals("true", evaluate("(()=>{const form=document.querySelector('#contact-form form');" +
                "function edit(name,value){const field=form.elements.namedItem(name);field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));}" +
                "edit('question_id','ui:feedback-probe');edit('message','Question feedback test');" +
                "edit('reply_email','fixture@example.invalid');edit('reply_email','');document.activeElement.blur();" +
                "const send=form.querySelector('.vq-feedback-send'),events=window.__guestEvents={touch:0,click:0,submit:0};" +
                "send.addEventListener('touchstart',e=>{if(e.isTrusted)events.touch++},{capture:true,passive:true});" +
                "send.addEventListener('click',e=>{if(e.isTrusted)events.click++},true);" +
                "form.addEventListener('submit',e=>{if(e.isTrusted&&e.submitter===send)events.submit++},true);" +
                "return window.__feedbackProbe.length===0&&['question_id','message','reply_email'].every(name=>" +
                "form.elements.namedItem(name).getClientRects().length>0);})()"));
            awaitGuestEditorClosed();
            evaluate("document.querySelector('#contact-form .vq-feedback-send').scrollIntoView({behavior:'instant',block:'center'});true");
            awaitVisualFrame();
            // One delivered touch only. Observe the real submit and the rendered
            // receipt independently of the test-only transport response.
            tapVisible("#contact-form .vq-feedback-send");
            try {
                assertEventually("(()=>{const ticket=document.querySelector('#contact-form .vq-feedback-receipt:not([hidden]) .vq-feedback-ticket');" +
                    "return ticket?.textContent==='VQ-1234567890ABCDEF1234'&&ticket.dataset.ticketReference===ticket.textContent&&" +
                    "ticket.getClientRects().length>0&&getComputedStyle(ticket).visibility==='visible'&&" +
                    "document.querySelector('#contact-form form')?.hidden;})()");
                assertEquals("Trusted guest Send / " + locale, "true", evaluate(
                    "__guestEvents.touch===1&&__guestEvents.click===1&&__guestEvents.submit===1&&__feedbackProbe.length===1"));
            } catch (AssertionError failure) {
                // Counts and flags only. Never print a request, input, reply address or token.
                String stages = evaluate("JSON.stringify({touch:window.__guestEvents?.touch,click:window.__guestEvents?.click," +
                    "submit:window.__guestEvents?.submit,requests:window.__feedbackProbe?.length," +
                    "rejected:!!document.querySelector('#contact-form .vq-feedback-status.is-error')," +
                    "pending:!!document.querySelector('#contact-form .vq-feedback-send:disabled')})");
                throw new AssertionError("Guest Send / " + locale + " / " + stages, failure);
            }
            assertEquals("true", evaluate("(()=>{const entries=window.__feedbackProbe,req=entries[0],body=req.body;" +
                "return entries.length===1 && !req.auth && body.topic==='unclear_question' && body.platform==='android' && " +
                "body.locale==='" + locale + "' && body.question_id==='ui:feedback-probe' && body.message==='Question feedback test' && " +
                "!('reply_email' in body) && !('token' in body) && VQNative.session()===null && !!document.querySelector('#ios-community-entry');})()"));
        }
    }

    @Test public void optionalCommunityLinksStayLocalUntilPlayerChoosesAProfile() throws Exception {
        for (String locale : LOCALES) {
            openPage("contact.html", locale, "!!document.querySelector('#ios-community-entry')");
            evaluate("document.querySelector('#ios-community-entry').scrollIntoView({behavior:'instant',block:'center'});true");
            awaitVisualFrame();
            tapPage("#ios-community-entry", "community.html", locale,
                "location.pathname==='/community.html' && document.documentElement.lang==='" + locale + "' && " +
                "document.querySelectorAll('.community-social').length===2 && " +
                "document.title===VQCommunityCopy[VQLocale.get()].title && VQNative.session()===null");
            // No actual social account login or external navigation in CI.
            assertEquals("true", evaluate("(function(){var links=Array.from(document.querySelectorAll('.community-social'));" +
                "return links.map(function(link){return link.href;}).sort().join('|')===" +
                "'https://www.facebook.com/ViralQuizAI|https://www.instagram.com/playviralquiz/' && " +
                "links.every(function(link){return link.target==='_blank' && link.rel==='noopener noreferrer';}) && " +
                "document.querySelector('[data-community=optional]').textContent===VQCommunityCopy[VQLocale.get()].optional;})()"));
            assertEventually("!!document.querySelector('#native-tabbar [data-native-tab=home]')");
        }
    }

    @Test public void compactTabsNavigateRealPagesAndPreserveLanguageWithoutSigningIn() throws Exception {
        for (String locale : LOCALES) {
            openPage("index.html", locale, "document.body.dataset.nativeScreen==='home' && !!document.querySelector('#native-tabbar')");
            assertNativeTabs("home", locale);
            tapPage("#native-tabbar [data-native-tab='premium']", "plans.html", locale,
                "location.pathname==='/plans.html' && document.documentElement.lang==='" + locale + "' && " +
                "document.querySelector('#native-billing-status')?.textContent===VQNative.message('signIn')");
            assertNativeTabs("premium", locale);
            assertEquals("0", evaluate("document.querySelectorAll('#native-products input,#native-products button').length"));
            assertEquals("true", evaluate("document.querySelector('#native-purchase').hidden && document.querySelector('#native-purchase').disabled"));

            tapPage("#native-tabbar [data-native-tab='account']", "member-login.html", locale,
                "location.pathname==='/member-login.html' && document.documentElement.lang==='" + locale + "' && " +
                "document.body.dataset.nativeAccount==='signed-out' && !!document.querySelector('.native-password-toggle')");
            assertNativeTabs("account", locale);
            assertEquals("true", evaluate("document.querySelector('#request').getClientRects().length>0 && document.querySelector('#account').classList.contains('hidden')"));

            tapPage("#native-tabbar [data-native-tab='home']", "index.html", locale,
                "location.pathname==='/index.html' && document.documentElement.lang==='" + locale + "' && " +
                "document.body.dataset.nativeScreen==='home' && !!document.querySelector('#hero-daily-play')");
            assertNativeTabs("home", locale);
        }
        // The compact primary action still goes through the ordinary account
        // gate. Do not create a session or submit account information here.
        String dailyLocale = LOCALES[LOCALES.length - 1];
        String dailyQuiz = "en".equals(dailyLocale) || "zh-CN".equals(dailyLocale) ? "daily-adaptive" : "daily";
        tapPage("#hero-daily-play", "member-login.html", dailyLocale,
            "location.pathname==='/member-login.html' && document.body?.dataset.nativeAccount==='signed-out' && " +
            "document.documentElement.lang==='" + dailyLocale + "' && VQNative.session()===null && " +
            "(function(){var value=new URLSearchParams(location.search).get('next');if(!value)return false;" +
            "var next=new URL(value,location.href);return next.origin===location.origin && !next.username && !next.password && " +
            "next.pathname==='/index.html' && next.searchParams.get('quiz')==='" + dailyQuiz + "' && " +
            "next.searchParams.get('lang')==='" + dailyLocale + "';})()");

        // Moving an existing game button into the image grid must preserve its
        // ordinary touch handler and same-origin sign-in return route.
        openPage("index.html", "en", "document.querySelectorAll('.native-featured-games > .tile').length===6");
        String logicCard = ".native-featured-games > .tile[onclick=\"start('logic')\"]";
        evaluate("document.querySelector(" + JSONObject.quote(logicCard) + ").scrollIntoView({behavior:'instant',block:'center'});true");
        awaitVisualFrame();
        tapPage(logicCard, "member-login.html", "en",
            "location.pathname==='/member-login.html' && document.body?.dataset.nativeAccount==='signed-out' && " +
            "VQNative.session()===null && (function(){var value=new URLSearchParams(location.search).get('next');" +
            "if(!value)return false;var next=new URL(value,location.href);" +
            "return next.origin===location.origin && !next.username && !next.password && next.pathname==='/index.html' && " +
            "next.searchParams.get('quiz')==='logic' && next.searchParams.get('lang')==='en';})()");
        tapPage("#native-tabbar [data-native-tab='home']", "index.html", "en",
            "location.pathname==='/index.html' && document.body.dataset.nativeScreen==='home' && " +
            "!!document.querySelector('details.native-all-games > summary')");

        // One disclosure exposes every remaining category without another tap.
        String moreGames = "details.native-all-games > summary";
        evaluate("document.querySelector(" + JSONObject.quote(moreGames) + ").scrollIntoView({behavior:'instant',block:'center'});true");
        awaitVisualFrame();
        tapVisible(moreGames);
        assertEventually("document.querySelector('details.native-all-games').open && " +
            "document.querySelectorAll('.native-more-games > details').length===0 && " +
            "document.querySelectorAll('.native-game-category .tile').length>0 && " +
            "Array.from(document.querySelectorAll('.native-game-category .tile')).every(x=>x.getClientRects().length>0)");
        capture("home-more-games-en.png");
        evaluate("document.querySelector(" + JSONObject.quote(moreGames) + ").scrollIntoView({behavior:'instant',block:'center'});true");
        awaitVisualFrame();
        tapVisible(moreGames);
        assertEventually("!document.querySelector('details.native-all-games').open && VQNative.session()===null");
    }

    @Test public void packagedHomepageRendersAllTenLanguagesWithoutOverflow() throws Exception {
        for (String locale : LOCALES) {
            // Start on a different language so the selector must actually reload.
            openPage("index.html", locale.equals("en") ? "fr" : "en", "!!document.querySelector('select[data-locale-selector]')");
            String previousDocument = markCurrentDocument();
            assertEquals("true", evaluate("(function(){var select=document.querySelector('select[data-locale-selector]');" +
                "if(!select)return false;select.value='" + locale + "';" +
                "setTimeout(function(){select.dispatchEvent(new Event('change',{bubbles:true}));},0);return true;})()"));
            // The selector updates document.lang before reloading. Wait for the
            // newly requested URL and fully localized page before capturing it.
            awaitNewPage(previousDocument, "index.html", locale,
                "new URLSearchParams(location.search).get('lang')==='" + locale + "'" +
                " && document.documentElement.dataset.localeReady==='true'" +
                " && document.documentElement.lang==='" + locale + "'" +
                " && !!document.querySelector('#hero-title')" +
                " && document.querySelector('#hero-title').textContent.trim().length>0" +
                " && (function(){var select=document.querySelector('select[data-locale-selector]');return select && " +
                "select.value==='" + locale + "' && select.selectedOptions.length===1 && select.selectedOptions[0].textContent.trim().length>0;})()");
            assertEquals("true", evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"));
            assertEquals("false", evaluate("!!document.querySelector('.money-cta')"));
            assertDailyCardInsets();
            assertHomeArtworkAndGameCards();
            capture("home-" + locale + ".png");
        }
    }

    @Test public void packagedAccountDeletionAndPlansRenderAllTenLanguages() throws Exception {
        inspectSelectPopupsWithLightSystemTheme();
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
            assertEquals("true", evaluate("document.querySelector('[data-account-deletion-mail]').href.startsWith('mailto:admin@playviralquiz.com?subject=')"));
            capture("delete-account-" + locale + ".png");

            openPage("plans.html", locale,
                "!!document.querySelector('#native-billing-status') && " +
                "document.querySelector('#native-billing-status').textContent===VQNative.message('signIn')");
            assertEquals("true", evaluate("!!VQNative.plugin"));
            assertEquals("0", evaluate("document.querySelectorAll('#native-products input,#native-products button').length"));
            assertEquals("true", evaluate("document.querySelector('#native-purchase').hidden && document.querySelector('#native-purchase').disabled"));
            assertPlanActionContrast();
            capture("plans-" + locale + ".png");
        }
    }

    @Test public void publicSkillPathExampleWorksAndMemberPracticeRequiresSignInInAllLanguages() throws Exception {
        // This existing lesson UI test is not an Age Signals provider test.
        // A deliberately synthetic prerequisite is confined to each test page;
        // navigating away restores the real fail-closed production controller.
        JSONObject fixture = new JSONObject(); fixture.put("synthetic_age_prerequisite", true);
        fixture.put("real_age_signals_verified", false);
        fixture.put("scope", "Public lesson UI and ordinary account gate; use JUnit for the result");
        try (FileOutputStream file = new FileOutputStream(new File(activity.getExternalFilesDir(null), "skill-path-age-fixture.json"))) {
            file.write(fixture.toString(2).getBytes("UTF-8"));
        }
        System.out.println("VQ_SKILL_PATH_FIXTURE synthetic_age_prerequisite=true real_age_signals_verified=false");
        for (String locale : LOCALES) {
            openPage("premium-curriculum.html", locale,
                "typeof VQTrainingContent==='object' && document.querySelectorAll('.track-card').length===6");
            boolean memberLocaleAvailable = !"zh-TW".equals(locale) && !"id".equals(locale) && !"ko".equals(locale);
            assertEquals("Private locale availability / " + locale, Boolean.toString(memberLocaleAvailable),
                evaluate("VQLocale.supportsMemberLocale()"));
            assertEventually("document.documentElement.lang===" + JSONObject.quote(locale) + " && document.querySelector(" +
                JSONObject.quote(memberLocaleAvailable ? "#training-access p" : "#training-status") + ")?.textContent===VQLocale.message('training." +
                (memberLocaleAvailable ? "signInNote" : "languageUnavailable") + "')");
            assertEquals("true", evaluate("(function(){if(!window.VQNativeAge?.enabled || VQNative.session()!==null)return false;" +
                "window.__vqSyntheticAgePrerequisite=true;window.VQNativeAge=Object.freeze(Object.assign({},window.VQNativeAge,{" +
                "enabled:true,allowed:function(){return true;},require:function(){return true;}," +
                "ensure:function(){return Promise.resolve(true);},guard:function(){return Promise.resolve(0);},assertCurrent:function(){},show:function(){}," +
                "state:function(){return {allowed:true,reason:'synthetic-prerequisite',required:null,started:false,revision:0};}}));" +
                "return window.__vqSyntheticAgePrerequisite===true && VQNative.session()===null;})()"));
            // Use the ordinary localized card button. The public worked example
            // needs no account and is distinct from authenticated member practice.
            assertEquals("true", evaluate("(function(){" +
                "var title=VQTrainingContent.getTrack('logic','" + locale + "').title;" +
                "var card=Array.from(document.querySelectorAll('.track-card')).find(function(item){" +
                "return item.querySelector('h3').textContent===title;});" +
                "if(!card)return false;card.querySelector('button').click();return true;})()"));
            assertEventually("new URLSearchParams(location.search).get('track')==='logic' && " +
                "new URLSearchParams(location.search).get('unit')==='logic-ordering' && " +
                "!document.querySelector('#training-workspace').hidden && " +
                "document.querySelectorAll('.course-units button').length===3 && " +
                "document.querySelectorAll('.worked-example ol li').length>0 && " +
                "document.querySelectorAll('.lesson-check .answers button').length===4");
            assertEquals("true", evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"));
            capture("skill-path-logic-" + locale + ".png");

            // Select a real public answer, then inspect the feedback produced by
            // the shipped app. Do not insert questions, sessions or entitlement.
            evaluate("document.querySelector('.lesson-check .answers button').click();true");
            assertEventually("!!document.querySelector('.lesson-check .feedback strong') && " +
                "document.querySelectorAll('.lesson-check .feedback p').length===2 && " +
                "Array.from(document.querySelectorAll('.lesson-check .answers button')).every(function(button){return button.disabled;})");
            assertEquals("true", evaluate("document.querySelector('.lesson-check .feedback p').textContent===" +
                "VQTrainingContent.getLessons('logic','" + locale + "')[0].demo.explanation"));
            assertEquals("1", evaluate("document.querySelectorAll('.lesson-check .answers button.correct').length"));
            assertEquals("true", evaluate("VQNative.session()===null"));
            assertEquals("true", evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"));
            evaluate("document.querySelector('.lesson-check .feedback').scrollIntoView({behavior:'instant',block:'center'});true");
            capture("skill-path-feedback-" + locale + ".png");

            String practiceLocale = locale;
            if (!"en".equals(locale) && !"zh-CN".equals(locale)) {
                // Exercise the public teaching view in each configured UI locale.
                // Without an authenticated course overview, this public preview
                // offers the bundled EN/ZH practice choices. Use its real language
                // switch; this does not assert private content exists in this locale.
                assertEquals("true", evaluate("document.querySelector('.unit-language-note').textContent===" +
                    "VQLocale.message('training.unitLanguages')"));
                assertEquals("0", evaluate("document.querySelectorAll('.unit-practice .unit-round').length"));
                assertEquals("true", evaluate("(function(){" +
                    "var buttons=Array.from(document.querySelectorAll('.unit-language-availability button'));" +
                    "return buttons.length===2 && ['switchEnglish','switchChinese'].every(function(key){" +
                    "return buttons.some(function(item){return !item.disabled && item.textContent===VQLocale.message('training.'+key);});});})()"));
                assertEquals("0", evaluate("document.querySelectorAll('#training-options').length"));
                assertEquals("true", evaluate("VQNative.session()===null"));
                evaluate("document.querySelector('.unit-language-availability').scrollIntoView({behavior:'instant',block:'center'});true");
                capture("skill-path-language-choice-" + locale + ".png");
                assertEquals("true", evaluate("(function(){" +
                    "var button=Array.from(document.querySelectorAll('.unit-language-availability button')).find(function(item){" +
                    "return item.textContent===VQLocale.message('training.switchEnglish');});" +
                    "if(!button || button.disabled)return false;" +
                    "setTimeout(function(){button.click();},0);return true;})()"));
                practiceLocale = "en";
                assertEventually("location.pathname==='/premium-curriculum.html' && " +
                    "new URLSearchParams(location.search).get('lang')==='en' && " +
                    "new URLSearchParams(location.search).get('track')==='logic' && " +
                    "new URLSearchParams(location.search).get('unit')==='logic-ordering' && " +
                    "document.documentElement.dataset.localeReady==='true' && document.documentElement.lang==='en' && " +
                    "document.querySelectorAll('.unit-practice .unit-round').length===2");
            }
            assertEquals("true", evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"));
            assertEquals("true", evaluate("(function(){" +
                "var label=VQLocale.message('training.guidedFive');" +
                "var button=Array.from(document.querySelectorAll('.unit-practice .unit-round button')).find(function(item){return item.textContent===label;});" +
                "if(!button || button.disabled)return false;button.click();return true;})()"));
            assertEventually("document.querySelector('#training-access p').textContent===VQLocale.message('training.signInNote') && " +
                "!!document.querySelector('#training-access a[href*=\"member-login.html\"]')");
            assertEquals("0", evaluate("document.querySelectorAll('#training-options').length"));
            assertEquals("true", evaluate("VQNative.session()===null"));
            assertEquals("true", evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"));
            capture("skill-path-signin-gate-" +
                (locale.equals(practiceLocale) ? locale : locale + "-to-" + practiceLocale) + ".png");
            // Follow the real sign-in link and keep the selected unit and track
            // as its continuation; never submit credentials or request an email.
            evaluate("document.querySelector('#training-access a[href*=\"member-login.html\"]').click();true");
            assertEventually("location.pathname==='/member-login.html' && " +
                "document.documentElement.dataset.localeReady==='true' && " +
                "document.documentElement.lang==='" + practiceLocale + "' && " +
                "!!document.querySelector('.native-password-toggle') && " +
                "new URLSearchParams(location.search).get('next')==='premium-curriculum.html?track=logic&unit=logic-ordering'");
            assertEquals("\"https://localhost\"", evaluate("location.origin"));
            assertEquals("true", evaluate("VQNative.session()===null"));
        }
    }

    @Test public void launcherUsesBundledHttpsOriginAndPreservesBackHandling() throws Exception {
        assertEquals("\"https://localhost\"", evaluate("location.origin"));
        assertEquals("true", evaluate("typeof window.Capacitor==='object'"));
        assertEventually("!!window.VQNativeSession && typeof VQNativeSession.ready?.then==='function'");
        evaluate("window.__vqSessionBridgeState='pending';" +
            "var sessionPlugin=Capacitor.registerPlugin?.('ViralQuizSession')||Capacitor.Plugins?.ViralQuizSession;" +
            "Promise.all([VQNativeSession.ready,sessionPlugin.load()]).then(function(values){" +
            "var saved=values[1];window.__vqSessionBridgeState=(saved.session===null && typeof saved.revision==='string' && " +
            "saved.revision.length===36 && VQNative.session()===null)?'ready':'invalid';" +
            "},function(){window.__vqSessionBridgeState='failed';});true");
        assertEventually("window.__vqSessionBridgeState==='ready'");
        evaluate("delete window.__vqSessionBridgeState;true");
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
