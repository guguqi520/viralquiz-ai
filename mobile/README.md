# ViralQuiz AI Android release preparation

Android is the first store-launch target. The existing Google Play organization
account and ViralQuiz AI application are reused; do not create a replacement app.
The application ID is `com.playviralquiz.mobile`, version `1.0.0`, with initial
Android version code `10000`.

## Current release boundary

The current source packages the reviewed ten-language quiz interface as local
Capacitor assets. Native Google Play catalog, purchase and restore code replaces
website payment navigation. Membership remains a server decision. The Java
purchase capabilities are default-off and independent of the server release
policy. An explicit production candidate can be tested with an approved server
test context on the same binary. Production server activation still requires
the reviewed catalog, receipt verification, lifecycle handling, signing and
device evidence. A license-test build cannot enable production checkout.

Version 10018 is published on the existing Google Play Internal testing track,
and the owner has confirmed that the update is installed and working normally.
The fixed artifact and the scope of that confirmation are recorded in
[`android-10018-owner-acceptance-20261213.md`](../docs/android-10018-owner-acceptance-20261213.md). Earlier
owner-confirmed layout, reopening and Restore observations for version 10013 are
recorded in
[`android-10013-owner-acceptance-20261212.md`](../docs/android-10013-owner-acceptance-20261212.md).
These internal releases do not establish a completed paid journey or production
approval. Premium, native purchases and their acceptance tests still need to be
completed before a production release.

The version 10018 source update includes the ten UI locales `en`, `zh-CN`,
`zh-TW`, `es`, `pt-BR`, `ja`, `de`, `fr`, `id` and `ko`, together with the
expanded public free catalog, daily journey and optional reminders. The three
new locales, Traditional Chinese, Indonesian and Korean, have reviewed public
free content; their private Premium question and course pools are not open.
Language availability continues to follow the actual reviewed content pool.

Version 10018 was built from reviewed main revision
`0ae74fff2c1e4ca1f351a927a804931f439fee52`, signed with the existing upload
identity, verified and published to that Internal testing track. Subsequent
language-preference changes are separate development and are not in this fixed
bundle. An APK build or unsigned AAB is development evidence; the existing
signing, purchase and release approval gates remain in force.

## Device language preference

New installations use **Follow system**. The shared locale core chooses the
first supported language from the native ordered snapshot, falling back to
the browser preference list when a host snapshot is unavailable, then English.
An explicit language choice persists; choosing Follow system clears that pin.
Older saved choices remain unchanged on upgrade because earlier releases did
not distinguish automatic detection from a deliberate choice.

`lang=system` keeps automatic behavior through navigation. A concrete URL
language or an unfinished session's language affects only that browsing context,
not the saved preference. A system-language change applies on the next document
or app launch without reloading an active round. Native snapshots are read-only
and are available before the shared locale script executes.

## Optional community discovery

The next reviewed Android/iOS packages include the same public community page
and optional Facebook/Instagram entry points on Home, Account and Contact, plus
a dismissible suggestion after a completed public round. The suggestion is
limited by a local seven-day visibility cooldown. These are user-initiated HTTPS
links; no follower detection, account sharing, automatic posting, tracking or
reward grant is performed. No prompt during active gameplay or member training.
The installed Play release is unchanged until the separate build and store
approval process completes. The monthly quality-feedback recognition proposal
is separate and does not require social following or a store rating.

## App update checks

Native pages check for a store update without blocking play. The local
**Automatically check for updates** preference defaults to on; the account page
also provides a manual check. Checks are throttled across page navigation, and
the same dismissed version is deferred for 24 hours. The home/account banner is
hidden during an active game. A failed or offline check is not reported as
being up to date.

Android uses Google Play's `app-update:2.1.0` flexible flow. Play determines the
version actually available to the current installation and requests consent
before downloading. A completed download only produces a notification; an
explicit **Restart and update** action and a fresh Play `DOWNLOADED` response
are required before installation. No APK URL, immediate update, remote code,
new scheduler or automatic restart is introduced.

