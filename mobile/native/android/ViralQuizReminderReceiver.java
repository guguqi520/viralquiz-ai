package com.playviralquiz.mobile;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Non-exported; receives explicit own alarms and protected system broadcasts. */
public final class ViralQuizReminderReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (!ViralQuizReminderEngine.FIRE.equals(action) && !Intent.ACTION_BOOT_COMPLETED.equals(action)
                && !Intent.ACTION_TIME_CHANGED.equals(action) && !Intent.ACTION_TIMEZONE_CHANGED.equals(action)
                && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) return;
        try { new ViralQuizReminderEngine(context).receive(intent); }
        catch (Exception ignored) { new ViralQuizReminderEngine(context).disable(); }
    }
}
