# Ads, permanent ad removal and result sharing — next-version preparation

Prepared on 13 December 2026 from the submitted 10020 source
`8b97523f67c44589e9fbbfc777314eb7f33340fe`. The submitted binary and its release
track remain separate from this test preparation. On 13 December the two ad
entitlement migrations and matching billing Edge v9 were deployed from
`de781f37584e457d14c335c90c49561f27dafa8b`. Existing purchase settings were
unchanged; the standalone product gates remain OFF. Real ad serving, a new store
product and advertising campaigns have not been activated. Separate PR 232
published the app-ads.txt verification record and its build hooks. After the owner accepted AdMob terms
and verified the phone, the Android app record and one protected interstitial
unit were created. See `admob-setup-20261213.md` for the observed identifiers,
provider-side frequency limits and the completed organization-payment profile.

## Backend installation verified

`docs/ads-backend-acceptance-20261213.json` records the applied migration versions,
source hashes and live checks. All twelve deployed Edge files exactly match the
reviewed source. The preserved membership dispatchers match the prior live
definitions, apart from the documented one-time-product worker extension.
All five new tables use forced RLS without direct client/service-role table
grants; the public status RPC is service-role-only. Order maintenance completed
successfully after deployment, with no overdue notification queue.

An existing originally admitted test pass was checked in the live SQL. When the
server explicitly selects test context after checkout has closed, the remaining
original 72-hour interval returns unknown, suppressing ads and offers without
granting Premium or production rights. The deployed Edge test-mode secret was
not read or changed; an explicit SQL test-context check does not verify that
configuration. Authenticated device HTTP and ad-display acceptance remain open.

## Product behaviour

| Customer state | Third-party ads | Automatic home purchase card |
| --- | --- | --- |
| Verified free player | Only the conservative breaks below | First eligible home visit per local calendar day |
| Paid three-day pass, still valid | None | None |
| Three-day pass expired, no other rights | Eligible again after a fresh server check | Eligible from the next daily home opportunity |
| Paid monthly or annual plan, active or expired | Permanently removed | None |
| Standalone permanent removal | Permanently removed | None |
| Other currently effective membership | None while effective | None while effective |
| Checking, signed out, offline or failed verification | None | None |

Premium content and permanent ad removal are independent. A standalone removal
purchase does not unlock Premium. A valid old monthly/yearly payment continues
to remove ads after subscription expiry. Refunds and chargebacks invalidate only
the matching paid source; another valid source preserves permanent removal.

A$2.99 is the existing three-day offer, with the original 72-hour interval.
The standalone US$4.99 price is a proposed store configuration, not a currently
created product. Every actual price in checkout and in the home card comes from
Google Play, including currency. The visual fixture clearly labels US$4.99 as a
sample price and cannot start payment.

## Daily home card

- Navy gradient, violet/lime brand details, a large localized price and a clear
  one-time permanent-removal action.
- All 10 supported locales have complete native copy; the three extra language
  source catalogs are synchronized with their generated runtime catalog.
- Visible close button, Continue playing free, restore purchases, Escape and
  Android Back dismissal. The close button stays outside the scrolling content.
- Daily display records are per verified account on the device and are written
  when the card is displayed. Closing it consumes that day's display.
- A fresh authoritative free state, a real store offer and the separately
  enabled remove-ads gate are all required. Existing owners cannot repurchase it.
- Account changes, gameplay, sharing and billing invalidate pending work.
  A delayed entitlement/catalog response cannot open the card over gameplay.
- Dismissal cancels pending entitlement, age and billing-context checks before
  checkout reaches Google Play. A purchase already handed to Play continues to
  use the normal receipt flow.
- Broken storage suppresses the card. No fake discount, countdown, auto-charge,
  forced waiting or automatic subscription is introduced.

The fixture is `docs/previews/ad-offer-preview.html?lang=zh-CN` (or `en`). It is
not included in the public site or the native package. Standalone preview exports
are review deliverables only and contain the same UI/CSS/copy with an embedded
brand asset and simulated, non-paying callbacks.

## Third-party advertising

The first entire app process session is ad-free. Later sessions must meet all of
these conditions: at least four completed free rounds, at least five minutes of
session time, at least five minutes since an ad or purchase card, fewer than
three ads on the local day, a verified fresh free state, foreground visibility,
and an explicit return from a finished round to the home page or free categories.

Only a ready, cached interstitial can show. A miss, load failure or late callback
is skipped. Ads do not wait for the network, show from a load callback, or appear
inside questions, timed play, login, purchase, restore, sharing or achievements.
A perfect result is protected. No banner, app-open or rewarded format is enabled.

Native policy also enforces the whole first process, monotonic five-minute
limits, durable daily reservation, fresh entitlement and production/test
separation. Internal page/game transitions suspend pending presentation while
retaining a usable cache; background, purchase, unknown rights and logout discard
it. Explicit privacy management is available to paid and signed-out players and
never initializes or requests ads by itself.

