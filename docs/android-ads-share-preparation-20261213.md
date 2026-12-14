# Android advertising and achievement-image preparation

Prepared against the 10020 source on 13 December 2026. This source change does
not change the submitted 10020 binary, create an AdMob account, publish an app,
or enable real advertising. The first new native binary must use the normal
Google Play update path.

## Build modes

`mobile/install_android_release.py` invokes `mobile/install_ads_share.py` after
the existing release preparation. Both installers are repeatable.

| Selection | Included dependencies | Ad IDs | Runtime behaviour |
| --- | --- | --- | --- |
| Default `viralquizAdsMode=disabled` | No GMA or UMP dependency; the GMA driver Java source is excluded | Empty | All advertising calls return disabled, with no advertising SDK initialization or provider |
| Explicit `viralquizAdsMode=test` | GMA Legacy 25.5.0, UMP 4.0.0 | Google's demo App ID and interstitial ID | Only test advertising; normal consent, eligibility and pacing guards still apply |
| Explicit `viralquizAdsMode=production` | The same pinned dependencies | Operator-supplied real App ID and interstitial ID | Also requires `viralquizEnableProductionAds=true`; missing, malformed, demo or mismatched-publisher IDs fail the build |

Production requires `viralquizAdMobAppId` and `viralquizAdMobInterstitialId`.
The App ID uses `~`; the ad-unit ID uses `/`. These IDs are public configuration,
not authentication credentials. No account credential belongs in the bundle.
AdMob account setup, app verification/readiness, disclosures and real-device
acceptance remain required before choosing production mode. The existing purchase
and signing flags are independent of advertising.

The disabled build path is intentional: it does not merely hide ad controls
while packaging an SDK that initializes from a content provider at startup.

## Conservative first rollout

- No app-open ad, banner, rewarded ad or automatic foreground ad is implemented.
- Interstitials require an explicit `between_rounds` call with `roundCompleted=true`.
- The entire first eligible process/session is protected. UMP is also not started
  during that first session.
- Later sessions require five minutes of use before any interstitial, a minimum
  five-minute interval, and at most three reserved presentations per device-local
  calendar day. Failed display attempts count conservatively toward these caps.
  The interval also uses the process's monotonic clock, so a forward wall-clock
  adjustment cannot cause another immediate ad. Failed pacing persistence skips
  the presentation.
- The shared controller adds the separate four-completed-round rule and protects
  trophy, share, login, purchase and restore interfaces. It also spaces a same-day
  product offer and third-party advertising.
- Every request requires a verified, fresh server entitlement response, no active
  membership, `isAdFree=false` and `reason=none`. The response can be at most two
  minutes old (up to 30 seconds of forward clock skew is tolerated). Production
  native advertising rejects a test entitlement environment.
- Unknown, stale, malformed or contradictory membership state suppresses ads.
- No-fill/loading is returned immediately. A future explicit safe break may use
  an already-loaded ad. A load callback never displays an ad.
- Moving into the background invalidates the eligibility lease and discards any
  queued ad. Returning to the foreground does not display one.
- Internal navigation suspends presentation and invalidates the eligibility
  lease. It cancels incomplete loads but can retain an already-loaded ad for up
  to 45 minutes. Only a later explicit safe break with a new entitlement can show it.

The server, not this bridge, decides the paid entitlement. The bridge's envelope
checks are an additional guard for the packaged application, not a replacement
for server purchase verification or a cryptographic receipt verifier.

### Privacy and age treatment

Enabled builds remove the merged Android `AD_ID` permission. Requests use
`npa=1`, a maximum PG content rating and `AgeRestrictedTreatment.CHILD`. UMP uses
under-age-of-consent treatment conservatively for the initial 13+ rollout; the
bridge neither collects a birthday nor assumes an unknown player is an adult.
This intentionally limits advertising choices for the initial release.
The 14 December correction follows Google's documented TFUA mapping and adds
actual stored-choice rejection beyond `canRequestAds()`. The new isolated SDK
and protected member checks are described in
[`mobile/ANDROID_AD_DEVICE_ACCEPTANCE.md`](../mobile/ANDROID_AD_DEVICE_ACCEPTANCE.md);
their runtime results remain separate from the earlier preparation checks below.

