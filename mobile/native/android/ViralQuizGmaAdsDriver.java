package com.playviralquiz.mobile;

import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.preference.PreferenceManager;
import com.getcapacitor.JSObject;
import com.google.ads.mediation.admob.AdMobAdapter;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AgeRestrictedTreatment;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;

/** Compiled only for explicitly enabled test/production advertising builds. */
public final class ViralQuizGmaAdsDriver implements ViralQuizAdsDriver {
    private final Activity activity;
    private final BooleanSupplier allowed;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ConsentInformation consent;
    private boolean initialized;
    private boolean loading;
    private boolean consentRefreshSucceeded;
    private ConsentAttempt consentAttempt;
    private InitializationAttempt initializationAttempt;
    private int generation;
    private InterstitialAd interstitial;
    private long loadedAt;

    public ViralQuizGmaAdsDriver(Activity activity, BooleanSupplier allowed) {
        this.activity = activity; this.allowed = allowed;
        consent = UserMessagingPlatform.getConsentInformation(activity);
    }

    private JSObject result(String state, String reason) {
        JSObject out = readiness().put("state", state);
        if (reason != null) out.put("reason", reason);
        return out;
    }

    private boolean cachedAdReady() {
        long age = SystemClock.elapsedRealtime() - loadedAt;
        return interstitial != null && age >= 0 && age < 45 * 60_000L;
    }

    private boolean canPresent() {
        return canPresent(allowed);
    }

    private boolean canPresent(BooleanSupplier permission) {
        return permission.getAsBoolean() && !activity.isFinishing() && !activity.isDestroyed()
            && activity.hasWindowFocus();
    }

    private boolean consentAllowed() {
        return allowed.getAsBoolean() && consentRefreshSucceeded && consent.canRequestAds() && choicesAllowAds();
    }

    @SuppressWarnings("deprecation")
    private boolean choicesAllowAds() {
        try {
            // UMP may permit limited ads after refusal. Read its actual TCF
            // preferences on every initialize/load/show boundary instead.
            return ViralQuizConsentPolicy.allows(PreferenceManager.getDefaultSharedPreferences(activity).getAll(),
                consent.getConsentStatus() == ConsentInformation.ConsentStatus.NOT_REQUIRED,
                consent.getConsentStatus() == ConsentInformation.ConsentStatus.OBTAINED);
        } catch (RuntimeException ignored) { return false; }
    }

    private final class ConsentAttempt {
        final int token = generation;
        final Consumer<JSObject> callback;
        final BooleanSupplier permission;
        boolean finished;
        final Runnable timeout = () -> {
            if (!finished) {
                if (generation == token) generation++;
                finish("skipped", "consent_timeout");
            }
        };

        ConsentAttempt(Consumer<JSObject> callback) { this(callback, allowed); }
        ConsentAttempt(Consumer<JSObject> callback, BooleanSupplier permission) {
            this.callback = callback; this.permission = permission;
        }
        boolean current() {
            return !finished && consentAttempt == this && generation == token && permission.getAsBoolean();
        }
        void finish(String state, String reason) {
            if (finished) return;
            finished = true; main.removeCallbacks(timeout);
            if (consentAttempt == this) consentAttempt = null;
            callback.accept(result(state, reason));
        }
    }

    private boolean continueConsent(ConsentAttempt attempt) {
        if (attempt.current()) return true;
        attempt.finish("skipped", "context_changed"); return false;
    }

    private void acceptConsent(ConsentAttempt attempt) {
        if (!continueConsent(attempt)) return;
        if (!consent.canRequestAds()) { attempt.finish("skipped", "consent_unavailable"); return; }
        if (!choicesAllowAds()) { attempt.finish("skipped", "consent_not_granted"); return; }
        consentRefreshSucceeded = true;
        main.removeCallbacks(attempt.timeout);
        initialize(() -> {
            if (continueConsent(attempt)) attempt.finish(initialized ? "ready" : "skipped",
                initialized ? null : "initialization_unavailable");
        });
    }

    @Override public JSObject readiness() {
        return new JSObject().put("state", initialized ? "ready" : "not_initialized")
            .put("consentReady", initialized && consentRefreshSucceeded && consent.canRequestAds() && choicesAllowAds())
            .put("privacyOptionsRequired", consent.getPrivacyOptionsRequirementStatus()
                == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED)
            .put("interstitialReady", cachedAdReady());
    }

