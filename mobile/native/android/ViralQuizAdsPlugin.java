package com.playviralquiz.mobile;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.time.LocalDate;
import java.util.UUID;
import java.util.function.BooleanSupplier;

/** Optional, explicitly called ads bridge. Unknown member state always means no ads. */
@CapacitorPlugin(name = "ViralQuizAds")
public final class ViralQuizAdsPlugin extends Plugin {
    private static final String PROCESS_SESSION = UUID.randomUUID().toString();
    private static final long PROCESS_STARTED = SystemClock.elapsedRealtime();
    private static long lastReservedAt = -1;
    private ViralQuizAdsDriver driver;
    private SharedPreferences pacing;
    private boolean foreground = true;
    private boolean closed;
    private String checkedAt;
    private boolean eligibilityApproved;

    @Override public void load() {
        // No reference to a Google SDK occurs while registering or reading readiness.
        pacing = getContext().getSharedPreferences("vq_ad_pacing", Context.MODE_PRIVATE);
        if (configured() && !pacing.contains("first_session"))
            pacing.edit().putString("first_session", PROCESS_SESSION).commit();
    }

    private boolean configured() {
        return BuildConfig.VQ_ADS_ENABLED
            && ("test".equals(BuildConfig.VQ_ADS_MODE) || "production".equals(BuildConfig.VQ_ADS_MODE));
    }

    private boolean firstSession() {
        return pacing == null || PROCESS_SESSION.equals(pacing.getString("first_session", PROCESS_SESSION));
    }

    private JSObject state(String state, String reason) {
        JSObject out = new JSObject().put("platform", "android").put("mode", BuildConfig.VQ_ADS_MODE)
            .put("configured", configured()).put("firstSession", firstSession()).put("state", state);
        if (reason != null) out.put("reason", reason);
        return out;
    }

    private void skipped(PluginCall call, String reason) { call.resolve(state("skipped", reason)); }

    private boolean baseAllowed(PluginCall call) {
        if (!ViralQuizNativeOrigin.trusted(getBridge())) { skipped(call, "untrusted_origin"); return false; }
        if (!configured()) { skipped(call, "disabled"); return false; }
        Activity activity = getActivity();
        if (closed || !foreground || activity == null || activity.isFinishing() || activity.isDestroyed()
                || !activity.hasWindowFocus()) { skipped(call, "not_foreground"); return false; }
        return true;
    }

    private boolean eligible(PluginCall call) {
        if (!baseAllowed(call)) return false;
        JSObject envelope = call.getObject("entitlement");
        eligibilityApproved = envelope != null && Boolean.TRUE.equals(envelope.opt("ok"))
            && envelope.opt("isAdFree") instanceof Boolean && envelope.opt("activeMembership") instanceof Boolean
            && ViralQuizAdsPolicy.eligible(BuildConfig.VQ_ADS_MODE,
                Boolean.TRUE.equals(envelope.opt("verified")), envelope.optBoolean("isAdFree", true),
                envelope.optBoolean("activeMembership", true), envelope.optString("reason", ""),
                envelope.optString("environment", ""), envelope.optString("checkedAt", ""), System.currentTimeMillis());
        checkedAt = eligibilityApproved ? envelope.optString("checkedAt") : null;
        if (!eligibilityApproved) {
            if (driver != null) driver.discard();
            skipped(call, "entitlement_unverified_or_ad_free"); return false;
        }
        if (firstSession()) { skipped(call, "first_session"); return false; }
        // The native reservation can outlive a failed presentation or WebView
        // storage. Respect that independent limit before requesting inventory.
        if (reservationsToday(LocalDate.now().toString()) >= ViralQuizAdsPolicy.DAILY_CAP) {
            clear(); skipped(call, "daily_cap"); return false;
        }
        return true;
    }

    private int reservationsToday(String today) {
        try {
            return ViralQuizAdsPolicy.reservationsToday(today, pacing.getString("day", null),
                pacing.getInt("count", pacing.contains("day") ? ViralQuizAdsPolicy.DAILY_CAP : 0));
        } catch (RuntimeException invalidLedger) { return ViralQuizAdsPolicy.DAILY_CAP; }
    }

    private boolean mayRunDriver() {
        return !closed && foreground && eligibilityApproved && configured()
            && ViralQuizNativeOrigin.trusted(getBridge()) && ViralQuizAdsPolicy.fresh(checkedAt, System.currentTimeMillis());
    }

    private boolean mayManagePrivacy() {
        Activity activity = getActivity();
        return !closed && foreground && configured() && ViralQuizNativeOrigin.trusted(getBridge())
            && activity != null && !activity.isFinishing() && !activity.isDestroyed();
    }