The manifest delays app measurement initialization. The GMA driver is created
only for an explicitly enabled build, a verified ad-eligible player and an
explicit safe-home consent request. It refreshes UMP information before any ad
initialization; a failed refresh does not reuse stale previous consent. Privacy
options remain available to paid and signed-out players. An explicit privacy
button can create the UMP manager and refresh unknown choices after a cold start,
without checking ad eligibility or initializing GMA. SDKs can still collect
other documented data when explicitly initialized, so removal of AD_ID is not a
claim of zero data collection.

Consent information and form loading have a ten-second timeout. Form loading
and showing use separate UMP APIs: a late form must pass fresh context, generation
and window-focus checks immediately before display. Once a form is visible, the
player's choice is not timed out. Suspending or discarding immediately settles
the old request; its callbacks cannot change a later request. A form already
visible remains under the player's control, and its completion cannot request or
display an ad after cancellation.

## JavaScript contract

Use the exact local Capacitor document (`https://localhost`, default/443 port).
Other origins cannot invoke these capabilities.

`ViralQuizAds` methods:

- `readiness()` returns `mode`, `configured`, `firstSession`, `consentReady`,
  `privacyOptionsRequired`, `interstitialReady` and `state`. It has no SDK side effect.
  `consentReady` means both fresh consent processing and SDK initialization have
  completed, so it is safe to attempt a load with a fresh entitlement.
- `requestConsent({entitlement})` refreshes privacy choices and initializes only
  after the required result. Call only on an idle home screen.
- `loadInterstitial({entitlement})` returns `loading`, `ready` or `skipped` immediately.
- `showInterstitial({entitlement, placement:'between_rounds', roundCompleted:true})`
  uses an already-loaded ad. Its promise resolves after dismissal as `shown`,
  or returns `skipped`. It never starts a load.
- `privacyOptions()` requires no entitlement or login. Keep its settings entry
  accessible whenever `configured=true`, including paid accounts and cold starts
  where `privacyOptionsRequired` is not yet known. Only this explicit user action
  may create a UMP manager and refresh unknown privacy information. It opens the
  privacy-options form when UMP requires one, and never initializes GMA or loads
  an ad. Trusted-origin, foreground and cancellation guards still apply.
- `suspendPresentation()` returns `state:'suspended'` and `interstitialReady`.
  It invalidates pending work and eligibility, while retaining only already-loaded,
  unexpired inventory. Call at game start and internal page navigation. It does
  not create, load or display an ad; old consent/load callbacks are ignored.
- `discard()` invalidates pending work, clears eligibility and removes cached ads.
  Call on membership or account changes, purchase/share protection, unknown or
  ad-free entitlements, and actual app backgrounding. Consent callbacks that
  arrive after invalidation cannot show a form.

On completed results, warm an ad only if `consentReady` is already true. The
player's explicit return to home or the free-category page provides the separate
safe presentation opportunity. An unfinished load is skipped at that opportunity;
its completion must never become a deferred automatic presentation.

The `entitlement` is the complete server response from the authenticated
`google-play-billing` action `ad_entitlement`:

```json
{
  "ok": true,
  "verified": true,
  "isAdFree": false,
  "activeMembership": false,
  "reason": "none",
  "environment": "production",
  "checkedAt": "<server ISO timestamp>",
  "expiresAt": null
}
```

No demo envelope should be supplied to a production advertising build.

## Achievement image sharing and saving

`ViralQuizShare.shareImage({pngBase64,title,text})` opens the Android Sharesheet.
The source may be raw Base64 or a PNG data URL. Bounds are checked before bitmap
decoding: at most 4 MiB, width at most 2160, height at most 3840 and at most
8,294,400 pixels. Android then validates the full PNG with its decoder.

Only the private `vq-shares/` cache subdirectory is exposed through a dedicated
non-exported FileProvider. The selected receiver receives a temporary read grant.
The result `{shared:true,method:'android_sharesheet'}` means the chooser opened;
it does not prove publication to a social account.

`ViralQuizShare.saveImage({pngBase64,title})` uses `ACTION_CREATE_DOCUMENT`.
The player chooses the location, then the app writes only the selected content
URI. It returns `{saved:true,cancelled:false}` after the stream closes successfully,
or `{saved:false,cancelled:true}` after cancellation. The Base64 payload is removed
from Capacitor's persisted call before launching the document picker, avoiding a
large Android saved-state/Binder payload. No broad storage or camera permission
is requested. Cache images are bounded in count and old entries are removed.