    @Override public void requestConsent(boolean allowForm, Consumer<JSObject> callback) {
        if (!canPresent() || consentAttempt != null) {
            callback.accept(result("skipped", "consent_not_available")); return;
        }
        // A new privacy refresh cannot retain inventory requested with old choices.
        cancelWork(false);
        consentRefreshSucceeded = false;
        ConsentAttempt attempt = new ConsentAttempt(callback);
        consentAttempt = attempt;
        main.postDelayed(attempt.timeout, 10_000L);
        // No birthday collection or adult assumption in the first rollout.
        // Apply under-consent treatment conservatively to this 13+ audience.
        ConsentRequestParameters parameters = new ConsentRequestParameters.Builder()
            .setTagForUnderAgeOfConsent(true).build();
        try {
            consent.requestConsentInfoUpdate(activity, parameters, () -> {
                if (!continueConsent(attempt)) return;
                if (consent.getConsentStatus() != ConsentInformation.ConsentStatus.REQUIRED) {
                    acceptConsent(attempt); return;
                }
                // A library return may refresh existing choices without UI.
                // Only the home flow can prompt for a new choice.
                if (!allowForm) { attempt.finish("skipped", "consent_required"); return; }
                if (!consent.isConsentFormAvailable()) {
                    attempt.finish("skipped", "consent_unavailable"); return;
                }
                // Do not use loadAndShowConsentFormIfRequired: it can auto-show
                // after navigation while the form is still loading asynchronously.
                try {
                    UserMessagingPlatform.loadConsentForm(activity, form -> {
                        if (!continueConsent(attempt)) return;
                        if (!canPresent()) { attempt.finish("skipped", "context_changed"); return; }
                        if (consent.getConsentStatus() != ConsentInformation.ConsentStatus.REQUIRED) {
                            acceptConsent(attempt); return;
                        }
                        // Once actually visible, never time out the player's choice.
                        main.removeCallbacks(attempt.timeout);
                        try {
                            form.show(activity, error -> {
                                if (!continueConsent(attempt)) return;
                                if (error != null) attempt.finish("skipped", "consent_unavailable");
                                else acceptConsent(attempt);
                            });
                        } catch (Exception error) { attempt.finish("skipped", "consent_unavailable"); }
                    }, error -> {
                        if (continueConsent(attempt)) attempt.finish("skipped", "consent_unavailable");
                    });
                } catch (Exception error) { attempt.finish("skipped", "consent_unavailable"); }
            }, error -> {
                // A failed refresh never reuses stale previous-session consent.
                if (continueConsent(attempt)) attempt.finish("skipped", "consent_unavailable");
            });
        } catch (Exception error) { attempt.finish("skipped", "consent_unavailable"); }
    }

    private final class InitializationAttempt {
        final int token = generation;
        final Runnable callback;
        boolean finished;
        final Runnable timeout = this::finish;
        InitializationAttempt(Runnable callback) { this.callback = callback; }
        void finish() {
            if (finished) return;
            finished = true; main.removeCallbacks(timeout);
            if (initializationAttempt == this) initializationAttempt = null;
            callback.run();
        }
    }