iOS reads public Apple catalogue metadata for the actual Storefront, verifies
the bundle identity and version, and opens a verified `apps.apple.com` entry
only on request. It cannot install a native app update. No published matching
record means update availability is unknown, not that the installed build is
the newest. System automatic updates remain controlled by the player.

The first installation containing this bridge must arrive through the existing
store update path. Subsequent Play update acceptance needs two owned,
store-signed versions with increasing version codes. Offline controller and
SDK-fake tests verify logic; they do not establish a completed real store
update. Existing public question JSON refreshes remain independent of app
package updates.

## Build and test

Android platform suitability checks and their separate real-provider acceptance
boundary are documented in [AGE_SIGNALS.md](AGE_SIGNALS.md).

Requirements: Node.js 24+, Python 3.12, Java 21 and the Android SDK. Capacitor
9.1.1 is locked in `package-lock.json`; its generated Android template uses
minimum API 26 and compile/target API 37. Keep the framework and SDK pairing
together.

From the repository root:

```sh
python3 -m unittest tests.test_mobile_scaffold tests.test_mobile_billing_plugin tests.test_android_release_config tests.test_account_deletion -v
node tests/native_billing_runtime_test.cjs
node --test tests/premium_native_origin_test.mjs
```

From `mobile/` in a fresh build checkout:

```sh
npm ci --ignore-scripts --no-audit --no-fund
python3 prepare_app.py
npx --no-install cap add android
npx --no-install cap sync android
python3 install_play_billing.py
python3 install_android_release.py
```

From the generated `mobile/android/` directory:

```sh
./gradlew --no-daemon assembleDebug assembleRelease bundleRelease
```

The preparation script refuses to replace an existing output directory. Use a
fresh checkout for a reproducible build; keep generated `www/`, `android/`,
dependency directories and signing material out of Git.

## Explicit license-test build

Normal builds, including automatic push and pull-request builds, compile both
`BuildConfig.VQ_LICENSE_TEST_PURCHASES=false` and
`BuildConfig.VQ_PRODUCTION_PURCHASES=false`. Both unsigned and signed manual
workflows expose default-off `license_test_purchases` and `production_purchases`
inputs. Build choices are mutually exclusive; both `true` fails before artifact
generation. Gradle independently rejects that conflict, and the native policy
also fails closed if a malformed binary contains both flags.

| Build selection | License flag | Production flag | Native `purchaseMode` | Supported server contexts |
| --- | --- | --- | --- | --- |
| Default / automatic | false | false | disabled | None |
| License test | true | false | test | test only |
| Production candidate | false | true | production | production and explicitly approved test |

The last column is the native `supportedPurchaseModes` capability. A production
build deliberately supports both server contexts; **build selection**, not its
supported contexts, is mutually exclusive. A remote response cannot change the
compiled capability or approve an account. Missing capability metadata on an
older bridge permits only its original single mode, never the new test-context
path on a production bridge.

After the same preparation steps above, an operator can create an **unsigned
license-test AAB** from a reviewed checkout with this explicit Gradle property.
Set `VQ_LICENSE_TEST_VERSION_CODE` to an unused positive Play version code before
running the command:

```sh
./gradlew --no-daemon bundleRelease \
  -PviralquizLicenseTestPurchases=true \
  -PviralquizVersionCode="$VQ_LICENSE_TEST_VERSION_CODE"
```

The test build keeps the application ID and adds `-license-test` to the visible
version name. Only exact `true` or `false` values are accepted. Signing, if
needed, still requires the separate existing upload identity and
`-PviralquizSignRelease=true`; this command neither signs nor uploads the AAB.
Do not replace a purchase-disabled setup artifact with this build or submit it
to a production track. The user's upload approval is a separate release step.

For a license-test build, both native readiness and product response must report
`purchaseMode=test` with no production capability.
The bundled client also requires an authenticated server context with
`mode=test` and `purchasesEnabled=true`, backed by the server's current approved
test account, sealed catalog and healthy worker gates. Each click obtains a
fresh `no-store` context and checks that the login session, mode, account binding
and selected offer still match. Old load responses cannot reopen a gate after
the client reloads it. A server context in production mode is rejected by this
build even if it reports purchases enabled.

