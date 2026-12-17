package com.playviralquiz.mobile;

import java.time.Instant;

/** Pure Java guards shared by the native bridge and executable lifecycle tests. */
final class ViralQuizAdsPolicy {
    static final long LEASE_MS = 120_000L;
    static final long INTERVAL_MS = 300_000L;
    static final int DAILY_CAP = 3;

    private ViralQuizAdsPolicy() {}

    static int reservationsToday(String today, String recordedDay, int count) {
        if (recordedDay == null) return count == 0 ? 0 : DAILY_CAP;
        if (count < 0) return DAILY_CAP;
        try {
            int order = java.time.LocalDate.parse(recordedDay).compareTo(java.time.LocalDate.parse(today));
            return order < 0 ? 0 : order == 0 ? count : DAILY_CAP;
        } catch (RuntimeException invalidDate) { return DAILY_CAP; }
    }

    static boolean fresh(String checkedAt, long now) {
        try {
            long age = now - Instant.parse(checkedAt).toEpochMilli();
            return age >= -30_000L && age <= LEASE_MS;
        } catch (Exception ignored) { return false; }
    }

    static boolean eligible(String mode, boolean verified, boolean adFree,
            boolean activeMembership, String reason, String environment, String checkedAt, long now) {
        if (!"test".equals(mode) && !"production".equals(mode)) return false;
        if (!verified || adFree || activeMembership || !"none".equals(reason)) return false;
        if (!"production".equals(environment) && !"test".equals(environment)) return false;
        if ("production".equals(mode) && !"production".equals(environment)) return false;
        return fresh(checkedAt, now);
    }

    static String pacingReason(boolean firstSession, long sessionElapsed,
            long wallSinceLast, long elapsedSinceLast, int dailyCount) {
        if (firstSession) return "first_session";
        if (sessionElapsed < INTERVAL_MS) return "session_warmup";
        if (dailyCount >= DAILY_CAP) return "daily_cap";
        // Wall time persists across restarts; elapsed time prevents a forward
        // clock adjustment from shortening the interval in this process.
        if (Math.min(wallSinceLast, elapsedSinceLast) < INTERVAL_MS) return "frequency_cap";
        return null;
    }
}