    private void initialize(Runnable finished) {
        if (!consentAllowed()) { finished.run(); return; }
        if (initialized) { finished.run(); return; }
        if (initializationAttempt != null) { finished.run(); return; }
        InitializationAttempt attempt = new InitializationAttempt(finished);
        initializationAttempt = attempt;
        // The first rollout requests non-personalized PG inventory and applies
        // under-consent protections to the whole app; no advertising ID. Google
        // maps UMP's TFUA=true to CHILD ad treatment, not the weaker TEEN setting.
        main.postDelayed(attempt.timeout, 8_000L);
        try {
            MobileAds.setRequestConfiguration(new RequestConfiguration.Builder()
                .setAgeRestrictedTreatment(AgeRestrictedTreatment.CHILD)
                .setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_PG).build());
            MobileAds.initialize(activity, status -> main.post(() -> {
                if (!attempt.finished && initializationAttempt == attempt && generation == attempt.token
                        && consentAllowed()) initialized = true;
                attempt.finish();
            }));
        } catch (Exception error) { attempt.finish(); }
    }

    @Override public void loadInterstitial(Consumer<JSObject> callback) {
        if (!initialized || !consentAllowed()) {
            callback.accept(result("skipped", "consent_required")); return;
        }
        if (readiness().optBoolean("interstitialReady")) { callback.accept(result("ready", null)); return; }
        if (loading) { callback.accept(result("loading", null)); return; }
        interstitial = null; loading = true;
        // A completed/no-fill request can still have its watchdog queued. Give
        // every retry a new token so that watchdog cannot cancel the next load.
        int requestGeneration = ++generation;
        Bundle privacy = new Bundle(); privacy.putString("npa", "1");
        AdRequest request = new AdRequest.Builder().addNetworkExtrasBundle(AdMobAdapter.class, privacy).build();
        main.postDelayed(() -> {
            if (generation == requestGeneration && loading) { generation++; loading = false; }
        }, 8_000L);
        try {
            InterstitialAd.load(activity, BuildConfig.VQ_ADMOB_INTERSTITIAL_ID, request, new InterstitialAdLoadCallback() {
                @Override public void onAdLoaded(InterstitialAd ad) {
                    if (generation != requestGeneration || !consentAllowed()) return;
                    loading = false; interstitial = ad; loadedAt = SystemClock.elapsedRealtime();
                }
                @Override public void onAdFailedToLoad(LoadAdError error) {
                    if (generation == requestGeneration) { loading = false; interstitial = null; }
                }
            });
        } catch (Exception error) {
            loading = false; callback.accept(result("skipped", "load_unavailable")); return;
        }
        // The game never waits for network fill. A future explicit safe break may use it.
        callback.accept(result("loading", null));
    }

    @Override public void showInterstitial(Consumer<JSObject> callback) {
        if (!canPresent() || !initialized || !consentAllowed() || !cachedAdReady()) {
            callback.accept(result("skipped", "not_ready")); return;
        }
        InterstitialAd ad = interstitial; interstitial = null;
        final boolean[] finished = {false};
        Consumer<JSObject> finish = value -> {
            if (!finished[0]) { finished[0] = true; callback.accept(value); }
        };
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override public void onAdDismissedFullScreenContent() { finish.accept(result("shown", null)); }
            @Override public void onAdFailedToShowFullScreenContent(AdError error) {
                finish.accept(result("skipped", "show_failed"));
            }
        });
        try { ad.show(activity); }
        catch (Exception error) { finish.accept(result("skipped", "show_failed")); }
    }

    @Override public void privacyOptions(BooleanSupplier userInterfaceAllowed, Consumer<JSObject> callback) {
        if (!canPresent(userInterfaceAllowed)) {
            callback.accept(result("skipped", "context_changed")); return;
        }
        discard();
        consentRefreshSucceeded = false;
        ConsentAttempt attempt = new ConsentAttempt(callback, userInterfaceAllowed);
        consentAttempt = attempt;
        if (consent.getPrivacyOptionsRequirementStatus() != ConsentInformation.PrivacyOptionsRequirementStatus.UNKNOWN) {
            showPrivacyOptions(attempt); return;
        }
        // A member may have choices from an earlier free session but no UMP
        // state yet in this process. Refresh only after their explicit request,
        // without any ad entitlement check or MobileAds.initialize() call.
        main.postDelayed(attempt.timeout, 10_000L);
        ConsentRequestParameters parameters = new ConsentRequestParameters.Builder()
            .setTagForUnderAgeOfConsent(true).build();
        try {
            consent.requestConsentInfoUpdate(activity, parameters, () -> showPrivacyOptions(attempt), error -> {
                if (continueConsent(attempt)) attempt.finish("skipped", "privacy_unavailable");
            });
        } catch (Exception error) { attempt.finish("skipped", "privacy_unavailable"); }
    }

    private void showPrivacyOptions(ConsentAttempt attempt) {
        if (!continueConsent(attempt)) return;
        if (!canPresent(attempt.permission)) { attempt.finish("skipped", "context_changed"); return; }
        if (consent.getPrivacyOptionsRequirementStatus() == ConsentInformation.PrivacyOptionsRequirementStatus.UNKNOWN) {
            attempt.finish("skipped", "privacy_unavailable"); return;
        }
        if (consent.getPrivacyOptionsRequirementStatus() != ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED) {
            attempt.finish("skipped", "not_required"); return;
        }
        main.removeCallbacks(attempt.timeout);
        try {
            UserMessagingPlatform.showPrivacyOptionsForm(activity, error -> {
                if (continueConsent(attempt)) attempt.finish(error == null ? "privacy_updated" : "skipped",
                    error == null ? null : "privacy_unavailable");
            });
        } catch (Exception error) { attempt.finish("skipped", "privacy_unavailable"); }
    }

    private void cancelWork(boolean keepCached) {
        generation++; loading = false;
        if (!keepCached || !cachedAdReady()) interstitial = null;
        ConsentAttempt pendingConsent = consentAttempt;
        InitializationAttempt pendingInitialization = initializationAttempt;
        if (pendingConsent != null) pendingConsent.finish("skipped", "context_changed");
        if (pendingInitialization != null) pendingInitialization.finish();
    }

    @Override public void suspendPresentation() { cancelWork(true); }
    @Override public void discard() { cancelWork(false); }
    @Override public void close() { discard(); main.removeCallbacksAndMessages(null); }
}
