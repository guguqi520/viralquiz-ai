package com.playviralquiz.mobile;

import android.content.pm.PackageInfo;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;

/** Official Google Play FLEXIBLE update bridge; no download URL or forced restart. */
@CapacitorPlugin(name = "ViralQuizUpdates")
public final class ViralQuizUpdatesPlugin extends Plugin {
    private ViralQuizUpdatesEngine engine;
    private String currentVersion = BuildConfig.VERSION_NAME;
    private long currentBuild = BuildConfig.VERSION_CODE;

    @Override public void load() {
        try {
            PackageInfo installed = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            if (installed.versionName != null) currentVersion = installed.versionName;
            currentBuild = Build.VERSION.SDK_INT >= 28 ? installed.getLongVersionCode() : installed.versionCode;
            engine = new ViralQuizUpdatesEngine(AppUpdateManagerFactory.create(getContext()), this::getActivity,
                getContext().getPackageName(), currentVersion, currentBuild,
                result -> notifyListeners("updateState", result));
        } catch (Exception ignored) { engine = null; }
    }

    private void unavailable(PluginCall call) {
        call.resolve(new JSObject().put("platform", "android").put("currentVersion", currentVersion)
            .put("currentBuild", currentBuild).put("state", "unavailable").put("flexibleAllowed", false)
            .put("storeOnly", false));
    }

    /** Local build identity only; no Play request or device identifier. */
    @PluginMethod public void feedbackInfo(PluginCall call) {
        call.resolve(new JSObject().put("currentBuild", currentBuild).put("currentVersion", currentVersion)
            .put("model", Build.MODEL).put("os", Build.VERSION.RELEASE));
    }

    @PluginMethod public void check(PluginCall call) {
        if (engine == null) unavailable(call); else engine.check(call::resolve);
    }

    @PluginMethod public void startUpdate(PluginCall call) {
        if (engine == null) unavailable(call); else engine.startUpdate(call::resolve);
    }

    @PluginMethod public void completeUpdate(PluginCall call) {
        if (engine == null) unavailable(call); else engine.completeUpdate(call::resolve);
    }

    @Override protected void handleOnDestroy() {
        if (engine != null) engine.close();
        engine = null;
    }
}
