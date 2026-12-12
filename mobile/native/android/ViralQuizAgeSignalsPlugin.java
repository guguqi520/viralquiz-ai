package com.playviralquiz.mobile;

import android.app.Activity;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.tasks.Task;
import com.google.android.play.agesignals.AgeSignalsAccessRequest;
import com.google.android.play.agesignals.AgeSignalsException;
import com.google.android.play.agesignals.AgeSignalsManager;
import com.google.android.play.agesignals.AgeSignalsManagerFactory;
import com.google.android.play.agesignals.AgeSignalsRequest;
import com.google.android.play.agesignals.AgeSignalsResult;
import com.google.android.play.agesignals.ApplicableAgeFeaturesRequest;
import com.google.android.play.agesignals.model.AgeRangeSource;
import com.google.android.play.agesignals.model.AgeSignalsErrorCode;
import com.google.android.play.agesignals.model.AgeSignalsStatus;
import com.google.android.play.agesignals.model.ApplicableAgeFeature;
import com.google.android.play.agesignals.model.SignificantChangeStatus;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.Executor;
import java.util.function.Supplier;
import org.json.JSONObject;

/** Play-provided signals only; no persistence, account mutation or entitlement grant. */
@CapacitorPlugin(name = "ViralQuizAgeSignals")
public final class ViralQuizAgeSignalsPlugin extends Plugin {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private ViralQuizAgeSignalsFlow flow;

    @Override public void load() {
        try {
            flow = createFlow(getContext(), this::getActivity, handler);
        } catch (RuntimeException error) {
            // No exception message, provider result or signal is logged.
            flow = null;
        }
    }

    // Billing creates a separate, non-UI reader using this exact provider and
    // flow. Neither caller can supply a web-provided age result or share a cache.
    static ViralQuizAgeSignalsFlow createFlow(Context context, Supplier<Activity> activity, Handler handler) {
        AgeSignalsManager manager = AgeSignalsManagerFactory.create(context.getApplicationContext());
        return new ViralQuizAgeSignalsFlow(new PlayProvider(manager, activity, action -> handler.post(action)),
            SystemClock::elapsedRealtime, new ViralQuizAgeSignalsFlow.Scheduler() {
                @Override public void after(Runnable action, long delay) { handler.postDelayed(action, delay); }
                @Override public void cancel(Runnable action) { handler.removeCallbacks(action); }
            });
    }

    @PluginMethod public void read(PluginCall call) { dispatch(call, false); }
    @PluginMethod public void requestAccess(PluginCall call) { dispatch(call, true); }

    private void dispatch(PluginCall call, boolean access) {
        // Defer until Capacitor has attached this document's response proxy.
        getBridge().executeOnMainThread(() -> {
            if (flow == null) {
                resolve(call, new ViralQuizAgeSignalsFlow.Result("unknown", null, null, "SDK_UNAVAILABLE"));
                return;
            }
            ViralQuizAgeSignalsFlow.Receiver receiver = result -> resolve(call, result);
            if (access) flow.requestAccess(Boolean.TRUE.equals(call.getData().opt("userInitiated")), receiver);
            else flow.read(receiver);
        });
    }

    private void resolve(PluginCall call, ViralQuizAgeSignalsFlow.Result result) {
        JSObject out = new JSObject();
        out.put("schemaVersion", 1);
        out.put("provider", "google_play_age_signals");
        out.put("sdkVersion", "0.0.6");
        out.put("applicability", result.applicability);
        out.put("accessStatus", nullable(result.accessStatus));
        ViralQuizAgeSignalsFlow.Signals signals = result.signals;
        out.put("ageLower", nullable(signals == null ? null : signals.lower));
        out.put("ageUpper", nullable(signals == null ? null : signals.upper));
        out.put("ageRangeSource", nullable(signals == null ? null : signals.source));
        out.put("significantChangeStatus", nullable(signals == null ? null : signals.significantChange));
        out.put("errorCode", nullable(result.errorCode));
        call.resolve(out);
    }

    private static Object nullable(Object value) { return value == null ? JSONObject.NULL : value; }

    @Override protected void handleOnPause() {
        if (flow != null) flow.pause();
        super.handleOnPause();
    }
    @Override protected void handleOnResume() {
        super.handleOnResume();
        if (flow != null) flow.resume();
    }
    @Override protected void handleOnDestroy() {
        if (flow != null) flow.destroy();
        handler.removeCallbacksAndMessages(null);
        super.handleOnDestroy();
    }

    private static final class PlayProvider implements ViralQuizAgeSignalsFlow.Provider {
        private final AgeSignalsManager manager;
        private final Supplier<Activity> activity;
        private final Executor callbacks;
        PlayProvider(AgeSignalsManager manager, Supplier<Activity> activity, Executor callbacks) {
            this.manager = manager;
            this.activity = activity;
            this.callbacks = callbacks;
        }

