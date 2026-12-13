package com.playviralquiz.mobile;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

/** Local encrypted token storage; server-side access checks remain authoritative. */
@CapacitorPlugin(name = "ViralQuizSession")
public final class ViralQuizSessionPlugin extends Plugin {
    private ViralQuizSessionStore store;

    @Override public void load() {
        store = new ViralQuizSessionStore(getContext());
    }

    private void resolve(PluginCall call, JSObject result) {
        // Capacitor installs the current page's reply proxy after dispatching
        // plugin work. Deliver only after that main-thread listener returns;
        // an immediate empty-store result must not reach the previous page.
        getBridge().executeOnMainThread(() -> call.resolve(result));
    }

    private void reject(PluginCall call, String code) {
        getBridge().executeOnMainThread(() -> call.reject(code));
    }

    @PluginMethod public void load(PluginCall call) {
        try {
            ViralQuizSessionStore.Snapshot snapshot = store.load();
            JSObject result = new JSObject();
            result.put("revision", snapshot.revision);
            if (snapshot.session == null) result.put("session", JSONObject.NULL);
            else {
                JSObject session = new JSObject();
                session.put("token", snapshot.session.token);
                session.put("refresh", snapshot.session.refresh);
                result.put("session", session);
            }
            resolve(call, result);
        } catch (ViralQuizSessionStore.StoreException error) {
            reject(call, error.code);
        } catch (Exception error) {
            reject(call, "session_storage_unavailable");
        }
    }

    @PluginMethod public void save(PluginCall call) {
        if (!(call.getData().opt("token") instanceof String)
                || !(call.getData().opt("refresh") instanceof String)
                || !(call.getData().opt("expectedRevision") instanceof String)) {
            reject(call, "session_invalid");
            return;
        }
        try {
            String revision = store.save(call.getString("token"), call.getString("refresh"),
                call.getString("expectedRevision"));
            new ViralQuizReminderEngine(getContext()).clearIfSessionOwnerChanged(call.getString("token"));
            JSObject result = new JSObject();
            result.put("revision", revision);
            resolve(call, result);
        } catch (ViralQuizSessionStore.StoreException error) {
            reject(call, error.code);
        } catch (Exception error) {
            reject(call, "session_storage_unavailable");
        }
    }

    @PluginMethod public void clear(PluginCall call) {
        if (call.getData().has("expectedRevision")
                && !(call.getData().opt("expectedRevision") instanceof String)) {
            reject(call, "session_conflict");
            return;
        }
        try {
            String revision = store.clear(call.getString("expectedRevision"));
            // Stop pending local messages even if the WebView closes immediately
            // after a successful logout. A conflict must not clear a newer owner.
            new ViralQuizReminderEngine(getContext()).clearAccount();
            JSObject result = new JSObject();
            result.put("revision", revision);
            resolve(call, result);
        } catch (ViralQuizSessionStore.StoreException error) {
            reject(call, error.code);
        } catch (Exception error) {
            reject(call, "session_storage_unavailable");
        }
    }
}
