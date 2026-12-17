package com.playviralquiz.mobile;

import static org.junit.Assert.assertTrue;
import android.accessibilityservice.AccessibilityService;
import android.app.Instrumentation;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.os.Build;
import android.os.Bundle;
import android.preference.PreferenceManager;
import android.view.accessibility.AccessibilityNodeInfo;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import com.google.ads.mediation.admob.AdMobAdapter;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdapterResponseInfo;
import com.google.android.gms.ads.AgeRestrictedTreatment;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;
import com.google.android.gms.ads.ResponseInfo;
import com.google.android.gms.ads.initialization.AdapterStatus;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Locale;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Actual Google SDK probe in androidTest only. NOT the product ad journey. */
@RunWith(AndroidJUnit4.class)
public final class ViralQuizAdsSdkTest {
    private static final String DEMO_APP = "ca-app-pub-3940256099942544~3347511713";
    private static final String DEMO_UNIT = "ca-app-pub-3940256099942544/1033173712";
    private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();

    // VQNativeSession.read() also returns null while the encrypted store is
    // loading. A pending or failed restore must never establish a guest.
    // The document-local marker contains one boolean, never credentials.
    private static final String SIGNED_OUT_JS =
        "(()=>{const s=window.VQNativeSession,d=document;" +
        "if(location.origin!=='https://localhost'||d.readyState!=='complete'||d.visibilityState!=='visible'||" +
        "d.documentElement.dataset.localeReady!=='true'||!d.querySelector('#hero-title')||!s)return false;" +
        "const key=Symbol.for('vq.sdkTest.restore');" +
        "if(!d[key]){const state={ready:false};d[key]=state;" +
        "const reset=()=>{if(d[key]===state)delete d[key]};" +
        "d.addEventListener('visibilitychange',reset,{once:true});" +
        "window.addEventListener('pagehide',reset,{once:true});" +
        "s.ready.then(()=>{state.ready=true},()=>{});return false;}" +
        "return d[key].ready&&s.read()===null;})()";

    private boolean testLabel(AccessibilityNodeInfo node) {
        if (node == null) return false;
        if (node.isVisibleToUser()) {
            String text = String.valueOf(node.getText()) + " " + String.valueOf(node.getContentDescription());
            if (text.toLowerCase(Locale.ROOT).contains("test ad")) return true;
        }
        for (int i = 0; i < node.getChildCount(); i++) if (testLabel(node.getChild(i))) return true;
        return false;
    }

    private static String gdprSignal(Object value) {
        if (value == null) return "MISSING";
        if (!(value instanceof Integer)) return "INVALID";
        return ((Integer) value) == 0 ? "ZERO" : ((Integer) value) == 1 ? "ONE" : "INVALID";
    }

    /** Bounded observations only: never export preference values or infer a region. */
    private static JSONObject umpSignals(String before, String observation,
                                         ConsentInformation consent, Map<String, ?> preferences) {
        boolean observed = "observed".equals(observation);
        Map<String, Object> safe = new LinkedHashMap<>();
        safe.put("scope", "sample_publisher_observation_only");
        safe.put("debug_geography_enabled", false);
        safe.put("production_admission_verified", false);
        safe.put("observation_status", observation);
        safe.put("gdpr_signal_before", before);
        safe.put("gdpr_signal_after", observed ? gdprSignal(preferences.get("IABTCF_gdprApplies")) : "NOT_OBSERVED");
        safe.put("can_request_ads", observed && consent.canRequestAds());
        safe.put("privacy_options_status", observed ? consent.getPrivacyOptionsRequirementStatus().name() : "NOT_OBSERVED");
        safe.put("form_available", observed && consent.isConsentFormAvailable());
        safe.put("tc_string_present", observed && preferences.containsKey("IABTCF_TCString"));
        safe.put("purpose_consents_present", observed && preferences.containsKey("IABTCF_PurposeConsents"));
        safe.put("vendor_consents_present", observed && preferences.containsKey("IABTCF_VendorConsents"));
        Object gpp = observed ? preferences.get("IABGPP_GppSID") : null;
        Object us = observed ? preferences.get("IABUSPrivacy_String") : null;
        safe.put("gpp_signal_present", observed && preferences.containsKey("IABGPP_GppSID"));
        safe.put("gpp_signal_recognized", gpp != null && ("-1".equals(gpp) || "2".equals(gpp)));
        safe.put("us_privacy_signal_present", observed && preferences.containsKey("IABUSPrivacy_String"));
        safe.put("us_privacy_signal_recognized", "1---".equals(us));
        safe.put("product_consent_policy_allows", observed && ViralQuizConsentPolicy.allows(preferences,
            consent.getConsentStatus() == ConsentInformation.ConsentStatus.NOT_REQUIRED,
            consent.getConsentStatus() == ConsentInformation.ConsentStatus.OBTAINED));
        return new JSONObject(safe);
    }

