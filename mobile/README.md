# ViralQuiz AI Android release preparation

Android is the first store-launch target. The existing Google Play organization
account and ViralQuiz AI application are reused; do not create a replacement app.
The application ID is `com.playviralquiz.mobile`, version `1.0.0`, with initial
Android version code `10000`.

## Current release boundary

The project packages the reviewed seven-language quiz interface as local
Capacitor assets. Native Google Play catalog, purchase and restore code replaces
website payment navigation. Membership remains a server decision. The Java
purchase switch and server release policy stay closed until the real catalog,
receipt verification, lifecycle handling, signing and device tests are complete.

An APK build or unsigned AAB is development evidence, not a completed store
submission. The user's release requirement is to finish Premium, native
purchases and testing before uploading the application to Google Play.

## Build and test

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

## Automated evidence

- `android-debug-device-build.yml` builds the debug APK and unsigned release
  AAB, inspects the compiled manifest and records checksums.
- `android-emulator-smoke.yml` runs the packaged app in Android, checks all
  seven homepage languages, navigation and layout, and captures real emulator
  screenshots. It does not substitute for Play Billing or physical-device tests.
- `android-signed-release.yml` is manual and main-only. It uses an existing
  upload key supplied through the `android-release-signing` environment and
  never uploads to Google Play. No key is generated or stored in source.
- iOS simulator work is manual while Android is the launch priority.

Signing requires `ANDROID_UPLOAD_KEYSTORE_BASE64`,
`ANDROID_UPLOAD_STORE_PASSWORD`, `ANDROID_UPLOAD_KEY_ALIAS` and
`ANDROID_UPLOAD_KEY_PASSWORD`. Configure and verify the environment's protection
before running the signing workflow. Credentials must not be printed in logs or
placed in the web bundle.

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
