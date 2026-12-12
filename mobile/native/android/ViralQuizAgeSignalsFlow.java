package com.playviralquiz.mobile;

import java.util.Set;

/**
 * One ephemeral age-signal request. This is neither account age storage nor a
 * membership decision. All methods/callbacks run on the Android main thread.
 */
final class ViralQuizAgeSignalsFlow {
    static final long TIMEOUT_MS = 15000;

    interface Callback<T> {
        void success(T value);
        void failure(String code);
    }
    interface Provider {
        void features(Callback<Set<String>> callback);
        void access(Callback<String> callback);
        void signals(Callback<Signals> callback);
    }
    interface Clock { long now(); }
    interface Scheduler {
        void after(Runnable action, long delay);
        void cancel(Runnable action);
    }
    interface Receiver { void accept(Result result); }

    static final class Signals {
        final Integer lower, upper;
        final String source, significantChange;
        Signals(Integer lower, Integer upper, String source, String significantChange) {
            this.lower = lower;
            this.upper = upper;
            this.source = source;
            this.significantChange = significantChange;
        }
    }

    static final class Result {
        final String applicability, accessStatus, errorCode;
        final Signals signals;
        Result(String applicability, String accessStatus, Signals signals, String errorCode) {
            this.applicability = applicability;
            this.accessStatus = accessStatus;
            this.signals = signals;
            this.errorCode = errorCode;
        }
    }

    private static final class Request {
        Receiver receiver;
        final long deadline;
        final boolean requestAccess;
        Runnable watchdog;
        String applicability = "unknown";
        String accessStatus;
        Request(Receiver receiver, long deadline, boolean requestAccess) {
            this.receiver = receiver;
            this.deadline = deadline;
            this.requestAccess = requestAccess;
        }
    }

    private final Provider provider;
    private final Clock clock;
    private final Scheduler scheduler;
    private Request current;
    private boolean foreground = true;
    private boolean destroyed;

    ViralQuizAgeSignalsFlow(Provider provider, Clock clock, Scheduler scheduler) {
        this.provider = provider;
        this.clock = clock;
        this.scheduler = scheduler;
    }

    void read(Receiver receiver) { begin(false, false, receiver); }
    void requestAccess(boolean userInitiated, Receiver receiver) {
        begin(true, userInitiated, receiver);
    }

    private void begin(boolean access, boolean userInitiated, Receiver receiver) {
        if (access && !userInitiated) {
            receiver.accept(new Result("unknown", null, null, "USER_ACTION_REQUIRED"));
            return;
        }
        if (destroyed || !foreground) {
            receiver.accept(new Result("unknown", null, null, "LIFECYCLE_CHANGED"));
            return;
        }
        if (current != null) {
            receiver.accept(new Result("unknown", null, null, "REQUEST_IN_PROGRESS"));
            return;
        }
        Request request = new Request(receiver, clock.now() + TIMEOUT_MS, access);
        current = request;
        request.watchdog = () -> {
            if (current != request) return;
            long remaining = request.deadline - clock.now();
            if (remaining > 0) scheduler.after(request.watchdog, remaining);
            else fail(request, "TIMEOUT");
        };
        scheduler.after(request.watchdog, TIMEOUT_MS);
        try {
            provider.features(new Callback<Set<String>>() {
                @Override public void success(Set<String> features) {
                    if (!live(request)) return;
                    if (features == null) { fail(request, "INVALID_RESPONSE"); return; }
                    if (features.contains("MANDATORY_SHARING")) {
                        request.applicability = "required";
                        // A future feature could impose another restriction.
                        // Keep the known mandatory requirement, but do not
                        // silently ignore an unrecognized feature beside it.
                        if (features.size() != 1) { fail(request, "INVALID_RESPONSE"); return; }
                        if (request.requestAccess) access(request);
                        else signals(request);
                    } else if (features.isEmpty()) {
                        // Optional regions do not request sharing or collect age.
                        request.applicability = "optional";
                        finish(request, null, null);
                    } else fail(request, "INVALID_RESPONSE");
                }
                @Override public void failure(String code) { fail(request, code); }
            });
        } catch (RuntimeException error) { fail(request, "SDK_ERROR"); }
    }

    private void access(Request request) {
        try {
            provider.access(new Callback<String>() {
                @Override public void success(String status) {
                    if (!live(request)) return;
                    if (!"SHARED".equals(status) && !"NOT_SHARED".equals(status)
                            && !"VERIFICATION_REQUIRED".equals(status)) {
                        fail(request, "INVALID_RESPONSE");
                        return;
                    }
                    request.accessStatus = status;
                    if ("SHARED".equals(status)) signals(request);
                    else finish(request, null, null);
                }
                @Override public void failure(String code) { fail(request, code); }
            });
        } catch (RuntimeException error) { fail(request, "SDK_ERROR"); }
    }

    private void signals(Request request) {
        try {
            provider.signals(new Callback<Signals>() {
                @Override public void success(Signals value) {
                    if (!live(request)) return;
                    if (value == null || (value.lower == null && value.upper == null
                            && value.source == null)) {
                        // A passive read cannot distinguish not-shared from
                        // verification-required. Never invent an access status.
                        fail(request, "AGE_RANGE_UNAVAILABLE");
                    } else if (!valid(value)) fail(request, "INVALID_RESPONSE");
                    else finish(request, value, null);
                }
                @Override public void failure(String code) { fail(request, code); }
            });
        } catch (RuntimeException error) { fail(request, "SDK_ERROR"); }
    }

    static boolean valid(Signals value) {
        if (value == null || value.lower == null || value.lower < 0 || value.lower > 18) return false;
        if (value.upper != null && (value.upper < 2 || value.upper > 18 || value.upper < value.lower)) return false;
        if (!"TIER_A".equals(value.source) && !"TIER_B".equals(value.source)
                && !"TIER_C".equals(value.source) && !"TIER_D".equals(value.source)) return false;
        return value.significantChange == null || "APPROVED".equals(value.significantChange)
            || "PENDING".equals(value.significantChange) || "DECLINED".equals(value.significantChange);
    }

    // App age policy only. This cannot grant membership or approve a purchase
    // context. The native launch path obtains this Result from a fresh read,
    // never from a JavaScript argument or a previous successful decision.
    static boolean allowsNewActivity(Result result) {
        if (result == null || result.errorCode != null) return false;
        if ("optional".equals(result.applicability))
            return result.signals == null && result.accessStatus == null;
        if (!"required".equals(result.applicability) || !valid(result.signals)) return false;
        if (result.accessStatus != null && !"SHARED".equals(result.accessStatus)) return false;
        return result.signals.lower >= 13 && (result.signals.significantChange == null
            || "APPROVED".equals(result.signals.significantChange));
    }

    private boolean live(Request request) {
        if (current != request) return false;
        if (clock.now() >= request.deadline) { fail(request, "TIMEOUT"); return false; }
        return true;
    }

    private void fail(Request request, String code) {
        if (current != request) return;
        finish(request, null, code == null ? "SDK_ERROR" : code);
    }

    private void finish(Request request, Signals signals, String error) {
        if (current != request) return;
        current = null;
        scheduler.cancel(request.watchdog);
        Receiver receiver = request.receiver;
        request.receiver = null;
        receiver.accept(new Result(request.applicability, request.accessStatus, signals, error));
    }

    void pause() {
        foreground = false;
        if (current != null) fail(current, "LIFECYCLE_CHANGED");
    }
    void cancel() { if (current != null) fail(current, "REQUEST_CANCELED"); }
    void resume() { if (!destroyed) foreground = true; }
    void destroy() {
        destroyed = true;
        pause();
    }
}
