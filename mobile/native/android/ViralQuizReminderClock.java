package com.playviralquiz.mobile;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;

/** Calendar policy, independent of Android, with a real JVM test harness. */
final class ViralQuizReminderClock {
    static final class Plan {
        final String day;
        final long at;
        Plan(String day, long at) { this.day = day; this.at = at; }
    }
    static ZoneId zone(String value) {
        if (value == null || !ZoneId.getAvailableZoneIds().contains(value))
            throw new IllegalArgumentException("reminder_invalid");
        return ZoneId.of(value);
    }
    static LocalTime time(String value) {
        if (value == null || !value.matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]"))
            throw new IllegalArgumentException("reminder_invalid");
        return LocalTime.parse(value);
    }
    static String day(String value) {
        if (value == null || value.isEmpty()) return "";
        if (!value.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}") || !LocalDate.parse(value).toString().equals(value))
            throw new IllegalArgumentException("reminder_invalid");
        return value;
    }
    static String later(String a, String b) { return a.compareTo(b) >= 0 ? a : b; }
    static Plan next(long now, String zone, String time, String completed, String handled) {
        ZoneId tz = zone(zone);
        LocalTime at = time(time);
        String skip = later(day(completed), day(handled));
        LocalDate current = Instant.ofEpochMilli(now).atZone(tz).toLocalDate();
        for (int i = 0; i < 370; i++) {
            LocalDate date = current.plusDays(i);
            // Java resolves gaps forward and overlaps to the first occurrence.
            ZonedDateTime candidate = date.atTime(at).atZone(tz);
            if (!candidate.toLocalDate().equals(date)) continue; // skipped civil day
            long epoch = candidate.toInstant().toEpochMilli();
            if (date.toString().compareTo(skip) > 0 && epoch > now)
                return new Plan(date.toString(), epoch);
        }
        throw new IllegalArgumentException("reminder_invalid");
    }
    static boolean mayDeliver(long now, String zone, String planned, String completed, String handled) {
        String today = Instant.ofEpochMilli(now).atZone(zone(zone)).toLocalDate().toString();
        return today.equals(day(planned)) && planned.compareTo(later(day(completed), day(handled))) > 0;
    }
}
