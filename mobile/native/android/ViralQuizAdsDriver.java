package com.playviralquiz.mobile;

import com.getcapacitor.JSObject;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;

/** SDK-neutral interface: disabled builds do not contain Google advertising SDKs. */
interface ViralQuizAdsDriver {
    JSObject readiness();
    void requestConsent(boolean allowForm, Consumer<JSObject> callback);
    void loadInterstitial(Consumer<JSObject> callback);
    void showInterstitial(Consumer<JSObject> callback);
    void privacyOptions(BooleanSupplier userInterfaceAllowed, Consumer<JSObject> callback);
    void suspendPresentation();
    void discard();
    void close();
}
