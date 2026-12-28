import java.util.*;
import java.util.function.*;

// Deterministic lifecycle tests for the actual driver source appended by Python.
// These small SDK doubles control timing; they do not claim Android compatibility.
class NativeAdsDriverHarness {
    static void check(boolean value, String message) {
        if (!value) throw new AssertionError(message);
    }
    static void isState(List<JSObject> replies, int index, String state) {
        check(state.equals(replies.get(index).get("state")), "expected state " + state + ": " + replies);
    }
    static final class Session {
        final boolean[] allowed = {true};
        final Activity activity = new Activity();
        final List<JSObject> replies = new ArrayList<>();
        final ViralQuizGmaAdsDriver driver;
        Session() {
            Handler.reset(); UserMessagingPlatform.reset(); MobileAds.reset(); InterstitialAd.reset(); PreferenceManager.reset();
            driver = new ViralQuizGmaAdsDriver(activity, () -> allowed[0]);
        }
        void request() { driver.requestConsent(true, replies::add); }
        void ready() {
            request(); UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.NOT_REQUIRED);
            MobileAds.complete(0); isState(replies, 0, "ready"); replies.clear();
        }
        InterstitialAd cache() {
            driver.loadInterstitial(replies::add); isState(replies, replies.size() - 1, "loading");
            InterstitialAd ad = new InterstitialAd();
            InterstitialAd.loads.get(InterstitialAd.loads.size() - 1).onAdLoaded(ad);
            check(driver.readiness().optBoolean("interstitialReady"), "completed ad cached");
            check(ad.shows == 0, "a load callback must never present an ad");
            return ad;
        }
    }

    static void unavailableContext() {
        Session s = new Session(); s.allowed[0] = false; s.request();
        isState(s.replies, 0, "skipped");
        check(UserMessagingPlatform.info.updates.isEmpty() && MobileAds.initializations.isEmpty(),
            "unknown eligibility must not start UMP or ads initialization");
    }
    static void infoCancellationAndReplacement() {
        Session s = new Session(); s.request(); s.driver.suspendPresentation();
        check(s.replies.size() == 1, "suspend must settle pending consent immediately");
        s.request();
        UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.REQUIRED);
        check(UserMessagingPlatform.formLoads.isEmpty() && s.replies.size() == 1,
            "old info success cannot start a form or settle the replacement request");
        UserMessagingPlatform.info.succeed(1, ConsentInformation.ConsentStatus.NOT_REQUIRED);
        MobileAds.complete(0); isState(s.replies, 1, "ready");
        UserMessagingPlatform.info.failures.get(0).accept(new FormError());
        check(s.replies.size() == 2, "old failure cannot settle a request twice");
    }
    static void formCancellation() {
        Session s = new Session(); s.request();
        UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.REQUIRED);
        s.allowed[0] = false; s.driver.suspendPresentation(); s.allowed[0] = true; s.request();
        ConsentForm old = new ConsentForm(); UserMessagingPlatform.formLoads.get(0).accept(old);
        check(old.shows == 0 && s.replies.size() == 1 && MobileAds.initializations.isEmpty(),
            "late loaded consent form cannot show after navigation, even with a new entitlement");
    }
    static void formLoadingTimeout() {
        Session s = new Session(); s.request();
        UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.REQUIRED);
        Handler.advance(10_000);
        check("consent_timeout".equals(s.replies.get(0).get("reason")), "form loading is bounded");
        ConsentForm old = new ConsentForm(); UserMessagingPlatform.formLoads.get(0).accept(old);
        check(old.shows == 0, "timed-out form cannot appear later");
        s.request(); check(UserMessagingPlatform.info.updates.size() == 2, "timeout allows later explicit retry");
    }
    static void lostWindowFocus() {
        Session s = new Session(); s.request();
        UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.REQUIRED);
        s.activity.focused = false;
        ConsentForm form = new ConsentForm(); UserMessagingPlatform.formLoads.get(0).accept(form);
        check(form.shows == 0 && MobileAds.initializations.isEmpty(), "other foreground UI protects the player");
        isState(s.replies, 0, "skipped");
    }
    static void visibleConsentWaitsForPlayer() {
        Session s = new Session(); s.request();
        UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.REQUIRED);
        ConsentForm form = new ConsentForm(); UserMessagingPlatform.formLoads.get(0).accept(form);
        check(form.shows == 1, "required consent may appear in an explicitly safe context");
        Handler.advance(60_000); check(s.replies.isEmpty(), "visible form never times out a player's choice");
        UserMessagingPlatform.info.status = ConsentInformation.ConsentStatus.OBTAINED;
        PreferenceManager.allowGdpr();
        form.dismissal.accept(null); MobileAds.complete(0); isState(s.replies, 0, "ready");
    }
    static void initializationCancellation() {
        Session s = new Session(); s.request();
        UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.NOT_REQUIRED);
        s.driver.suspendPresentation();
        check(!s.driver.readiness().optBoolean("consentReady"), "pending initialization is not ready for warming");
        s.request(); UserMessagingPlatform.info.succeed(1, ConsentInformation.ConsentStatus.NOT_REQUIRED);
        MobileAds.complete(0);
        check(!s.driver.readiness().optBoolean("consentReady") && s.replies.size() == 1,
            "old SDK callback cannot change the replacement attempt");
        MobileAds.complete(1); isState(s.replies, 1, "ready");
    }
    static void initializationTimeout() {
        Session s = new Session(); s.request();
        UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.NOT_REQUIRED);
        Handler.advance(8_000); isState(s.replies, 0, "skipped"); MobileAds.complete(0);
        check(!s.driver.readiness().optBoolean("consentReady"), "timed-out initialization cannot revive readiness");
        s.request(); UserMessagingPlatform.info.succeed(1, ConsentInformation.ConsentStatus.NOT_REQUIRED);
        MobileAds.complete(1); isState(s.replies, 1, "ready");
    }
    static void cacheRetainedButNoAutomaticPresentation() {
        Session s = new Session(); s.ready(); InterstitialAd ad = s.cache();
        s.allowed[0] = false; s.driver.suspendPresentation();
        check(s.driver.readiness().optBoolean("interstitialReady"), "completed cache survives internal navigation");
        s.driver.showInterstitial(s.replies::add); check(ad.shows == 0, "revoked eligibility cannot show cached inventory");
        s.allowed[0] = true; s.driver.showInterstitial(s.replies::add);
        check(ad.shows == 1 && !s.driver.readiness().optBoolean("interstitialReady"), "explicit safe call consumes cache once");
        ad.callback.onAdDismissedFullScreenContent(); isState(s.replies, s.replies.size() - 1, "shown");
    }
    static void unfinishedLoadIsNotRetained() {
        Session s = new Session(); s.ready(); s.driver.loadInterstitial(s.replies::add);
        s.driver.suspendPresentation(); s.driver.loadInterstitial(s.replies::add);
        InterstitialAd old = new InterstitialAd(); InterstitialAd next = new InterstitialAd();
        InterstitialAd.loads.get(0).onAdLoaded(old);
        check(!s.driver.readiness().optBoolean("interstitialReady"), "suspend cancels unfinished inventory");
        InterstitialAd.loads.get(1).onAdLoaded(next); InterstitialAd.loads.get(0).onAdFailedToLoad(new LoadAdError());
        s.driver.showInterstitial(s.replies::add);
        check(old.shows == 0 && next.shows == 1, "late load callbacks cannot replace or clear the new cache");
    }
    static void expiryAndDiscard() {
        Session s = new Session(); s.ready(); InterstitialAd expired = s.cache();
        Handler.advance(45 * 60_000); s.driver.suspendPresentation();
        check(!s.driver.readiness().optBoolean("interstitialReady"), "expired cache is not retained");
        InterstitialAd current = s.cache(); s.driver.discard(); s.driver.showInterstitial(s.replies::add);
        check(!s.driver.readiness().optBoolean("interstitialReady") && current.shows == 0 && expired.shows == 0,
            "background, membership and logout discard remove all cached inventory");
    }
    static void noFillAndLoadTimeout() {
        Session s = new Session(); s.ready(); s.driver.loadInterstitial(s.replies::add);
        isState(s.replies, 0, "loading"); InterstitialAd.loads.get(0).onAdFailedToLoad(new LoadAdError());
        s.driver.showInterstitial(s.replies::add); isState(s.replies, 1, "skipped");
        Handler.advance(5_000); s.driver.loadInterstitial(s.replies::add); Handler.advance(3_000);
        s.driver.loadInterstitial(s.replies::add);
        check(InterstitialAd.loads.size() == 2, "old no-fill watchdog must not cancel a later load");
        Handler.advance(5_000);
        s.driver.loadInterstitial(s.replies::add);
        InterstitialAd late = new InterstitialAd(); InterstitialAd fresh = new InterstitialAd();
        InterstitialAd.loads.get(1).onAdLoaded(late); InterstitialAd.loads.get(2).onAdLoaded(fresh);
        s.driver.showInterstitial(s.replies::add);
        check(late.shows == 0 && fresh.shows == 1, "timed-out/no-fill loads cannot block or revive stale inventory");
    }
    static void privacyChangesInvalidateInventory() {
        Session s = new Session(); s.ready(); InterstitialAd ad = s.cache();
        s.allowed[0] = false;
        UserMessagingPlatform.info.privacy = ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
        s.driver.privacyOptions(() -> true, s.replies::add);
        check(!s.driver.readiness().optBoolean("interstitialReady") && !s.driver.readiness().optBoolean("consentReady"),
            "privacy editing invalidates old choices and cache");
        check(UserMessagingPlatform.privacyDismissal != null, "buying ad-free never prevents reopening existing privacy choices");
        s.driver.discard(); UserMessagingPlatform.privacyDismissal.accept(null);
        check("context_changed".equals(s.replies.get(s.replies.size() - 1).get("reason")) && ad.shows == 0,
            "late privacy callback does not revive advertising");
    }
    static void destructionCancelsConsent() {
        Session s = new Session(); s.request(); s.allowed[0] = false; s.driver.close();
        check(s.replies.size() == 1 && Handler.tasks.isEmpty(), "destroy settles calls and removes scheduled work");
        UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.REQUIRED);
        check(UserMessagingPlatform.formLoads.isEmpty() && MobileAds.initializations.isEmpty(), "destroyed context never opens SDK UI");
    }
    static void paidColdStartCanManagePrivacyWithoutAdvertising() {
        Session s = new Session(); s.allowed[0] = false;
        s.driver.privacyOptions(() -> true, s.replies::add);
        check(UserMessagingPlatform.info.updates.size() == 1, "explicit cold-start privacy entry can refresh UMP for members");
        UserMessagingPlatform.info.privacy = ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
        UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.OBTAINED);
        check(UserMessagingPlatform.privacyDismissal != null, "prior choices remain accessible after restart");
        UserMessagingPlatform.privacyDismissal.accept(null); isState(s.replies, 0, "privacy_updated");
        s.driver.loadInterstitial(s.replies::add); isState(s.replies, 1, "skipped");
        check(MobileAds.initializations.isEmpty() && InterstitialAd.loads.isEmpty()
                && !s.driver.readiness().optBoolean("consentReady"),
            "privacy management alone never initializes GMA or requests inventory");
    }
    static void paidPrivacyRefreshCannotOutliveNavigation() {
        Session s = new Session(); s.allowed[0] = false;
        s.driver.privacyOptions(() -> true, s.replies::add); s.driver.suspendPresentation();
        check(s.replies.size() == 1, "navigation settles member privacy request immediately");
        UserMessagingPlatform.info.privacy = ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
        UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.OBTAINED);
        check(UserMessagingPlatform.privacyDismissal == null && MobileAds.initializations.isEmpty(),
            "late member privacy refresh cannot open UI after navigation");
    }
    static void paidPrivacyWithoutRequiredOptions() {
        Session s = new Session(); s.allowed[0] = false;
        s.driver.privacyOptions(() -> true, s.replies::add);
        UserMessagingPlatform.info.privacy = ConsentInformation.PrivacyOptionsRequirementStatus.NOT_REQUIRED;
        UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.NOT_REQUIRED);
        check("not_required".equals(s.replies.get(0).get("reason")) && UserMessagingPlatform.privacyDismissal == null,
            "no required choices yields a non-blocking result without any form");
        check(MobileAds.initializations.isEmpty(), "a member privacy refresh does not activate advertising");
    }
    static void limitedAdsAfterRefusalNeverInitialize() {
        Session s = new Session();
        PreferenceManager.allowGdpr();
        PreferenceManager.values.put("IABTCF_PurposeConsents", "0000000000");
        s.request(); UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.OBTAINED);
        check(UserMessagingPlatform.info.canRequestAds(), "SDK itself may allow limited ads after refusal");
        check("consent_not_granted".equals(s.replies.get(0).get("reason"))
                && MobileAds.initializations.isEmpty() && InterstitialAd.loads.isEmpty(),
            "product promise forbids initializing or loading after refusal");
    }
    static void withdrawnPreferenceCannotShowCachedAd() {
        Session s = new Session(); s.ready(); InterstitialAd cached = s.cache();
        PreferenceManager.allowGdpr();
        PreferenceManager.values.put("IABTCF_VendorConsents", "0".repeat(755));
        UserMessagingPlatform.info.status = ConsentInformation.ConsentStatus.OBTAINED;
        s.driver.showInterstitial(s.replies::add);
        check(cached.shows == 0 && !s.driver.readiness().optBoolean("consentReady"),
            "a changed real preference blocks an already-cached ad");
        s.driver.loadInterstitial(s.replies::add);
        check(InterstitialAd.loads.size() == 1, "withdrawal cannot issue a new request");
    }
    static void unknownPrivacyIsNotNotRequired() {
        Session s = new Session(); s.allowed[0] = false;
        s.driver.privacyOptions(() -> true, s.replies::add);
        UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.NOT_REQUIRED);
        check("privacy_unavailable".equals(s.replies.get(0).get("reason")) && MobileAds.initializations.isEmpty(),
            "a completed update with unknown privacy requirements cannot claim not-required");
    }
    static void silentLibraryRefresh() {
        Session s = new Session();
        s.driver.requestConsent(false, s.replies::add);
        UserMessagingPlatform.info.succeed(0, ConsentInformation.ConsentStatus.REQUIRED);
        check("consent_required".equals(s.replies.get(0).get("reason"))
                && UserMessagingPlatform.formLoads.isEmpty() && MobileAds.initializations.isEmpty(),
            "a library refresh cannot start a form or initialize while a choice is required");
        s.driver.requestConsent(false, s.replies::add);
        UserMessagingPlatform.info.succeed(1, ConsentInformation.ConsentStatus.NOT_REQUIRED);
        MobileAds.complete(0); isState(s.replies, 1, "ready");
        check(s.cache().shows == 0, "a silent refresh can warm only");
    }
    public static void main(String[] args) {
        unavailableContext(); infoCancellationAndReplacement(); formCancellation(); formLoadingTimeout();
        lostWindowFocus(); visibleConsentWaitsForPlayer(); initializationCancellation(); initializationTimeout();
        cacheRetainedButNoAutomaticPresentation(); unfinishedLoadIsNotRetained(); expiryAndDiscard();
        noFillAndLoadTimeout(); privacyChangesInvalidateInventory(); destructionCancelsConsent();
        paidColdStartCanManagePrivacyWithoutAdvertising(); paidPrivacyRefreshCannotOutliveNavigation();
        paidPrivacyWithoutRequiredOptions(); limitedAdsAfterRefusalNeverInitialize(); withdrawnPreferenceCannotShowCachedAd();
        unknownPrivacyIsNotNotRequired(); silentLibraryRefresh();
        System.out.println("nativeAdsRaceScenarios=21");
    }
}

