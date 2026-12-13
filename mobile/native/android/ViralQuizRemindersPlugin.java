package com.playviralquiz.mobile;

import android.Manifest;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(name = "ViralQuizReminders", permissions = {
    @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public final class ViralQuizRemindersPlugin extends Plugin {
    private ViralQuizReminderEngine engine;
    private volatile String pendingRevision;
    @Override public void load() { engine = new ViralQuizReminderEngine(getContext()); }
    private String permission() {
        if (engine.permissionGranted()) return "granted";
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.DENIED
                && getPermissionState("notifications") != PermissionState.GRANTED) return "prompt";
        return "denied";
    }
    private void resolve(PluginCall call, JSObject result) { getBridge().executeOnMainThread(() -> call.resolve(result)); }
    private void reject(PluginCall call, String code) { getBridge().executeOnMainThread(() -> call.reject(code)); }
    private void result(PluginCall call) { resolve(call, engine.status(call.getString("accountKey"), permission())); }
    private void failure(PluginCall call, Exception error) {
        String code = error.getMessage();
        reject(call, code != null && code.matches("reminder_(invalid|account_required|cancelled|clock_out_of_sync|storage_unavailable)") ? code : "reminder_unavailable");
    }
    @PluginMethod public void status(PluginCall call) {
        try { result(call); } catch (Exception error) { failure(call, error); }
    }
    @PluginMethod public void enable(PluginCall call) {
        try {
            engine.validate(call.getData(), true);
            if (pendingRevision != null) { reject(call, "reminder_busy"); return; }
            String revision = engine.invalidate();
            if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
                pendingRevision = revision;
                requestPermissionForAlias("notifications", call, "notificationPermission");
            } else { engine.enable(call.getData(), revision);result(call); }
        } catch (Exception error) { failure(call, error); }
    }
    @PermissionCallback private void notificationPermission(PluginCall call) {
        String revision = pendingRevision;pendingRevision = null;
        if (call == null) return;
        try {
            if (revision == null || !engine.matches(revision)) { reject(call, "reminder_cancelled"); return; }
            engine.enable(call.getData(), revision);result(call);
        } catch (Exception error) { failure(call, error); }
    }
    @PluginMethod public void sync(PluginCall call) {
        try { engine.sync(call.getData());result(call); } catch (Exception error) { failure(call, error); }
    }
    @PluginMethod public void disable(PluginCall call) {
        try { engine.disable();JSObject out = new JSObject();out.put("enabled", false);resolve(call, out); } catch (Exception error) { failure(call, error); }
    }
    @PluginMethod public void clearAccount(PluginCall call) {
        try { engine.clearAccount();JSObject out = new JSObject();out.put("enabled", false);resolve(call, out); } catch (Exception error) { failure(call, error); }
    }
}