    private static JSONObject umpResult(boolean updated, int status, int error, JSONObject signals) {
        Map<String, Object> safe = new LinkedHashMap<>();
        safe.put("ump_update_succeeded", updated); safe.put("ump_consent_status", status);
        safe.put("ump_error_code", error); safe.put("ump_signals", signals);
        return new JSONObject(safe);
    }

    private static String messageKind(String message) {
        if (message == null || message.length() > 512) return "other";
        switch (message.trim().toLowerCase(Locale.ROOT)) {
            case "no fill": case "no fill.": return "no_fill";
            case "no ad config": case "no ad config.": return "no_ad_config";
            case "network error": case "network error.": return "network_error";
            case "internal error": case "internal error.": return "internal_error";
            case "invalid request": case "invalid request.": return "invalid_request";
            case "account not approved yet": case "account not approved yet.": return "account_not_approved";
            case "request timed out": case "request timed out.": return "timeout";
            default: return "other";
        }
    }

    /** Never export a raw message, response ID, adapter credentials or request URL. */
    private static JSONObject errorDetails(AdError error) {
        Map<String, Object> safe = new LinkedHashMap<>();
        safe.put("present", error != null);
        safe.put("domain", error == null ? "none" : MobileAds.ERROR_DOMAIN.equals(error.getDomain())
            ? "google_mobile_ads" : "com.google.android.gms.ads.internal".equals(error.getDomain())
            ? "google_internal" : AdError.UNDEFINED_DOMAIN.equals(error.getDomain()) ? "undefined" : "other");
        int code = error == null ? -1 : error.getCode();
        safe.put("code", code >= 0 && code <= 100 ? code : error == null ? -1 : -2);
        safe.put("message_kind", error == null ? "none" : messageKind(error.getMessage()));
        return new JSONObject(safe);
    }

    private static JSONObject initializationDetails(String observation, Map<String, AdapterStatus> adapters) {
        int count = -1, ready = -1;
        if ("observed".equals(observation)) {
            try {
                if (adapters == null || adapters.size() > 64) throw new IllegalStateException();
                count = adapters.size(); ready = 0;
                for (AdapterStatus adapter : adapters.values()) {
                    if (adapter.getInitializationState() == AdapterStatus.State.READY) ready++;
                }
            } catch (RuntimeException ignored) {
                observation = "read_failed"; count = -1; ready = -1;
            }
        }
        Map<String, Object> safe = new LinkedHashMap<>();
        safe.put("observation_status", observation); safe.put("adapter_count", count); safe.put("ready_count", ready);
        return new JSONObject(safe);
    }

    private static JSONObject loadDetails(String observation, LoadAdError error, ResponseInfo response) {
        Map<String, Object> safe = new LinkedHashMap<>();
        safe.put("observation_status", observation);
        safe.put("error", errorDetails(null)); safe.put("cause", errorDetails(null));
        safe.put("response_present", false); safe.put("response_id_present", false);
        safe.put("adapter_count", 0); safe.put("adapter_error_count", 0); safe.put("google_adapter_present", false);
        safe.put("first_adapter_error", errorDetails(null));
        if ("failed".equals(observation) || "loaded".equals(observation)) {
            try {
                safe.put("error", errorDetails(error));
                safe.put("cause", errorDetails(error == null ? null : error.getCause()));
                safe.put("response_present", response != null);
                if (response != null) {
                    String responseId = response.getResponseId();
                    safe.put("response_id_present", responseId != null && !responseId.isEmpty());
                    java.util.List<AdapterResponseInfo> adapters = response.getAdapterResponses();
                    if (adapters == null || adapters.size() > 64) throw new IllegalStateException();
                    safe.put("adapter_count", adapters.size());
                    int errors = 0;
                    for (AdapterResponseInfo adapter : adapters) {
                        if ("com.google.ads.mediation.admob.AdMobAdapter".equals(adapter.getAdapterClassName()))
                            safe.put("google_adapter_present", true);
                        AdError failure = adapter.getAdError();
                        if (failure != null) {
                            if (errors == 0) safe.put("first_adapter_error", errorDetails(failure));
                            errors++;
                        }
                    }
                    safe.put("adapter_error_count", errors);
                }
            } catch (RuntimeException ignored) { return loadDetails("read_failed", null, null); }
        }
        return new JSONObject(safe);
    }