The native `billingMode` parameter selects the compiled branch; it is not
cryptographic approval or membership proof. The test capability also cannot
verify which Google account is currently paying on the device. Actual license
testing requires the intended Play license-tester account and Google's test
payment method in the purchase panel. Stop if a real payment method appears.
Native calls older than 15 seconds cannot launch a late checkout. Receipts
still go through authenticated server verification and acknowledgment; the
client never grants Premium access and cannot bypass the authoritative member
and question endpoints. An expired or closed server approval blocks another
purchase without rebuilding the app.

## Explicit production candidate and same-binary license testing

After the same preparation steps, a reviewed production candidate uses:

```sh
./gradlew --no-daemon bundleRelease \
  -PviralquizLicenseTestPurchases=false \
  -PviralquizProductionPurchases=true \
  -PviralquizVersionCode="$VQ_PRODUCTION_VERSION_CODE"
```

Use an unused version code greater than all previous Play uploads. Manual
workflow candidates remain restricted to the exact reviewed main revision.
Production artifacts use the `production-candidate` label in their artifact
and file names; the app version name has no `-license-test` suffix. Signing uses
the existing upload identity through the same separate signing controls. Neither
workflow changes a database/Edge switch, uploads to Play, or grants membership.

The production binary advertises `purchaseMode=production` and
`supportedPurchaseModes=[production,test]` in **both** native readiness and
product-query responses. The bundled client requires matching capability
reports, selects only the authenticated server context's mode, and obtains a
fresh context before each click. Its `load()` result distinguishes
`buildPurchaseMode=production` from the selected `purchaseMode=test` or
`production`. A mode, account, binding, offer or approval change during that
click rejects the attempt; there is no automatic retry in the other mode.

To test this same AAB without opening production, keep the production server
policy closed and use the existing independently approved test account and
bounded test window. That account receives `mode=test`; the compiled production
candidate can launch this explicitly supported context. Google license testing
still requires the correct Play license-tester account and Google's **test**
payment instrument. The native binary cannot attest those facts before payment.
Stop if the Google sheet shows a real payment instrument. The server validates
the actual provider receipt as `environment=test`; test receipts and test
membership remain isolated and never become production payment evidence.
Ordinary accounts remain unable to purchase while production approval is closed.

Record the exact AAB hash, build mode, both compiled flags, supported contexts,
selected server context and actual Google test result. A production candidate
is capable of real checkout once production is separately approved, so its
metadata must not claim that production capability is compiled off. Build
receipts still keep `device_payment_acceptance_complete=false` and
`store_submission_ready=false`; building or signing does not complete those
gates. Passing a test context alone also does not assert production activation.

## Automated evidence

- `android-debug-device-build.yml` builds the debug APK and unsigned release
  AAB, inspects the compiled manifest and records checksums.
- `android-emulator-smoke.yml` runs the packaged app in Android, checks the
  ten configured homepage languages, navigation and layout, and captures real
  emulator screenshots. Version 10018 passed the ten-language emulator checks,
  including Traditional Chinese, Indonesian and Korean; the completed evidence
  is recorded in the owner-acceptance document above. This does not establish
  physical notification delivery or substitute for Play Billing acceptance.
- `android-signed-release.yml` is manual and main-only. It uses an existing
  upload key supplied through the `android-release-signing` environment and
  never uploads to Google Play. It pins checkout to the triggering commit,
  accepts explicit default-off license-test or production build selection and a
  required unused version code, verifies the release manifest and both flags, and
  saves source/mode/version evidence and checksums alongside the signed AAB.
  No key is generated or stored in source.
- `ios-simulator-preview.yml` builds and launches an unsigned iPhone simulator
  preview on manual request or an iOS-specific pull request. It uses the
  existing locked Capacitor 9.1.1 dependencies and the standard `xcode-27`
  Apple silicon runner. Android remains the first store-launch target.