Production ad IDs are recorded in a preparation-only manifest and are not loaded
by any build or runtime. Default builds exclude Google Ads and UMP.
The separate test APK workflow uses Google's published demo IDs only. Production
requires reviewed real IDs, an explicit production build flag, provider readiness
and the remaining release work below. The first implementation uses contextual
requests, no Android AD_ID permission, PG content limits and conservative teen
handling; it does not treat non-personalized advertising as zero data processing.

## Sharing

The home score result, free-library result and actually earned daily milestones
can render a 1080 × 1350 branded image. The image contains the actual result and
public game domain, without account/email/location data or invented rankings.
Android opens the system image chooser or a system save-file picker. Opening a
chooser is not recorded as a social post; Saved is shown only after a successful
file write. Web Share and browser file/download fallbacks remain available.

## Local verification

- 18 executable ad-orchestration VM scenarios (real delivered runtime/policy).
- 10 standalone product tests, plus 77 existing native billing scenarios.
- 16 sharing runtime cases across 10 locales, including late render cancellation,
  native Back handling, privacy-safe links and truthful save status.
- 31 backend cases: 12 Edge, 16 PostgreSQL lifecycle and 3 SQL-runner checks.
  The same 16 SQL cases also passed against exported live v8 dispatcher bodies;
  this is a second baseline, not 16 additional unique cases. The new backend CI
  run 49115555165 passed against the committed source. Coverage includes exact
  paid/refunded sources, 72-hour expiry, closed test checkout, ACL/RLS and gates.
- Native JVM coverage includes 116 entitlement/pacing cases, 15 PNG boundary cases
  and 17 actual driver async scenarios with controlled SDK callbacks.
- Native packaging, release-boundary and workflow tests passed locally.

The local host has no Android SDK/Gradle. The `android-ads-compile.yml` PR check
packages the actual Google AARs into a development-signed test APK, with every
purchase, production-ad and release-signing flag disabled. Manifest, packaged
DEX constants, cryptographic APK signature and the actual Gradle debug signing
configuration are verified before collection. Its actual result must be recorded
in release evidence. No local simulation substitutes for device acceptance.
The cloud browser could not connect to the local preview host, so real small-
screen visual/interaction acceptance remains a device gate; source/CSS and
runtime checks and standalone visual review files are available.

## Remaining activation sequence

1. Wait for publisher account review. The owner accepted terms, verified the
   phone and associated the existing `ROLY-POLIES PTY LTD` Organization profile
   used for Play and Cloud. After a fresh page reload, AdMob confirms the payment
   profile is complete and the account is being verified. The separate bank test
   deposit is still pending; do not guess its amount or recreate the profile.
2. The Android app and interstitial unit now exist with actual provider IDs.
   Link `com.playviralquiz.mobile` after the supported store listing is publicly
   available. The exact AdMob-supplied line is now live at
   `https://playviralquiz.com/app-ads.txt` through isolated PR 232, with HTTPS 200
   and exact bytes verified. Wait for Google's crawler, verify the association
   and complete app readiness. Existing web `ads.txt` is unchanged and is not a
   substitute; no publisher ID has been guessed.
3. Create a non-consumable one-time product `general_remove_ads_google`, proposed
   buy option `remove-ads-lifetime`, and base USD 4.99/local store prices. Review
   the live product response before sealing the independent backend catalog.
4. Complete the demo-ad APK device acceptance. After the standalone store
   catalog is reviewed, prepare a separately approved license-test build and
   test purchase, restore,
   refund, all expiry cases, first-session/no-fill behaviour, privacy controls,
   sharing/saving and phone-size layout on a real/emulated device.
5. Update the store Contains ads declaration, SDK/data-safety answers and privacy
   policy with actual enabled behaviour. Use test ads only for acceptance.
6. After these checks, prepare the next unused Play version code and production
   activation for review. Keep the submitted 10020 review separate. No campaign
   budget or public social post is included in this preparation.

## Official references checked

- https://support.google.com/admob/answer/7356219?hl=en — account setup and payee
- https://support.google.com/adsense/answer/9729?hl=en — individual/organization publishers
- https://support.google.com/admob/answer/14538460?hl=en — app-ads.txt and readiness
- https://developers.google.com/admob/android/interstitial — natural breaks and cached ads
- https://developers.google.com/admob/android/privacy/play-data-disclosure — SDK data
- https://support.google.com/admob/answer/7676680?hl=en — non-personalized data processing
- https://developer.android.com/google/play/billing/one-time-products — one-time products

See also `supabase/functions/google-play-billing/AD_ENTITLEMENTS.md` and
`docs/android-ads-share-preparation-20261213.md` for the exact server/native contracts.
