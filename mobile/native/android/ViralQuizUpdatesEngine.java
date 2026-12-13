package com.playviralquiz.mobile;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import androidx.lifecycle.Lifecycle;
import androidx.lifecycle.LifecycleOwner;
import com.getcapacitor.JSObject;
import com.google.android.gms.tasks.Task;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.InstallState;
import com.google.android.play.core.install.InstallStateUpdatedListener;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.InstallStatus;
import com.google.android.play.core.install.model.UpdateAvailability;
import java.util.function.Consumer;
import java.util.function.Supplier;

/** Play-owned flexible updates only. No polling, persistent data or automatic installation. */
final class ViralQuizUpdatesEngine implements AutoCloseable {
    interface ConsentFlow {
        Task<Integer> start(AppUpdateInfo info, Activity activity, AppUpdateOptions options);
    }
    private static final AppUpdateOptions FLEXIBLE = AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE)
        .setAllowAssetPackDeletion(false).build();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final AppUpdateManager manager;
    private final ConsentFlow consentFlow;
    private final Supplier<Activity> activity;
    private final Consumer<JSObject> events;
    private final String packageName, currentVersion;
    private final long currentBuild;
    private final InstallStateUpdatedListener listener = value -> onMain(() -> installedState(value));
    private String state = "unavailable";
    private int latestBuild = -1;
    private long downloaded = -1, total = -1, revision, installRevision;
    private boolean flexibleAllowed, pendingAction, listening, closed;

    ViralQuizUpdatesEngine(AppUpdateManager manager, Supplier<Activity> activity, String packageName,
            String currentVersion, long currentBuild, Consumer<JSObject> events) {
        this(manager, activity, packageName, currentVersion, currentBuild, events, manager::startUpdateFlow);
    }

    ViralQuizUpdatesEngine(AppUpdateManager manager, Supplier<Activity> activity, String packageName,
            String currentVersion, long currentBuild, Consumer<JSObject> events, ConsentFlow consentFlow) {
        this.manager = manager; this.activity = activity; this.packageName = packageName;
        this.consentFlow = consentFlow;
        this.currentVersion = currentVersion; this.currentBuild = currentBuild; this.events = events;
        onMain(() -> {
            try { manager.registerListener(listener); listening = true; }
            catch (RuntimeException ignored) { unavailable(); }
        });
    }

    private void onMain(Runnable action) {
        if (Looper.myLooper() == Looper.getMainLooper()) action.run();
        else main.post(action);
    }

    private JSObject snapshot(boolean cancelled) {
        JSObject out = new JSObject().put("platform", "android").put("currentVersion", currentVersion)
            .put("currentBuild", currentBuild).put("state", state).put("flexibleAllowed", flexibleAllowed)
            .put("storeOnly", false);
        if (latestBuild > currentBuild) out.put("latestBuild", latestBuild);
        if (downloaded >= 0) out.put("bytesDownloaded", downloaded);
        if (total > 0) out.put("totalBytes", total);
        if (cancelled) out.put("cancelled", true);
        return out;
    }

    private void changed(boolean cancelled) {
        revision++;
        if (!closed) events.accept(snapshot(cancelled));
    }

    private void unavailable() {
        state = "unavailable"; flexibleAllowed = false; latestBuild = -1; downloaded = total = -1;
        changed(false);
    }

    private boolean inProgress() {
        return state.equals("downloading") || state.equals("downloaded") || state.equals("installing");
    }

    private int targetVersion(AppUpdateInfo value) {
        if (!listening || !packageName.equals(value.packageName())) return -1;
        int availability = value.updateAvailability();
        if (availability != UpdateAvailability.UPDATE_AVAILABLE
                && availability != UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS) return -1;
        int version = value.availableVersionCode();
        return version > currentBuild ? version : -1;
    }

    private int infoStatus(AppUpdateInfo value) {
        // Play defines this field only while an update is in progress, including
        // a flexible download awaiting the user's explicit completion action.
        return value.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
            ? value.installStatus() : InstallStatus.UNKNOWN;
    }

    private void bindRestoredTarget(AppUpdateInfo value) {
        int target = targetVersion(value);
        if (!inProgress() || latestBuild > currentBuild || target <= currentBuild) return;
        // InstallState has no version code. A first info response can bind that
        // missing metadata, but must not overwrite a newer listener state/bytes.
        latestBuild = target;
        flexibleAllowed = value.isUpdateTypeAllowed(FLEXIBLE);
        changed(false);
    }

    private void info(AppUpdateInfo value) {
        if (!listening || !packageName.equals(value.packageName())) { unavailable(); return; }
        int availability = value.updateAvailability();
        latestBuild = targetVersion(value);
        flexibleAllowed = latestBuild > currentBuild && value.isUpdateTypeAllowed(FLEXIBLE);
        downloaded = total = -1;
        int status = latestBuild > currentBuild ? infoStatus(value) : InstallStatus.UNKNOWN;
        if (status == InstallStatus.DOWNLOADED) state = "downloaded";
        else if (status == InstallStatus.INSTALLING) state = "installing";
        else if (status == InstallStatus.DOWNLOADING || status == InstallStatus.PENDING) {
            state = "downloading";
            if (status == InstallStatus.DOWNLOADING) {
                downloaded = Math.max(0, value.bytesDownloaded()); total = Math.max(0, value.totalBytesToDownload());
            }
        } else if (status == InstallStatus.FAILED) state = "failed";
        else if (availability == UpdateAvailability.UPDATE_NOT_AVAILABLE || status == InstallStatus.INSTALLED) {
            state = "up_to_date"; flexibleAllowed = false; latestBuild = -1;
        } else if (availability == UpdateAvailability.UPDATE_AVAILABLE && latestBuild > currentBuild) state = "available";
        else { state = "unavailable"; flexibleAllowed = false; }
        changed(status == InstallStatus.CANCELED);
    }

    private void installedState(InstallState value) {
        if (closed || !packageName.equals(value.packageName())) return;
        downloaded = total = -1;
        switch (value.installStatus()) {
            case InstallStatus.PENDING: state = "downloading"; break;
            case InstallStatus.DOWNLOADING:
                state = "downloading";
                downloaded = Math.max(0, value.bytesDownloaded()); total = Math.max(0, value.totalBytesToDownload());
                break;
            case InstallStatus.DOWNLOADED: state = "downloaded"; break;
            case InstallStatus.INSTALLING: state = "installing"; break;
            case InstallStatus.INSTALLED:
                state = "up_to_date"; flexibleAllowed = false; latestBuild = -1; break;
            case InstallStatus.CANCELED:
                state = latestBuild > currentBuild ? "available" : "unavailable"; break;
            case InstallStatus.FAILED: state = "failed"; break;
            default: return;
        }
        // DOWNLOADED only notifies. completeUpdate is never called from this listener.
        installRevision++;
        changed(value.installStatus() == InstallStatus.CANCELED);
    }

    private void fetch(Consumer<AppUpdateInfo> success, Runnable failure) {
        boolean[] done = {false};
        Runnable timeout = () -> { if (!closed && !done[0]) { done[0] = true; failure.run(); } };
        main.postDelayed(timeout, 10000);
        try {
            manager.getAppUpdateInfo().addOnCompleteListener(task -> onMain(() -> {
                if (closed || done[0]) return;
                done[0] = true; main.removeCallbacks(timeout);
                if (task.isSuccessful() && task.getResult() != null) success.accept(task.getResult());
                else failure.run();
            }));
        } catch (RuntimeException ignored) {
            done[0] = true; main.removeCallbacks(timeout); failure.run();
        }
    }

    void check(Consumer<JSObject> reply) {
        onMain(() -> {
            if (closed) { reply.accept(snapshot(false)); return; }
            long requestedRevision = revision;
            fetch(value -> {
                // A newer installer event must not be overwritten by an older info response.
                if (revision == requestedRevision) info(value);
                else bindRestoredTarget(value);
                reply.accept(snapshot(false));
            }, () -> {
                if (revision == requestedRevision) unavailable();
                reply.accept(snapshot(false));
            });
        });
    }

    private Activity foregroundActivity() {
        Activity current = activity.get();
        if (current == null || current.isFinishing() || current.isDestroyed()
                || !(current instanceof LifecycleOwner)
                || !((LifecycleOwner) current).getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.RESUMED)) return null;
        return current;
    }

    void startUpdate(Consumer<JSObject> reply) {
        onMain(() -> {
            if (closed || pendingAction) { reply.accept(snapshot(false)); return; }
            pendingAction = true;
            long requestedRevision = revision;
            fetch(value -> {
                if (revision != requestedRevision && inProgress()) {
                    bindRestoredTarget(value);
                    pendingAction = false; reply.accept(snapshot(false)); return;
                }
                info(value);
                Activity current = foregroundActivity();
                if (!state.equals("available") || !flexibleAllowed || current == null || !listening) {
                    pendingAction = false; reply.accept(snapshot(false)); return;
                }
                try {
                    // The freshly fetched info is used exactly once. Play owns user consent.
                    long consentRevision = installRevision;
                    consentFlow.start(value, current, FLEXIBLE).addOnCompleteListener(task -> onMain(() -> {
                        if (closed) return;
                        pendingAction = false;
                        boolean cancelled = task.isCanceled()
                            || (task.isSuccessful() && Integer.valueOf(Activity.RESULT_CANCELED).equals(task.getResult()));
                        if (cancelled) state = "available";
                        else if (task.isSuccessful() && Integer.valueOf(Activity.RESULT_OK).equals(task.getResult())) {
                            if (installRevision == consentRevision && !inProgress()) state = "downloading";
                        } else if (!task.isSuccessful()) {
                            unavailable(); reply.accept(snapshot(false)); return;
                        } else state = "failed";
                        changed(cancelled); reply.accept(snapshot(cancelled));
                    }));
                } catch (RuntimeException ignored) {
                    pendingAction = false; unavailable(); reply.accept(snapshot(false));
                }
            }, () -> {
                pendingAction = false;
                if (revision == requestedRevision) unavailable();
                reply.accept(snapshot(false));
            });
        });
    }

    void completeUpdate(Consumer<JSObject> reply) {
        onMain(() -> {
            if (closed || pendingAction) { reply.accept(snapshot(false)); return; }
            pendingAction = true;
            long requestedRevision = revision;
            fetch(value -> {
                if (revision == requestedRevision) info(value);
                else bindRestoredTarget(value);
                // A fresh Play DOWNLOADED state AND this foreground user call are required.
                int target = targetVersion(value);
                if (!state.equals("downloaded") || target <= currentBuild || target != latestBuild
                        || infoStatus(value) != InstallStatus.DOWNLOADED
                        || foregroundActivity() == null) {
                    pendingAction = false; reply.accept(snapshot(false)); return;
                }
                try {
                    manager.completeUpdate().addOnCompleteListener(task -> onMain(() -> {
                        if (closed) return;
                        pendingAction = false;
                        if (!state.equals("up_to_date")) state = task.isSuccessful() ? "installing" : "failed";
                        changed(false); reply.accept(snapshot(false));
                    }));
                } catch (RuntimeException ignored) {
                    pendingAction = false; state = "failed"; changed(false); reply.accept(snapshot(false));
                }
            }, () -> {
                pendingAction = false;
                if (revision == requestedRevision) unavailable();
                reply.accept(snapshot(false));
            });
        });
    }

    @Override public void close() {
        onMain(() -> {
            if (closed) return;
            closed = true; main.removeCallbacksAndMessages(null);
            if (listening) {
                try { manager.unregisterListener(listener); } catch (RuntimeException ignored) {}
                listening = false;
            }
        });
    }
}