class JSObject extends HashMap<String,Object> {
    @Override public JSObject put(String key,Object value) { super.put(key,value); return this; }
    boolean optBoolean(String key) { return Boolean.TRUE.equals(get(key)); }
}
class Activity {
    boolean focused = true;
    boolean hasWindowFocus() { return focused; }
    boolean isFinishing() { return false; }
    boolean isDestroyed() { return false; }
}
class PreferenceManager {
    static final Map<String,Object> values = new HashMap<>();
    static void reset() { values.clear(); values.put("IABTCF_gdprApplies", 0); }
    static void allowGdpr() {
        values.put("IABTCF_gdprApplies", 1); values.put("IABTCF_TCString", "C".repeat(40));
        values.put("IABTCF_PurposeConsents", "1".repeat(10));
        values.put("IABTCF_PurposeLegitimateInterests", "1".repeat(10));
        values.put("IABTCF_VendorConsents", "1".repeat(755));
        values.put("IABTCF_VendorLegitimateInterests", "1".repeat(755));
    }
    static PreferenceManager getDefaultSharedPreferences(Activity activity) { return new PreferenceManager(); }
    Map<String,?> getAll() { return new HashMap<>(values); }
}
class SystemClock { static long now = 1; static long elapsedRealtime() { return now; } }
class Looper { static Looper getMainLooper() { return new Looper(); } }
class Handler {
    record Task(Handler owner, Runnable runnable, long time) {}
    static final List<Task> tasks = new ArrayList<>();
    Handler(Looper looper) {}
    void post(Runnable runnable) { runnable.run(); }
    void postDelayed(Runnable runnable,long delay) { tasks.add(new Task(this,runnable,SystemClock.now+delay)); }
    void removeCallbacks(Runnable runnable) { tasks.removeIf(t -> t.owner == this && t.runnable == runnable); }
    void removeCallbacksAndMessages(Object ignored) { tasks.removeIf(t -> t.owner == this); }
    static void reset() { tasks.clear(); SystemClock.now = 1; }
    static void advance(long duration) {
        long target = SystemClock.now + duration;
        while (true) {
            Task next = tasks.stream().filter(t -> t.time <= target).min(Comparator.comparingLong(Task::time)).orElse(null);
            if (next == null) break;
            tasks.remove(next); SystemClock.now = next.time; next.runnable.run();
        }
        SystemClock.now = target;
    }
}
class FormError {}
class ConsentRequestParameters {
    static class Builder {
        Builder setTagForUnderAgeOfConsent(boolean value) { return this; }
        ConsentRequestParameters build() { return new ConsentRequestParameters(); }
    }
}
class ConsentInformation {
    static class ConsentStatus { static final int REQUIRED=1, NOT_REQUIRED=2, OBTAINED=3; }
    enum PrivacyOptionsRequirementStatus { UNKNOWN, REQUIRED, NOT_REQUIRED }
    final List<Runnable> updates = new ArrayList<>();
    final List<Consumer<FormError>> failures = new ArrayList<>();
    int status;
    PrivacyOptionsRequirementStatus privacy = PrivacyOptionsRequirementStatus.UNKNOWN;
    boolean canRequestAds() { return status == ConsentStatus.NOT_REQUIRED || status == ConsentStatus.OBTAINED; }
    int getConsentStatus() { return status; }
    boolean isConsentFormAvailable() { return status == ConsentStatus.REQUIRED; }
    PrivacyOptionsRequirementStatus getPrivacyOptionsRequirementStatus() { return privacy; }
    void requestConsentInfoUpdate(Activity activity,ConsentRequestParameters parameters,Runnable success,Consumer<FormError> failure) {
        updates.add(success); failures.add(failure);
    }
    void succeed(int index,int status) { this.status=status; updates.get(index).run(); }
}
class ConsentForm {
    int shows; Consumer<FormError> dismissal;
    void show(Activity activity,Consumer<FormError> callback) { shows++; dismissal=callback; }
}
class UserMessagingPlatform {
    static ConsentInformation info;
    static final List<Consumer<ConsentForm>> formLoads = new ArrayList<>();
    static Consumer<FormError> privacyDismissal;
    static void reset() { info=new ConsentInformation(); formLoads.clear(); privacyDismissal=null; }
    static ConsentInformation getConsentInformation(Activity activity) { return info; }
    static void loadConsentForm(Activity activity,Consumer<ConsentForm> success,Consumer<FormError> failure) { formLoads.add(success); }
    static void showPrivacyOptionsForm(Activity activity,Consumer<FormError> callback) { privacyDismissal=callback; }
}
class MobileAds {
    static final List<Consumer<Object>> initializations = new ArrayList<>();
    static void reset() { initializations.clear(); }
    static void setRequestConfiguration(RequestConfiguration configuration) {}
    static void initialize(Activity activity,Consumer<Object> callback) { initializations.add(callback); }
    static void complete(int index) { initializations.get(index).accept(new Object()); }
}
enum AgeRestrictedTreatment { CHILD }
class RequestConfiguration {
    static final String MAX_AD_CONTENT_RATING_PG="PG";
    static class Builder {
        Builder setAgeRestrictedTreatment(AgeRestrictedTreatment value) { return this; }
        Builder setMaxAdContentRating(String value) { return this; }
        RequestConfiguration build() { return new RequestConfiguration(); }
    }
}
class Bundle { void putString(String key,String value) {} }
class AdMobAdapter {}
class AdRequest {
    static class Builder {
        Builder addNetworkExtrasBundle(Class<?> type,Bundle bundle) { return this; }
        AdRequest build() { return new AdRequest(); }
    }
}
class AdError {}
class LoadAdError {}
class FullScreenContentCallback {
    public void onAdDismissedFullScreenContent() {}
    public void onAdFailedToShowFullScreenContent(AdError error) {}
}
class InterstitialAdLoadCallback {
    public void onAdLoaded(InterstitialAd ad) {}
    public void onAdFailedToLoad(LoadAdError error) {}
}
class InterstitialAd {
    static final List<InterstitialAdLoadCallback> loads = new ArrayList<>();
    int shows; FullScreenContentCallback callback;
    static void reset() { loads.clear(); }
    static void load(Activity activity,String id,AdRequest request,InterstitialAdLoadCallback callback) { loads.add(callback); }
    void setFullScreenContentCallback(FullScreenContentCallback callback) { this.callback=callback; }
    void show(Activity activity) { shows++; }
}
class BuildConfig { static final String VQ_ADMOB_INTERSTITIAL_ID="demo-unit"; }