The iOS preview has no corresponding advertising bridge. The shared frontend
must treat its absence as unsupported and keep all advertising off; it must not
pretend a native image was saved. Browser file sharing/download fallbacks are a
separate shared-frontend responsibility.

## Permanent remove-ads product

The native billing allowlist now recognizes `general_remove_ads_google` as an
INAPP buy product with `billingPeriod:'lifetime'`. Query, purchase and restore
use Play's real product/offer data. A missing product is not fabricated. Native
code neither acknowledges nor consumes it; server verification and the sealed
catalogue decide availability and permanent entitlement. The proposed purchase
option is `remove-ads-lifetime`, pending actual Console creation and validation.

## Verification

The relevant installer, existing billing and release tests pass locally. New
JVM tests execute the actual shipped eligibility/pacing class (116 cases) and
PNG-boundary class (15 cases), including conflicting paid flags, stale/unknown
state, test/production isolation, first-session protection, all frequency
boundaries, malformed headers and oversized pixel/byte inputs.
Seventeen deterministic lifecycle scenarios execute the actual driver source with
delayed SDK callback doubles. They cover cancellation and replacement of consent
requests, late form display prevention, window focus, consent/initialization/load
timeouts, preserving only completed cache across navigation, full discard,
privacy changes, destruction, and paid-player privacy access before and after
a cold start without initializing advertising. The doubles validate our asynchronous control
flow; they do not validate the Google AARs or Android runtime.

The local environment has Java 21 but no Android SDK/Gradle toolchain. These
checks do not establish that a new APK/AAB has compiled, that Google consent or
test inventory has loaded, or that an Android chooser/document provider has
completed on a real device. An exact-source disabled build and explicit test-ad
build, then device consent/no-fill/paid-user/share/save checks, remain the next
validation step before any signed store candidate.

### Dedicated test-ad compilation gate

`.github/workflows/android-debug-device-build.yml` provisions Java 21 and Android
37 tooling, generates the Capacitor project, and already verifies an unsigned
release AAB. It has no signing credentials or store-upload step. Its existing
Gradle command does not expose an advertising input, so current runs compile
only the default disabled path. Manual candidate runs also require `main`.
The emulator workflow likewise uses the default disabled mode; the UI runtime
workflow does not compile native Android Java.

The new `.github/workflows/android-ads-compile.yml` runs for pull requests that
touch `mobile/**` or that workflow. It reuses the pinned checkout/Python/Node
actions, Java 21 and Android 37 SDK preparation from the existing build. The Java
action uses the verified official `dded0888837ed1f317902acf8a20df0ad188d165` commit;
an extra trailing character in the existing debug-build action pin was corrected
to the same commit. It runs the
locked dependency install, Capacitor add/sync and native installers, then executes:

```sh
./gradlew --no-daemon :app:compileDebugJavaWithJavac :app:compileReleaseJavaWithJavac \
  -PviralquizAdsMode=test -PviralquizEnableProductionAds=false \
  -PviralquizLicenseTestPurchases=false -PviralquizProductionPurchases=false \
  -PviralquizSignRelease=false -PviralquizVersionCode=10000
```

This selects only Google's demo IDs, exercises the Google SDK Java references
and manifest merge, and does not request packaging, signing or publication.
The job has only read access to repository contents, no secrets or signing
environment, and no artifact upload or publication step. It is prepared for the
parent pull request; it was not dispatched during local development, so no
successful Android SDK compile is claimed here. The only change to the existing
debug-build workflow is that action pin; its build modes and permissions are
unchanged. The signed-release workflow is untouched.

## Official references reviewed

- https://developers.google.com/admob/android/quick-start
- https://developers.google.com/admob/android/rel-notes
- https://developers.google.com/admob/android/interstitial
- https://developers.google.com/admob/android/privacy
- https://developers.google.com/admob/android/reference/privacy/com/google/android/ump/UserMessagingPlatform
- https://developers.google.com/admob/android/reference/privacy/com/google/android/ump/ConsentForm
- https://developers.google.com/admob/android/targeting
- https://developers.google.com/admob/android/test-ads
- https://capacitorjs.com/docs/plugins/android
- https://developer.android.com/training/secure-file-sharing/share-file
- https://developer.android.com/training/data-storage/shared/documents-files
- https://github.com/actions/setup-java/commit/dded0888837ed1f317902acf8a20df0ad188d165
- https://github.com/actions/setup-java/blob/dded0888837ed1f317902acf8a20df0ad188d165/package.json
