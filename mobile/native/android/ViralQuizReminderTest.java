package com.playviralquiz.mobile;

import static org.junit.Assert.*;
import android.Manifest;
import android.app.Instrumentation;
import android.app.NotificationManager;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Ephemeral emulator only. Synthetic owner, isolated preferences, real OS
 * alarm/notification APIs. No server/account/purchase operation occurs. */
@RunWith(AndroidJUnit4.class)
public final class ViralQuizReminderTest {
    private Instrumentation instrumentation;
    private Context context;
    private SharedPreferences preferences;
    private ViralQuizReminderEngine engine;
    private String storage;
    private static final String OWNER = "a".repeat(64);
    private void awaitNotificationCount(int expected) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        long deadline = SystemClock.elapsedRealtime() + 3000;
        while (manager.getActiveNotifications().length != expected && SystemClock.elapsedRealtime() < deadline) SystemClock.sleep(20);
        assertEquals(expected, manager.getActiveNotifications().length);
    }
    private JSONObject input() throws Exception {
        return new JSONObject().put("accountKey", OWNER).put("time", "20:00").put("timeZone", "UTC")
            .put("serverNow", Instant.now().toString()).put("completedDate", "")
            .put("title", "ViralQuiz test reminder").put("body", "Synthetic emulator test. No player account.");
    }
    @Before public void setup() {
        instrumentation = InstrumentationRegistry.getInstrumentation();
        Context original = instrumentation.getTargetContext();
        storage = "vq_reminder_test_" + UUID.randomUUID();
        context = new ContextWrapper(original) {
            @Override public Context getApplicationContext() { return this; }
            @Override public SharedPreferences getSharedPreferences(String name, int mode) { return super.getSharedPreferences(storage, mode); }
        };
        preferences = context.getSharedPreferences(storage, Context.MODE_PRIVATE);
        engine = new ViralQuizReminderEngine(context);
        if (Build.VERSION.SDK_INT >= 33) instrumentation.getUiAutomation().grantRuntimePermission(original.getPackageName(), Manifest.permission.POST_NOTIFICATIONS);
        engine.clearAccount();
    }
    @After public void cleanup() {
        if (engine != null) engine.clearAccount();
        if (context != null) context.deleteSharedPreferences(storage);
    }
    @Test public void enabledScheduleSurvivesFreshInstanceAndCompletionRemovesToday() throws Exception {
        engine.enable(input(), engine.invalidate());
        assertTrue(engine.status(OWNER, "granted").getBoolean("enabled"));
        assertEquals(1, engine.status(OWNER, "granted").getInt("scheduledCount"));
        engine = new ViralQuizReminderEngine(context); engine.restore();
        assertTrue(engine.status(OWNER, "granted").getBoolean("enabled"));
        String today = LocalDate.now(ZoneOffset.UTC).toString();
        engine.sync(input().put("completedDate", today));
        assertTrue(preferences.getString("nextDay", "").compareTo(today) > 0);
        engine.sync(input()); // An older progress response cannot restore today.
        assertEquals(today, preferences.getString("completedDate", ""));
        engine.disable();
        assertFalse(engine.status(OWNER, "granted").getBoolean("enabled"));
        assertEquals(0, engine.status(OWNER, "granted").getInt("scheduledCount"));
    }
    @Test public void duplicateDeliveryIsCappedAndLogoutCancelsRealNotification() throws Exception {
        String generation = engine.invalidate(); engine.enable(input(), generation);
        String today = LocalDate.now(ZoneOffset.UTC).toString();
        assertTrue(preferences.edit().putLong("nextAt", System.currentTimeMillis() - 1000).putString("nextDay", today).commit());
        Intent due = new Intent(ViralQuizReminderEngine.FIRE).putExtra("generation", generation).putExtra("day", today);
        engine.receive(due);
        assertEquals(today, preferences.getString("handledDate", ""));
        awaitNotificationCount(1);
        engine.receive(due);
        awaitNotificationCount(1);
        assertTrue(preferences.getString("nextDay", "").compareTo(today) > 0);
        engine.clearAccount();
        awaitNotificationCount(0);
        assertFalse(preferences.contains("accountKey"));
        assertEquals(today, preferences.getString("handledDate", ""));
    }
    @Test public void accountChangeNeverInheritsOptInAndLatePermissionCannotResurrectLogout() throws Exception {
        String revision = engine.invalidate(); engine.clearAccount();
        try { engine.enable(input(), revision); fail("Late permission resurrected logout"); }
        catch (IllegalStateException expected) { assertEquals("reminder_cancelled", expected.getMessage()); }
        engine.enable(input(), engine.invalidate());
        engine.sync(input().put("accountKey", "b".repeat(64)));
        assertFalse(engine.status("b".repeat(64), "granted").getBoolean("enabled"));
        assertFalse(preferences.contains("accountKey"));
        engine.enable(input(), engine.invalidate());
        engine.clearIfSessionOwnerChanged("e30.eyJzdWIiOiJvdGhlci1zeW50aGV0aWMifQ.c2ln");
        assertFalse(engine.status(OWNER, "granted").getBoolean("enabled"));
    }
    @Test public void noOptInMeansBootAndClockBroadcastsCannotSchedule() throws Exception {
        for (String action : new String[] {Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED}) engine.receive(new Intent(action));
        assertEquals(0, engine.status(OWNER, "granted").getInt("scheduledCount"));
        assertFalse(engine.status(OWNER, "granted").getBoolean("enabled"));
    }
}
