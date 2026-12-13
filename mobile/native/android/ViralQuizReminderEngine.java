package com.playviralquiz.mobile;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Base64;
import com.getcapacitor.JSObject;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.UUID;
import org.json.JSONObject;

/** One opted-in owner, one inexact alarm, no network/token/email storage. */
final class ViralQuizReminderEngine {
    static final String FIRE = "com.playviralquiz.mobile.DAILY_REMINDER";
    private static final String CHANNEL = "vq_daily_journey_v1";
    private static final int ID = 71203;
    private static final Object LOCK = new Object();
    private final Context context;
    private final SharedPreferences prefs;
    ViralQuizReminderEngine(Context context) {
        this.context = context.getApplicationContext();
        prefs = this.context.getSharedPreferences("vq_local_reminders_v1", Context.MODE_PRIVATE);
    }
    static String key(String value) {
        if (value == null || !value.matches("[a-f0-9]{64}")) throw new IllegalArgumentException("reminder_account_required");
        return value;
    }
    private String value(String name) { return prefs.getString(name, ""); }
    private void save(SharedPreferences.Editor edit) {
        if (!edit.commit()) throw new IllegalStateException("reminder_storage_unavailable");
    }
    private NotificationManager notifications() { return context.getSystemService(NotificationManager.class); }
    private boolean allowed() {
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        NotificationManager manager = notifications();
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        return manager.areNotificationsEnabled() && (channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE);
    }
    private PendingIntent alarm(String generation, String day) {
        Intent intent = new Intent(context, ViralQuizReminderReceiver.class).setAction(FIRE)
            .putExtra("generation", generation).putExtra("day", day);
        return PendingIntent.getBroadcast(context, ID, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    private void cancel() {
        context.getSystemService(AlarmManager.class).cancel(alarm("", ""));
        notifications().cancel(ID);
        save(prefs.edit().remove("nextAt").remove("nextDay"));
    }
    String invalidate() {
        synchronized (LOCK) {
            String revision = UUID.randomUUID().toString();
            save(prefs.edit().putString("generation", revision));
            return revision;
        }
    }
    boolean matches(String revision) { synchronized (LOCK) { return revision.equals(value("generation")); } }
    private static String text(JSONObject data, String name, String fallback, int max) {
        String value = data.has(name) ? data.optString(name, "") : fallback;
        if (value.trim().isEmpty() || value.codePointCount(0, value.length()) > max || value.matches("(?s).*[\\x00-\\x1f\\x7f].*"))
            throw new IllegalArgumentException("reminder_invalid");
        return value.trim();
    }
    void validate(JSONObject data, boolean enabling) {
        key(data.optString("accountKey", ""));
        String zone = data.optString("timeZone", "");
        ViralQuizReminderClock.zone(zone);
        String time = data.optString("time", enabling ? "" : value("time"));
        // A sync for a never-enabled player only needs identity/progress.
        if (enabling || !time.isEmpty()) ViralQuizReminderClock.time(time);
        if (enabling || data.has("title")) text(data, "title", value("title"), 80);
        if (enabling || data.has("body")) text(data, "body", value("body"), 240);
        Instant server = Instant.parse(data.optString("serverNow"));
        if (Math.abs(server.toEpochMilli() - System.currentTimeMillis()) > 10 * 60 * 1000)
            throw new IllegalArgumentException("reminder_clock_out_of_sync");
        String completed = ViralQuizReminderClock.day(data.optString("completedDate", ""));
        if (completed.compareTo(server.atZone(ViralQuizReminderClock.zone(zone)).toLocalDate().toString()) > 0)
            throw new IllegalArgumentException("reminder_invalid");
    }
    void enable(JSONObject data, String revision) {
        synchronized (LOCK) {
            if (!matches(revision)) throw new IllegalStateException("reminder_cancelled");
            validate(data, true);
            cancel();
            String owner = data.optString("accountKey");
            String completed = data.optString("completedDate", "");
            if (owner.equals(value("accountKey"))) completed = ViralQuizReminderClock.later(completed, value("completedDate"));
            save(prefs.edit().putString("accountKey", owner).putString("time", data.optString("time"))
                .putString("timeZone", data.optString("timeZone")).putString("title", text(data,"title","",80))
                .putString("body", text(data,"body","",240)).putString("completedDate", completed).putBoolean("enabled", allowed()));
            schedule();
        }
    }
    void sync(JSONObject data) {
        synchronized (LOCK) {
            validate(data, false);
            invalidate(); // also invalidates any permission dialog for an old state
            if (!data.optString("accountKey").equals(value("accountKey"))) { clearAccount(); return; }
            String zone = data.optString("timeZone");
            // Account timezone comes from the server. A change rebuilds future alarms;
            // device timezone broadcasts never silently replace this saved zone.
            SharedPreferences.Editor edit = prefs.edit().putString("timeZone", zone)
                .putString("completedDate", ViralQuizReminderClock.later(value("completedDate"), data.optString("completedDate", "")));
            if (data.has("time")) edit.putString("time", data.optString("time"));
            if (data.has("title")) edit.putString("title", text(data,"title","",80));
            if (data.has("body")) edit.putString("body", text(data,"body","",240));
            save(edit);cancel();schedule();
        }
    }
    void disable() {
        synchronized (LOCK) { invalidate();save(prefs.edit().putBoolean("enabled", false));cancel(); }
    }
    void clearAccount() {
        synchronized (LOCK) {
            // Date-only delivery cap survives logout; no previous identity is retained.
            String handled = value("handledDate");
            cancel();save(prefs.edit().clear().putString("handledDate", handled).putString("generation", UUID.randomUUID().toString()));
        }
    }
    void clearIfSessionOwnerChanged(String token) {
        synchronized (LOCK) {
            if (value("accountKey").isEmpty()) return;
            String candidate = "";
            try {
                String[] parts = token.split("\\.");
                String subject = new JSONObject(new String(Base64.decode(parts[1], Base64.URL_SAFE | Base64.NO_WRAP), StandardCharsets.UTF_8)).optString("sub", "");
                if (subject.matches("[A-Za-z0-9-]{1,80}")) {
                    byte[] bytes = MessageDigest.getInstance("SHA-256").digest(("viralquiz-reminder-account-v1:" + subject).getBytes(StandardCharsets.UTF_8));
                    StringBuilder hex = new StringBuilder();
                    for (byte b : bytes) hex.append(String.format("%02x", b & 255));
                    candidate = hex.toString();
                }
            } catch (Exception ignored) { /* An unreadable subject can only cancel. */ }
            // Decoding is not authentication. This comparison can revoke an
            // old reminder only; it cannot enable one or grant account access.
            if (!candidate.equals(value("accountKey"))) clearAccount();
        }
    }
    void restore() { synchronized (LOCK) { cancel();schedule(); } }
    private void schedule() {
        if (!prefs.getBoolean("enabled", false)) return;
        if (!allowed()) { save(prefs.edit().putBoolean("enabled", false)); return; }
        ViralQuizReminderClock.Plan next = ViralQuizReminderClock.next(System.currentTimeMillis(), value("timeZone"), value("time"), value("completedDate"), value("handledDate"));
        save(prefs.edit().putLong("nextAt", next.at).putString("nextDay", next.day));
        // No exact-alarm permission. The OS may defer this non-critical reminder.
        context.getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.at, alarm(value("generation"), next.day));
    }
    void receive(Intent intent) {
        synchronized (LOCK) {
            if (!FIRE.equals(intent.getAction())) { restore(); return; }
            String generation = intent.getStringExtra("generation"), day = intent.getStringExtra("day");
            if (generation == null || !generation.equals(value("generation")) || !prefs.getBoolean("enabled", false)) return;
            long now = System.currentTimeMillis();
            boolean deliver = day != null && day.equals(value("nextDay")) && now >= prefs.getLong("nextAt", Long.MAX_VALUE)
                && allowed() && ViralQuizReminderClock.mayDeliver(now, value("timeZone"), day, value("completedDate"), value("handledDate"));
            if (deliver) {
                // Write first: duplicate broadcasts or a crash cannot post twice today.
                save(prefs.edit().putString("handledDate", day));
                NotificationManager manager = notifications();
                manager.createNotificationChannel(new NotificationChannel(CHANNEL, value("title"), NotificationManager.IMPORTANCE_DEFAULT));
                Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
                if (launch != null) {
                    launch.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    PendingIntent tap = PendingIntent.getActivity(context, ID, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                    manager.notify(ID, new Notification.Builder(context, CHANNEL).setSmallIcon(android.R.drawable.ic_dialog_info)
                        .setContentTitle(value("title")).setContentText(value("body")).setContentIntent(tap)
                        .setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).setOnlyAlertOnce(true).build());
                }
            }
            save(prefs.edit().remove("nextAt").remove("nextDay"));schedule();
        }
    }
    JSObject status(String owner, String permission) {
        synchronized (LOCK) {
            boolean mine = key(owner).equals(value("accountKey"));
            boolean enabled = mine && prefs.getBoolean("enabled", false) && allowed();
            long next = enabled ? prefs.getLong("nextAt", 0) : 0;
            JSObject result = new JSObject();
            result.put("available", true);result.put("platform", "android");result.put("permission", permission);
            result.put("enabled", enabled);result.put("scheduledCount", next > 0 ? 1 : 0);
            result.put("nextAt", next > 0 ? Instant.ofEpochMilli(next).toString() : JSONObject.NULL);
            result.put("time", mine ? value("time") : "");result.put("timeZone", mine ? value("timeZone") : "");
            return result;
        }
    }
    boolean permissionGranted() { return allowed(); }
}