        @Override public void features(ViralQuizAgeSignalsFlow.Callback<Set<String>> callback) {
            receive(manager.getApplicableAgeFeatures(ApplicableAgeFeaturesRequest.builder().build()),
                new ViralQuizAgeSignalsFlow.Callback<com.google.android.play.agesignals.ApplicableAgeFeaturesResult>() {
                    @Override public void success(com.google.android.play.agesignals.ApplicableAgeFeaturesResult result) {
                        if (result == null || result.features() == null) { callback.success(null); return; }
                        Set<String> features = new HashSet<>();
                        for (Integer feature : result.features()) features.add(
                            Integer.valueOf(ApplicableAgeFeature.MANDATORY_SHARING).equals(feature)
                                ? "MANDATORY_SHARING" : "UNRECOGNIZED");
                        callback.success(features);
                    }
                    @Override public void failure(String code) { callback.failure(code); }
                });
        }

        @Override public void access(ViralQuizAgeSignalsFlow.Callback<String> callback) {
            Activity current = activity.get();
            if (current == null || current.isFinishing() || current.isDestroyed()) {
                callback.failure("LIFECYCLE_CHANGED");
                return;
            }
            receive(manager.requestAgeSignalsAccess(AgeSignalsAccessRequest.builder().setActivity(current).build()),
                new ViralQuizAgeSignalsFlow.Callback<com.google.android.play.agesignals.AgeSignalsAccessResult>() {
                    @Override public void success(com.google.android.play.agesignals.AgeSignalsAccessResult result) {
                        callback.success(result == null ? null : sharing(result.ageSignalsStatus()));
                    }
                    @Override public void failure(String code) { callback.failure(code); }
                });
        }

        @Override public void signals(ViralQuizAgeSignalsFlow.Callback<ViralQuizAgeSignalsFlow.Signals> callback) {
            receive(manager.checkAgeSignals(AgeSignalsRequest.builder().build()),
                new ViralQuizAgeSignalsFlow.Callback<AgeSignalsResult>() {
                    @Override public void success(AgeSignalsResult result) {
                        callback.success(result == null ? null : new ViralQuizAgeSignalsFlow.Signals(
                            result.ageLower(), result.ageUpper(), source(result.ageRangeSource()),
                            change(result.significantChangeStatus())));
                    }
                    @Override public void failure(String code) { callback.failure(code); }
                });
        }

        private <T> void receive(Task<T> task, ViralQuizAgeSignalsFlow.Callback<T> callback) {
            task.addOnSuccessListener(callbacks, callback::success)
                .addOnFailureListener(callbacks, error -> callback.failure(errorCode(error)))
                .addOnCanceledListener(callbacks, () -> callback.failure("REQUEST_CANCELED"));
        }
    }

    private static String sharing(Integer value) {
        if (value == null) return null;
        switch (value) {
            case AgeSignalsStatus.SHARED: return "SHARED";
            case AgeSignalsStatus.NOT_SHARED: return "NOT_SHARED";
            case AgeSignalsStatus.VERIFICATION_REQUIRED: return "VERIFICATION_REQUIRED";
            default: return "UNRECOGNIZED";
        }
    }
    private static String source(Integer value) {
        if (value == null) return null;
        switch (value) {
            case AgeRangeSource.TIER_A: return "TIER_A";
            case AgeRangeSource.TIER_B: return "TIER_B";
            case AgeRangeSource.TIER_C: return "TIER_C";
            case AgeRangeSource.TIER_D: return "TIER_D";
            default: return "UNRECOGNIZED";
        }
    }
    private static String change(Integer value) {
        if (value == null) return null;
        switch (value) {
            case SignificantChangeStatus.APPROVED: return "APPROVED";
            case SignificantChangeStatus.PENDING: return "PENDING";
            case SignificantChangeStatus.DECLINED: return "DECLINED";
            default: return "UNRECOGNIZED";
        }
    }
    private static String errorCode(Exception error) {
        if (!(error instanceof AgeSignalsException)) return "SDK_ERROR";
        switch (((AgeSignalsException) error).getErrorCode()) {
            case AgeSignalsErrorCode.API_NOT_AVAILABLE: return "API_NOT_AVAILABLE";
            case AgeSignalsErrorCode.PLAY_STORE_NOT_FOUND: return "PLAY_STORE_NOT_FOUND";
            case AgeSignalsErrorCode.NETWORK_ERROR: return "NETWORK_ERROR";
            case AgeSignalsErrorCode.PLAY_SERVICES_NOT_FOUND: return "PLAY_SERVICES_NOT_FOUND";
            case AgeSignalsErrorCode.CANNOT_BIND_TO_SERVICE: return "CANNOT_BIND_TO_SERVICE";
            case AgeSignalsErrorCode.PLAY_STORE_VERSION_OUTDATED: return "PLAY_STORE_VERSION_OUTDATED";
            case AgeSignalsErrorCode.PLAY_SERVICES_VERSION_OUTDATED: return "PLAY_SERVICES_VERSION_OUTDATED";
            case AgeSignalsErrorCode.CLIENT_TRANSIENT_ERROR: return "CLIENT_TRANSIENT_ERROR";
            case AgeSignalsErrorCode.APP_NOT_OWNED: return "APP_NOT_OWNED";
            case AgeSignalsErrorCode.SDK_VERSION_OUTDATED: return "SDK_VERSION_OUTDATED";
            case AgeSignalsErrorCode.DEVICE_NOT_SUPPORTED: return "DEVICE_NOT_SUPPORTED";
            case AgeSignalsErrorCode.INTERNAL_ERROR: return "INTERNAL_ERROR";
            default: return "SDK_ERROR";
        }
    }
}