    private boolean ensureDriver(PluginCall call) {
        if (driver != null) return true;
        try {
            // The implementation and its dependencies are excluded from disabled builds.
            Class<?> implementation = Class.forName("com.playviralquiz.mobile.ViralQuizGmaAdsDriver");
            driver = (ViralQuizAdsDriver) implementation.getConstructor(Activity.class, BooleanSupplier.class)
                .newInstance(getActivity(), (BooleanSupplier) this::mayRunDriver);
            return true;
        } catch (Exception error) { skipped(call, "sdk_unavailable"); return false; }
    }

    @PluginMethod public void readiness(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            if (!ViralQuizNativeOrigin.trusted(getBridge())) { skipped(call, "untrusted_origin"); return; }
            JSObject out = state(configured() ? "not_initialized" : "disabled", null)
                .put("consentReady", false).put("privacyOptionsRequired", false).put("interstitialReady", false);
            if (driver != null) {
                JSObject current = driver.readiness();
                for (String key : new String[]{"state", "consentReady", "privacyOptionsRequired", "interstitialReady"})
                    out.put(key, current.opt(key));
            }
            call.resolve(out);
        });
    }

    @PluginMethod public void requestConsent(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            if (eligible(call) && ensureDriver(call))
                driver.requestConsent(Boolean.TRUE.equals(call.getBoolean("allowForm")), call::resolve);
        });
    }

    @PluginMethod public void loadInterstitial(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            if (!eligible(call)) return;
            // Loading never silently opens a consent form or creates an SDK instance.
            if (driver == null) { skipped(call, "consent_required"); return; }
            driver.loadInterstitial(call::resolve);
        });
    }

    @PluginMethod public void showInterstitial(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            if (!eligible(call)) return;
            if (!"between_rounds".equals(call.getString("placement"))
                    || !Boolean.TRUE.equals(call.getBoolean("roundCompleted"))) {
                skipped(call, "unsafe_placement"); return;
            }
            String day = LocalDate.now().toString();
            int count = reservationsToday(day);
            long now = System.currentTimeMillis(), last = pacing.getLong("last_shown", 0);
            long sinceLast = last == 0 ? Long.MAX_VALUE : now - last;
            long elapsed = SystemClock.elapsedRealtime();
            long elapsedSinceLast = lastReservedAt < 0 ? Long.MAX_VALUE : elapsed - lastReservedAt;
            String reason = ViralQuizAdsPolicy.pacingReason(firstSession(),
                elapsed - PROCESS_STARTED, sinceLast, elapsedSinceLast, count);
            if (reason != null) { skipped(call, reason); return; }
            if (driver == null || !driver.readiness().optBoolean("interstitialReady", false)) {
                skipped(call, "not_ready"); return;
            }
            // Reserve before showing to prevent re-entrant calls. A failed show is
            // conservatively counted too; it never forces an additional ad later.
            if (!pacing.edit().putString("day", day).putInt("count", count + 1).putLong("last_shown", now).commit()) {
                skipped(call, "pacing_unavailable"); return;
            }
            lastReservedAt = elapsed;
            driver.showInterstitial(call::resolve);
        });
    }

    @PluginMethod public void privacyOptions(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            if (!baseAllowed(call)) return;
            // The explicit privacy entry remains available after a paid player
            // restarts the app. Creating its UMP manager never initializes GMA,
            // and this path intentionally does not call eligible().
            if (!ensureDriver(call)) return;
            driver.privacyOptions(this::mayManagePrivacy, call::resolve);
        });
    }

    @PluginMethod public void discard(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            if (!ViralQuizNativeOrigin.trusted(getBridge())) { skipped(call, "untrusted_origin"); return; }
            clear(); call.resolve(state("discarded", null));
        });
    }

    @PluginMethod public void suspendPresentation(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            if (!ViralQuizNativeOrigin.trusted(getBridge())) { skipped(call, "untrusted_origin"); return; }
            checkedAt = null; eligibilityApproved = false;
            if (driver != null) driver.suspendPresentation();
            call.resolve(state("suspended", null).put("interstitialReady",
                driver != null && driver.readiness().optBoolean("interstitialReady", false)));
        });
    }

    private void clear() {
        checkedAt = null; eligibilityApproved = false;
        if (driver != null) driver.discard();
    }

    @Override protected void handleOnPause() { foreground = false; clear(); }
    @Override protected void handleOnResume() { foreground = true; }
    @Override protected void handleOnDestroy() {
        closed = true; clear();
        if (driver != null) driver.close();
        driver = null;
    }
}
