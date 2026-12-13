# Daily journey local reminders

This source implements local notification bridges in the existing Capacitor 9.1.1 packaging path. It does not deploy a service, create a cloud scheduler, or grant streaks, rewards, or account access. No new npm/Gradle/Swift package is needed; the existing pinned Capacitor lockfile remains unchanged. Native OAuth remains disabled.

## Frontend contract

`native-reminders.js` is injected before account/page scripts in packaged pages, including `member-login.html` and any packaged `daily-journey.html`. The password recovery page deliberately has no session/reminder bootstrap. The website may show a short “Enable in the app” message when the module is absent. The module itself is inert in an ordinary browser.

```js
const options = {
  accountId: status.account_id,       // verified current account, never typed by player
  timeZone: status.time_zone,        // saved account IANA timezone, not device override
  serverNow: status.server_now,      // fresh UTC ISO string ending Z
  completedDate: status.completed_today
    ? status.today : status.progress.completedDate,
  time: '20:00',                     // player's selected HH:MM
  title: localizedTitle,             // generic, no identity or membership information
  body: localizedBody
};

await VQNativeReminders.status({accountId: options.accountId});
// ONLY inside the player's explicit Enable action:
await VQNativeReminders.enable(options);
// After verified daily completion and on foreground/account restoration:
await VQNativeReminders.sync(options);
await VQNativeReminders.disable();
// Before changing or clearing a session, including iOS sessionStorage logout:
await VQNativeReminders.clearAccount();
```

`sync()` can omit `time`, `title`, and `body` to reuse the same owner's saved settings. It never requests permission and never enables a new owner. Use the active account's latest server response; a stale response for another session must be discarded by the caller before calling `sync()`. The adapter fences overlapping operations, but cannot prove a caller-supplied identity is authenticated. Native dates and notification state never authorize rewards.

`status/enable/sync` return `available`, `platform`, `permission` (`prompt`, `granted`, `denied`), `enabled`, `time`, `timeZone`, `scheduledCount`, and `nextAt` (ISO or null). iOS also returns `horizonDays: 30`. `disable/clearAccount` acknowledge `{enabled:false}`. A browser returns `available:false` and `permission:'unavailable'`. Fixed errors include `reminder_invalid`, `reminder_account_required`, `reminder_cancelled`, `reminder_busy`, `reminder_clock_out_of_sync`, and `reminder_unavailable`. Keep a failed/denied enable visibly off; do not announce success before the native result.

No native code receives the raw account ID: the adapter uses SHA-256 of a fixed namespace plus the verified account ID. Preferences contain only that opaque owner key, opt-in, time/timezone, generic notification copy, completion date, and scheduling/delivery metadata. They contain no email, password, access token or refresh token. A same-owner completion date never moves backwards. A date-only delivery cap survives disable/logout to avoid a second reminder on the same saved-zone date.

## Delivery behavior and limits

- **Explicit opt-in:** only `enable` can ask for the OS notification permission. Startup, status, sync, boot and clock events cannot prompt. Denial produces an off result; the app must not repeatedly prompt. OS settings may require the player to enable permission manually after a denial.
- **Android:** exactly one future inexact `AlarmManager` alarm is retained. The receiver checks opt-in, generation, saved timezone/date, completion and prior delivery; it writes the day cap before posting. Old-date delayed alarms are discarded, not sent as catch-up reminders. It schedules the next civil date. Boot, package update and time/timezone broadcasts rebuild only an already opted-in schedule; they do not replace the saved account timezone. No exact-alarm or full-screen permission is requested.
- **iOS:** at most 30 individually dated, non-repeating `UNCalendarNotificationTrigger` requests are queued. Reconfiguration removes only this module's identifiers. Completion removes today's pending/delivered notification and retains future dates through rebuilding. Foreground authoritative sync replenishes the 30-day horizon. If the app is never reopened for that long, the queue expires; no background or cloud continuation is claimed.
- **DST:** calendar arithmetic uses the saved timezone. A missing time moves forward by the DST gap, an overlap uses the first occurrence, and no second notification is scheduled for that civil date. Neither platform adds fixed 24-hour intervals.
- **Clock:** server progress remains authoritative. Input must include a fresh server UTC time and saved IANA zone. A device/server difference above ten minutes refuses configuration (`reminder_clock_out_of_sync`); the player should correct the device clock. OS delivery and offline calendar rescheduling necessarily use the device clock. Reminders cannot change a streak or reward.
- **Account switch:** a different owner supplied to `sync` clears the previous opt-in. Android encrypted-session clear also cancels natively; a session save can only revoke a mismatched owner (JWT subject decoding is not used to authenticate or enable anything). JS clear events cancel on both platforms. The root account UI must await `clearAccount()` on iOS logout/session replacement; iOS currently has no secure native session bridge.
- **Other devices:** this local-only module cannot learn that a player completed on another device while this app is closed/offline. The next authoritative progress sync cancels the local reminder. Do not promise immediate remote cancellation.
- **Delivery timing:** Android power-saving modes, system notification settings, Focus modes and platform policies may suppress/defer notifications. This is a habit reminder, not an exact alarm. Tapping opens the app; it does not yet force navigation to the daily page.