Signing requires `ANDROID_UPLOAD_KEYSTORE_BASE64`,
`ANDROID_UPLOAD_STORE_PASSWORD`, `ANDROID_UPLOAD_KEY_ALIAS` and
`ANDROID_UPLOAD_KEY_PASSWORD`. Configure and verify the environment's protection
before running the signing workflow. Credentials must not be printed in logs or
placed in the web bundle.

The signing workflow still requires `SIGN_REVIEWED_BUNDLE`. Select the exact
reviewed main revision and an unused Play version code greater than all previous
uploads. Version 10018 is already on the internal track; neither workflow assumes
an old default version is available. A signed license-test candidate continues to
require the server's approved test account and catalog. Signing alone does not
prove Play installation, completed billing tests, or permission to publish.

## iOS simulator foundation

Run `npm ci --ignore-scripts --no-audit --no-fund`, `python3 prepare_ios.py`,
`npx --no-install cap add ios`, `npx --no-install cap sync ios` and
`python3 install_ios_preview.py` from `mobile/` in a fresh checkout. The iOS
preparation reuses the current approved public quiz assets, applies seven-language
iOS preview copy, and replaces the Google-specific runtime only in that generated
bundle. Android sources and purchase flags are unchanged. Local navigation uses
the exact `capacitor://localhost` scheme/host and retains locale and allowed login
continuations without treating a serialized `null` origin as authorization.
The native navigation hook also enforces this boundary for programmatic loads,
blocks Stripe and remote frames, and sends allowed external links to the system.
Remote live reload and nonempty navigation allowlists are rejected before build.

The workflow requires Apple silicon, macOS 26.6+ and Xcode 27+, builds with
`CODE_SIGNING_ALLOWED=NO`, installs the app on one available iOS 27 iPhone
simulator and checks the actual homepage and native purchase-disabled bridge.
Its observer is compiled only for a debug simulator and runs only with the
explicit preview environment flag. No account credentials or session insertion
are used. The archive preserves the `.app` executable and its exact source/toolchain
receipt records whether launch passed. A failed cold start retains a clearly marked
build-only archive; the real screenshot requires successful public runtime checks.
This is a simulator archive, not an IPA for iPhones or App Store Connect.

The existing StoreKit bridge is catalogue-only; its purchase method rejects every
call. There is no Apple transaction verification, restore acceptance, registered
catalogue, signed distribution or store approval in this preview. Existing server
membership checks remain authoritative. Shared API support for the exact iOS
origin must be deployed and verified separately; a successful public launch
does not prove authenticated play. The unfinished Premium work must be integrated
and tested from a later exact source commit before a release candidate is selected.
App Store assets, app privacy declarations, a real account-deletion request path,
reviewer access, Apple Developer/App Store Connect setup and StoreKit sandbox
acceptance remain separate release work. The generated template app icon is not
a finished App Store icon.

Official references: [Capacitor 9 requirements](https://capacitorjs.com/docs/updating/9-0),
[iOS scheme configuration](https://capacitorjs.com/docs/config),
[Xcode 27 runner image](https://github.com/actions/runner-images/blob/main/images/macos/xcode-27-arm64-Readme.md),
[Apple upload SDK requirements](https://developer.apple.com/support/upcoming-requirements/).

## Store and backend completion

Follow `docs/android-play-launch.md` for the remaining Play Console tasks and
the full purchase lifecycle gate. `mobile/store-listing/` contains drafts, not
submitted declarations. Before release, verify actual store products and base
plans, configure the trusted Google API connection, complete reviewer account
access, provide final screenshots and declarations, and run license-tester and
real-device acceptance. Reusable reviewer sign-in uses normal account
authentication; no universal code or client-side membership bypass exists.

The public `account-deletion.html` page and its in-app account link let players
request deletion without reinstalling the app. The customer-service operator
must verify ownership and process the request; opening the email draft neither
sends a message nor deletes an account.
