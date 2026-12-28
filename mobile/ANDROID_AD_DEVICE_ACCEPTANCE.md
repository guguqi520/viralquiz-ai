# Android advertising acceptance lanes — 14 December 2026

These changes prepare executable device checks. Local Python/JVM tests are not
Google SDK, real-ad, privacy-message or store acceptance. Root triggers the
exact-source CI runs after review. Nothing here changes submitted version 10020,
enables production ads/purchases, signs a release or uploads to Play.

## 1. Isolated real Google demo SDK probe

The existing `android-ads-compile.yml` PR lane still compiles only Google demo
IDs, version 10000, no purchase capabilities and no release signing. It also
builds the separate Android instrumentation APK. That test code is copied to
`src/androidTest`, excluded from non-test advertising builds, and never bundled
as application code or exposed as a JavaScript bridge.

After the existing signature/manifest/DEX checks and two visible-home cold starts,
the PR check on API 35 ends. The ten-language smoke suite runs on API 37.
Manual startup checks default to API 37. Selecting `compare_api35=true`
chooses API 35 independently of the ad request setting. Only an explicit
`sdk_display=true` dispatch on reviewed `main` also runs `ViralQuizAdsSdkTest`
on that run's verified emulator. The runner compares
the installed base APK hash with the verified artifact, checks the instrumentation
target and matching debug signing certificate, and refuses a different package.
No Gradle rebuild occurs between installation and these checks.

This explicit SDK probe calls the actual Google AARs directly, outside the product
advertising controller. It does not pass a fabricated entitlement, change a
membership, shorten the five-minute interval or edit the four-round counter.
There is no account or credential. The test verifies Google's real load callback,
show callback, impression callback, visible **Test Ad** accessibility label,
screenshot and dismissal callback. It only uses Android Back to close the demo;
it never clicks an ad destination. The configuration uses `npa=1`, PG rating,
under-consent protection and no AD_ID permission.

The separate `viralquiz-real-demo-sdk-<source>-<run>-<attempt>` artifact contains
curated `acceptance.json`, a passing demo screenshot and checksums. It always
keeps `product_ad_display_verified`, `publisher_cmp_message_verified`,
`second_account_switch_verified` and `purchase_lifecycle_verified` false.
The installable APK's existing advertising/membership acceptance fields likewise
remain false. An SDK probe does not complete the authenticated product journey.

The probe also makes an actual under-age UMP update against Google's sample App
ID. Its real success/error/timeout is recorded separately. A sample App ID cannot
verify ViralQuiz's published message. Failure of that probe is never relabeled
as consent or publisher acceptance merely because a demo creative displays.

The run fails if actual inventory, label, callbacks or dismissal are missing.
Only fixed error tags and bounded numeric SDK error codes are exported on failure;
no raw instrumentation, provider response, WebView data or logcat is uploaded.
SDK/Maven/network failures (including HTTP 429) remain visible failures. No
unreviewed dependency mirror, replacement AAR or retry loop is introduced.

## 2. Existing member: real rights and privacy entry

Use the existing manual `android-authenticated-acceptance.yml` workflow after
reviewed integration to main, with `ad_privacy=true`. Its `android-qa` environment
and exact `main` branch restriction are unchanged. `VQ_QA_EMAIL` and
`VQ_QA_PASSWORD` are the existing ordinary app account credentials. This mode is
separate from the original content/training acceptance (`ad_privacy=false`).

The new lane creates the same demo-only, purchase-disabled debug build and checks
its compiled artifact before installation on a fresh emulator. Credentials enter
the app's private input file through stdin, never command arguments, artifacts or
logs. The ordinary password form obtains the real session; no token, age, paid
record or backend response is replaced. Private input is consumed and removed.

`ViralQuizAdPrivacyTest` requires a fresh production `ad_entitlement` response
with real `isAdFree=true`. It records the actual reason. A free, failed or unknown
response fails this member test instead of being promoted to a successful paid
test. The native consent/load/show entry points must reject that real envelope,
the daily sales offer must be absent, and GMA must remain uninitialized.