## Verification

Run from repository root:

```sh
node --test tests/native_reminders_runtime_test.cjs
python3 -m unittest discover -s tests -p test_native_reminders.py -v
python3 -m unittest tests.test_mobile_scaffold tests.test_mobile_storekit_plugin tests.test_mobile_billing_plugin tests.test_android_release_config tests.test_ios_preview -v
```

The adapter tests cover startup without prompts, explicit enable, identity hashing/whitelisted payload, completion-only sync, invalid calendars/timezone/text, account-switch/logout races, refresh retention, and honest failures. The shipped Java calendar is actually compiled/run on JDK 21 with 31 assertions covering dates, midnight, New York gaps/overlaps, Lord Howe's half-hour transition, Samoa's skipped civil date, completion and duplicate suppression. Generated Android/iOS fixtures check registration, manifest permissions, byte-preserving installer idempotence and script placement.

`ViralQuizReminderTest` is installed into Android instrumentation and included in `run_android_smoke.sh`. It uses synthetic owners and isolated preferences with real OS alarm/notification APIs in the ephemeral emulator. It checks fresh-instance recovery, completion cancellation, one actual visible notification despite duplicate delivery, logout cleanup, late permission fencing and account-change opt-out. Its execution is a **pending native CI gate** until the integrated commit runs. Local fixture/JVM success is not a claim of Android SDK compilation, iOS compilation, permission UI acceptance or physical-device delivery. iOS simulator build and real-device notification/denial/restart QA must be recorded separately.

## Native OAuth: retained gate and next integration boundary

`social-auth.js` correctly returns no providers in native environments. Google/Facebook/Apple provider configuration is currently disabled. This change does not alter those gates or add non-working buttons.

The existing Android encrypted session store and the web PKCE verifier, transaction tombstone, UID linking checks and generation guards are reusable pieces. The existing generic Android external-navigation opener is not an OAuth callback bridge. The iOS SwiftUI `onOpenURL` forwarding is also not an OAuth transaction receiver; iOS still lacks a Keychain session/verifier bridge.

A later native OAuth implementation needs an approved callback URI in Supabase and each enabled provider, an Android intent filter and warm/cold return handler, an iOS callback scheme/associated-domain decision and `ASWebAuthenticationSession`, durable protected pending PKCE state, one-shot callback consumption, and same-UID linking/session commit into the existing native account contract. External/system authentication surfaces must be used; provider passwords must never be collected in this app's WebView. Keep all providers hidden until those pieces and real provider configuration are independently verified. No provider console, private key or external account was accessed for this implementation.

## Official platform references

- Android alarm scheduling, inexact delivery and reboot recovery: <https://developer.android.com/develop/background-work/services/alarms>
- Android notification runtime permission: <https://developer.android.com/develop/ui/views/notifications/notification-permission>
- Apple local notification scheduling and cancellation: <https://developer.apple.com/documentation/usernotifications/scheduling-a-notification-locally-from-your-app>
- Apple authorization: <https://developer.apple.com/documentation/usernotifications/unusernotificationcenter/requestauthorization(options:completionhandler:)>
- Capacitor Android plugin permission callbacks: <https://capacitorjs.com/docs/plugins/android>
- Apple system web authentication: <https://developer.apple.com/documentation/authenticationservices/aswebauthenticationsession>