    @Test public void realGoogleDemoRendersAndDismisses() throws Exception {
        assertTrue("VQ_AD_SDK_EMULATOR_ONLY", Build.HARDWARE.equals("ranchu") || Build.HARDWARE.equals("goldfish"));
        assertTrue("VQ_AD_SDK_TEST_BUILD_ONLY", BuildConfig.DEBUG && BuildConfig.VQ_ADS_ENABLED
            && "test".equals(BuildConfig.VQ_ADS_MODE) && DEMO_UNIT.equals(BuildConfig.VQ_ADMOB_INTERSTITIAL_ID)
            && !BuildConfig.VQ_LICENSE_TEST_PURCHASES && !BuildConfig.VQ_PRODUCTION_PURCHASES);
        ApplicationInfo info = instrumentation.getTargetContext().getPackageManager().getApplicationInfo(
            "com.playviralquiz.mobile", PackageManager.GET_META_DATA);
        assertTrue("VQ_AD_SDK_DEMO_APP_ONLY", DEMO_APP.equals(info.metaData.getString("com.google.android.gms.ads.APPLICATION_ID")));
        Intent intent = new Intent(instrumentation.getTargetContext(), MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        MainActivity activity = (MainActivity) instrumentation.startActivitySync(intent);
        File directory = new File(activity.getExternalFilesDir(null), "sdk-ad-evidence");
        assertTrue("VQ_AD_SDK_EVIDENCE_DIR", directory.isDirectory() || directory.mkdir());
        AtomicBoolean shown = new AtomicBoolean(), impression = new AtomicBoolean(), dismissed = new AtomicBoolean();
        AtomicInteger clicks = new AtomicInteger(), loadError = new AtomicInteger(-1), showError = new AtomicInteger(-1);
        AtomicReference<JSONObject> umpPending = new AtomicReference<>(umpResult(false, -1, -1,
            umpSignals("NOT_OBSERVED", "not_observed", null, null)));
        AtomicReference<JSONObject> initialization = new AtomicReference<>(initializationDetails("not_observed", null));
        AtomicReference<String> testDevice = new AtomicReference<>("NOT_OBSERVED");
        AtomicReference<JSONObject> loadObservation = new AtomicReference<>(loadDetails("not_observed", null, null));
        JSONObject umpObservation = umpPending.get();
        boolean label = false, passed = false;
        String stage = "signed_out_preflight";
        // Private correlation only. No PID, nonce or raw log is exported as evidence.
        String logcatNonce = InstrumentationRegistry.getArguments().getString("vqSdkLogcatNonce", "");
        boolean logcatScoped = false;
        if (logcatNonce.matches("[0-9a-f]{32}")) {
            try {
                android.util.Log.i("VQAdsSdkScope", "BEGIN " + logcatNonce);
                logcatScoped = true;
            } catch (RuntimeException ignored) { /* Diagnostics cannot change acceptance. */ }
        }
        try {
            CountDownLatch page = new CountDownLatch(1);
            AtomicBoolean signedOut = new AtomicBoolean();
            long homeDeadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(45);
            while (System.nanoTime() < homeDeadline) {
                CountDownLatch observation = new CountDownLatch(1);
                // Do not issue a script into the initial blank / loading document.
                // Only start the existing 5s callback check after the packaged
                // WebView has loaded. Startup stays inside the 45s home budget.
                instrumentation.runOnMainSync(() -> {
                    if (!ViralQuizNativeOrigin.trusted(activity.getBridge())
                            || activity.getBridge().getWebView().getProgress() != 100) {
                        observation.countDown();
                        return;
                    }
                    activity.getBridge().getWebView().evaluateJavascript(SIGNED_OUT_JS, value -> {
                        signedOut.set("true".equals(value)); observation.countDown();
                    });
                });
                long remaining = homeDeadline - System.nanoTime();
                assertTrue("VQ_AD_SDK_WEBVIEW_RESPONSE", remaining > 0
                    && observation.await(Math.min(remaining, TimeUnit.SECONDS.toNanos(5)), TimeUnit.NANOSECONDS));
                if (signedOut.get()) { page.countDown(); break; }
                Thread.sleep(150);
            }
            assertTrue("VQ_AD_SDK_NO_ACCOUNT", System.nanoTime() < homeDeadline
                && page.getCount() == 0 && signedOut.get());
            // This separate probe calls the actual AARs directly, only with
            // Google's demo IDs. No entitlement envelope or frequency value is
            // changed, and no app-controller acceptance is claimed.
            stage = "ump_probe";
            CountDownLatch umpDone = new CountDownLatch(1);
            instrumentation.runOnMainSync(() -> {
                ConsentInformation consent = UserMessagingPlatform.getConsentInformation(activity);
                consent.reset(); // A fresh signed-out test emulator, never product code.
                String initial;
                try { initial = gdprSignal(PreferenceManager.getDefaultSharedPreferences(activity)
                    .getAll().get("IABTCF_gdprApplies")); }
                catch (RuntimeException ignored) { initial = "READ_FAILED"; }
                final String before = initial;
                umpPending.set(umpResult(false, -1, -1, umpSignals(before, "not_observed", null, null)));
                consent.requestConsentInfoUpdate(activity, new ConsentRequestParameters.Builder()
                    .setTagForUnderAgeOfConsent(true).build(), () -> {
                        JSONObject signals;
                        try { signals = umpSignals(before, "observed", consent,
                            PreferenceManager.getDefaultSharedPreferences(activity).getAll()); }
                        catch (RuntimeException ignored) { signals = umpSignals(before, "read_failed", null, null); }
                        umpPending.set(umpResult(true, consent.getConsentStatus(), -1, signals));
                        umpDone.countDown();
                    }, error -> {
                        umpPending.set(umpResult(false, -1, error.getErrorCode(), umpSignals(before, "not_observed", null, null)));
                        umpDone.countDown();
                    });
            });
            umpDone.await(20, TimeUnit.SECONDS);
            // Freeze one callback snapshot before GMA initialization. Late UMP
            // completion cannot mix fresh signals into an earlier timeout.
            umpObservation = umpPending.get();
            // A sample App ID does not establish our publisher's CMP message.
            // Retain that independent provider outcome without inventing consent.
            stage = "initialize";
            CountDownLatch initialized = new CountDownLatch(1);
            instrumentation.runOnMainSync(() -> {
                MobileAds.setRequestConfiguration(new RequestConfiguration.Builder()
                    .setAgeRestrictedTreatment(AgeRestrictedTreatment.CHILD)
                    .setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_PG).build());
                MobileAds.initialize(activity, status -> {
                    try { initialization.set(initializationDetails("observed", status.getAdapterStatusMap())); }
                    catch (RuntimeException ignored) { initialization.set(initializationDetails("read_failed", null)); }
                    finally { initialized.countDown(); }
                });
            });
            assertTrue("VQ_AD_SDK_INITIALIZATION", initialized.await(30, TimeUnit.SECONDS));
            stage = "load";
            CountDownLatch loaded = new CountDownLatch(1);
            AtomicReference<InterstitialAd> inventory = new AtomicReference<>();
            instrumentation.runOnMainSync(() -> {
                Bundle privacy = new Bundle(); privacy.putString("npa", "1");
                AdRequest request = new AdRequest.Builder().addNetworkExtrasBundle(AdMobAdapter.class, privacy).build();
                try { testDevice.set(request.isTestDevice(activity) ? "TRUE" : "FALSE"); }
                catch (RuntimeException ignored) { testDevice.set("READ_FAILED"); }
                InterstitialAd.load(activity, DEMO_UNIT, request, new InterstitialAdLoadCallback() {
                    @Override public void onAdLoaded(InterstitialAd ad) {
                        inventory.set(ad);
                        try { loadObservation.set(loadDetails("loaded", null, ad.getResponseInfo())); }
                        catch (RuntimeException ignored) { loadObservation.set(loadDetails("read_failed", null, null)); }
                        finally { loaded.countDown(); }
                    }
                    @Override public void onAdFailedToLoad(LoadAdError error) {
                        loadError.set(error.getCode());
                        try { loadObservation.set(loadDetails("failed", error, error.getResponseInfo())); }
                        catch (RuntimeException ignored) { loadObservation.set(loadDetails("read_failed", null, null)); }
                        finally { loaded.countDown(); }
                    }
                });
            });
            assertTrue("VQ_AD_SDK_LOAD_CALLBACK", loaded.await(45, TimeUnit.SECONDS));
            assertTrue("VQ_AD_SDK_REAL_INVENTORY", inventory.get() != null && loadError.get() == -1);
            stage = "show";
            CountDownLatch closed = new CountDownLatch(1);
            instrumentation.runOnMainSync(() -> {
                inventory.get().setFullScreenContentCallback(new FullScreenContentCallback() {
                    @Override public void onAdShowedFullScreenContent() { shown.set(true); }
                    @Override public void onAdImpression() { impression.set(true); }
                    @Override public void onAdClicked() { clicks.incrementAndGet(); }
                    @Override public void onAdDismissedFullScreenContent() { dismissed.set(true); closed.countDown(); }
                    @Override public void onAdFailedToShowFullScreenContent(AdError error) { showError.set(error.getCode()); closed.countDown(); }
                });
                inventory.get().show(activity);
            });
            long visibleDeadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(30);
            while (System.nanoTime() < visibleDeadline && showError.get() == -1) {
                label = testLabel(instrumentation.getUiAutomation().getRootInActiveWindow());
                if (shown.get() && impression.get() && label) break;
                Thread.sleep(150);
            }
            assertTrue("VQ_AD_SDK_SHOW_AND_IMPRESSION", shown.get() && impression.get() && showError.get() == -1);
            assertTrue("VQ_AD_SDK_TEST_AD_LABEL", label);
            Bitmap image = instrumentation.getUiAutomation().takeScreenshot();
            assertTrue("VQ_AD_SDK_SCREENSHOT", image != null && image.getWidth() >= 320 && image.getHeight() >= 480);
            try (FileOutputStream output = new FileOutputStream(new File(directory, "google-demo-interstitial.png"))) {
                assertTrue("VQ_AD_SDK_SCREENSHOT_WRITE", image.compress(Bitmap.CompressFormat.PNG, 100, output));
            } finally { image.recycle(); }
            stage = "dismiss";
            // Only Android Back, never an ad destination or a store/install CTA.
            for (int attempt = 0; attempt < 15 && !dismissed.get(); attempt++) {
                instrumentation.getUiAutomation().performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK);
                closed.await(2, TimeUnit.SECONDS);
            }
            assertTrue("VQ_AD_SDK_DISMISSED", dismissed.get() && clicks.get() == 0);
            passed = true; stage = "complete";
        } finally {
            if (!passed && logcatScoped) {
                try {
                    android.util.Log.i("VQAdsSdkScope", "END " + logcatNonce);
                    JSONObject scope = new JSONObject().put("version", 1)
                        .put("probe", "realGoogleDemoRendersAndDismisses_failure")
                        .put("nonce", logcatNonce).put("pid", android.os.Process.myPid());
                    Files.write(new File(instrumentation.getTargetContext().getFilesDir(), "sdk-logcat-scope.json").toPath(),
                        scope.toString().getBytes(StandardCharsets.UTF_8));
                } catch (Exception ignored) { /* Missing scope remains unavailable, never guessed. */ }
            }
            JSONObject evidence = new JSONObject().put("scope", "google_demo_sdk_probe_only").put("stage", stage)
                .put("sdk_version", MobileAds.getVersion().toString()).put("demo_app_id", DEMO_APP).put("demo_unit_id", DEMO_UNIT)
                .put("shown_callback", shown.get()).put("impression_callback", impression.get()).put("test_ad_label_visible", label)
                .put("dismissed_callback", dismissed.get()).put("ad_clicks", clicks.get()).put("load_error_code", loadError.get())
                .put("show_error_code", showError.get()).put("ump_update_succeeded", umpObservation.getBoolean("ump_update_succeeded"))
                .put("ump_consent_status", umpObservation.getInt("ump_consent_status"))
                .put("ump_error_code", umpObservation.getInt("ump_error_code")).put("ump_signals", umpObservation.getJSONObject("ump_signals"))
                .put("sdk_diagnostics", new JSONObject().put("scope", "google_demo_sdk_diagnostics_only")
                    .put("initialization", initialization.get()).put("request_is_test_device", testDevice.get())
                    .put("load", loadObservation.get()))
                .put("under_age_of_consent", true).put("account_login_performed", false)
                .put("product_ad_journey_verified", false).put("publisher_cmp_verified", false).put("passed", passed);
            Files.write(new File(directory, "sdk.json").toPath(), evidence.toString().getBytes(StandardCharsets.UTF_8));
            instrumentation.runOnMainSync(activity::finish);
        }
    }
}