The account privacy control remains present for the member. The test invokes
the same public handler as the control, waits for the real UMP result, then
checks that privacy management did not initialize ads. It force-stops the app,
requires another process with the same normally restored account, repeats the
authoritative rights/privacy checks, signs out through the account UI, and
verifies that signed-out/unknown state suppresses ads.

Only both completed, exact instrumentation phases plus strictly validated
receipts can set `existing_member_no_ad_privacy_verified=true`. There are no
account screenshots. The runner clears the disposable installation's data on
completion/failure and deletes private diagnostics. The result does not certify
an account switch, permanent paid-source expiry, refund, purchase or restore.

## Consent correction and limits

`canRequestAds()` alone is insufficient for ViralQuiz's promise to show no ad
after refusal: Google can allow limited ads. The shipped driver now also reads
UMP's real default shared-preference TCF signals before initialize, load and
show. Unknown GDPR applicability, rejected purpose/vendor consent, missing or
malformed data and unhandled applicable GPP/US signals fail closed. The first
rollout conservatively requires all listed purpose consents plus Google's vendor
consent and relevant legitimate-interest/publisher restrictions. A retained
refusal is not ignored just because a later region signal is different. This
policy is intentionally stricter than Google's minimum NPA eligibility.

UMP remains `setTagForUnderAgeOfConsent(true)` for the initial conservative
audience treatment; this does not collect or assume the player's birthday.
Google documents that this flag suppresses consent collection and is not passed
to GMA automatically. Its documented ad-treatment counterpart is `CHILD`, so
the driver's previous weaker `TEEN` treatment is corrected. This is a data-
processing restriction, not a change to the app's declared 13+ audience.

Consequently, a real UMP `NOT_REQUIRED` privacy result is expected for this lane;
an `UNKNOWN` result is now an error, not a claimed not-required success. No test
forces an adult state or fabricates IAB preferences to display a consent form.
Where UMP does not supply sufficient current signals, product advertising stays
off. Actual accepted/refused publisher-message UI and eligible free-player
rendering remain separate acceptance, not implied by the SDK probe.

## Remaining real-device prerequisites

Root verified that the existing protected QA account previously passed Premium
content acceptance. Its current ad-free state must still pass the new live read.
There is no second free QA credential configured. For a future full product run:

1. Sign into a separately approved, server-verified free ordinary account in a
   fresh demo installation. Confirm the entire first process session has no ad.
2. Restart normally. Preserve the actual five-minute warmup and four completed
   non-perfect free rounds. Only an explicit safe return from the result may
   present already loaded demo inventory; a load callback must never show it.
3. Sign out while inventory is loading/cached, then normally sign into the
   approved ad-free account. Confirm a fresh protected response and no inherited
   cached presentation or sales card. Switch back using normal login and repeat
   the authoritative read. Do not edit clocks, counters, session tokens or rights.
4. Exercise actual consent refusal/revocation, offline/no-fill and background
   transitions when the corresponding real publisher/privacy configuration is
   available. Continue to record unresolved cases as blocked, not passed.

The current account can establish active complimentary-membership suppression;
it cannot prove permanent paid-source behavior. No paid source or second account
is manufactured to obtain a green device test. Production activation, the next
unused signed AAB version and Play upload remain separate work.

## Primary references checked

- https://developers.google.com/admob/android/rel-notes — 25.5.0, minimum API 24;
  the app's API 26 minimum remains compatible, with UMP 4.0.0.
- https://developers.google.com/admob/android/test-ads — demo unit ID and emulator testing.
- https://developers.google.com/admob/android/interstitial — main-thread calls and real full-screen callbacks.
- https://developers.google.com/admob/android/privacy — actual UMP refresh and test-only reset.
- https://developers.google.com/admob/android/privacy/gdpr — read actual TCF choices; TFUA is not forwarded.
- https://developers.google.com/admob/android/targeting — TFUA-to-age-treatment mapping.
- https://github.com/InteractiveAdvertisingBureau/GDPR-Transparency-and-Consent-Framework/blob/master/TCFv2/IAB%20Tech%20Lab%20-%20CMP%20API%20v2.md — Android preference types and publisher restrictions.
- https://developer.android.com/reference/android/app/UiAutomation — real accessibility/screenshot/Back observation.
