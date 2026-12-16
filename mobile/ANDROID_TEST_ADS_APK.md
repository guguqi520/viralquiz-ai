# Android demo-ad APK — dedicated emulator only

This artifact is a development APK for a new, disposable Android emulator. It
is not the submitted 10020 app, a Play update, a production-ad build, or proof
that advertising or membership acceptance has passed. Keep the installed
10020 app. **Do not uninstall it or try to replace it with this APK.**

The package remains `com.playviralquiz.mobile` so the application identity and
native guards are unchanged. A fresh runner's default Android debug key signs
the APK; it cannot replace the Play-signed app. Different CI runs can also use
different debug keys. Use a clean, dedicated emulator for each artifact.

## What the artifact contains

- `viralquiz-test-ads-10000-debug.apk`, installable with development signing.
- The actual decoded APK manifest and compiled DEX BuildConfig constants.
- Generated debug/release BuildConfig source, the APK signature report and the
  public certificate fingerprint from Gradle's actual app debug configuration.
- `test-ads-build-receipt.json`, with exact source/PR SHA, run/attempt, APK hash,
  test modes, permissions, signer fingerprint, and separate acceptance gates.
- `test-ads-startup-receipt.json`, with the installed APK hash, two different
  process IDs, their foreground MainActivity observations and measured
  `ready_seconds` after each `am start` returns; two emulator PNGs, actual UI
  hierarchy XML files and bounded start/crash/event/main/system logs accompany
  this receipt.
- `SHA256SUMS.txt`, covering the APK and every evidence file.

The workflow verifies both Google demo IDs inside the package. It rejects
production advertising mode, either enabled purchase capability, an unexpected
package/version, advertising-ID or broad storage permissions, and a signature
that differs from Gradle's actual app debug certificate. The public certificate
subject is recorded; its display name is not used as a trust anchor. It produces no
release APK or AAB, uses no release signing credentials, and uploads nothing
to Google Play. The separate Release Java task checks SDK API compilation only.
DEX may omit a trailing `false` initializer; the verifier accepts that only for
an existing public static final boolean with no executable write. Missing
fields or dynamically assigned flags still fail. The verifier reads
`:app:signingReport` with the same disabled production/purchase flags; it does
not guess a runner keystore path or export key material. Bounded public manifest
and signing diagnostics remain in the CI log if validation fails.

## Build selection

The pull-request workflow `android-ads-compile.yml` automatically runs when its
file, `mobile/**`, or its artifact/startup-verifier tests change. It uses the PR merge
commit recorded by GitHub; both that SHA and the PR head SHA are in the receipt.
Artifact names include source SHA, workflow run ID and attempt so retries do
not reuse an old artifact name. Retention is seven days.

```sh
./gradlew --no-daemon :app:assembleDebug :app:assembleDebugAndroidTest :app:compileReleaseJavaWithJavac \
  -PviralquizAdsMode=test -PviralquizEnableProductionAds=false \
  -PviralquizLicenseTestPurchases=false -PviralquizProductionPurchases=false \
  -PviralquizSignRelease=false -PviralquizVersionCode=10000
```

All advertising uses Google's documented demo App ID and interstitial ID. A
bank deposit or publisher-account approval is not needed to build this package.
The startup check does not log in, request advertising or exercise purchases.
A separate instrumentation phase now probes the real Google SDK using only
Google's demo IDs, with no account or purchase. Its own receipt must prove an
actual demo label, show/impression callbacks and dismissal; compilation or
startup alone never establishes those observations. That phase is outside the
product entitlement controller and cannot certify the free-player journey or
ViralQuiz's published privacy message. See
[Android advertising device acceptance](ANDROID_AD_DEVICE_ACCEPTANCE.md) for
the exact scope and the separate protected existing-member lane.

## Same-APK installation and cold-start gate

After package verification, the workflow starts a disposable API 37 Google
APIs x86_64 emulator. `check_test_ads_launch.py` rejects an existing ViralQuiz
installation, installs the already verified APK without replacement options,
pulls the installed `base.apk`, and requires its SHA-256 to match the artifact.
It never runs Gradle or rebuilds/replaces the app for the startup check.

The script force-stops and normally launches MainActivity twice. Each launch
must use a different process, remain in the foreground for at least ten seconds,
and show no app crash or ANR in the cleared crash/event buffers. It then requires
the actual public English homepage to be visible in the same process. It polls
for readiness within sixty seconds of `am start` returning; there is no touch,
reload, locale override, JavaScript injection or forced visibility change.

Every accessibility observation uses a new UIAutomator dump path, so a failed
dump cannot reuse an old tree. The tree must contain this app's WebView, the
visible home title, the enabled clickable **Take the challenge** control and
distinct **Home / Premium / Account** navigation, with positive visible bounds.
The screenshot must independently show varied content in its middle body area;
Pillow checks exclude the system status/navigation bars. A flat background with
system icons fails. These checks catch the previously observed blank second
launch without assuming why that frame was blank. The recorded `ready_seconds`
reports actual waiting time, not an asserted diagnosis.

Only after both launches pass does the build receipt change
`device_install_verified`, `cold_start_verified` and `home_visible_verified` to
`true`; all evidence files and the updated receipt are then covered by a new
checksum list. The last field means the public homepage was visible in this
emulator. Advertising, membership and store-submission acceptance fields remain
`false`. These checks do not inspect the quiz DOM or establish that a logged-in
game works. Main/system logs retain bounded Chromium and WebView diagnostics
from the fresh device; neither phase logs into an account or uses credentials.

The normal APK artifact upload runs only after this gate succeeds. On failure,
bounded emulator diagnostics may be saved separately; that failure artifact
contains no APK and is not a successful delivery. Package/signature failures
also retain public manifest and certificate details in the CI log.

## Install on a clean emulator

Choose a new, disposable Android emulator with Google APIs; the existing
project emulator tooling uses API 37. Keep it separate from the owner's phone
and from the installed Play test app. With only that emulator connected:

```sh
sha256sum -c SHA256SUMS.txt
adb -e shell getprop ro.kernel.qemu
adb -e shell pm list packages com.playviralquiz.mobile
```

The first device command must return `1`. The package command must return no
installed app; if it returns an existing package, use a new disposable emulator.
Then install without an update, downgrade or uninstall option:

```sh
adb -e install viralquiz-test-ads-10000-debug.apk
```

Open ViralQuiz normally. No credentials are included in the APK or artifact.
Do not turn on developer shortcuts that fake an age decision or paid rights.
An SDK/provider or authentication failure remains a failed/blocked acceptance
step and must not be reported as a successful advertising test.

## What can be checked now

Installation, normal free-game navigation and the first complete process
session can be checked without making a purchase. Signed-out, offline,
unverified, stale or unavailable rights must suppress ads and the sales card.
On an eligible later session, the five-minute warmup, four completed free
rounds, five-minute spacing, and daily cap remain in force. There is no forced
show button or shortened test timing. Ads never show from a load callback.

The app still asks its authenticated backend for `ad_entitlement`; this test
build does not invent a response or grant Premium. Until the matching backend
is deployed and returns a fresh verified state for a normal test account, no
ad should appear. This is safe suppression, not successful display acceptance.
An isolated backend may be used only through a separately reviewed build
configuration and real authenticated verification; none is substituted here.

An existing server-verified free test account can exercise demo-ad eligibility.
Existing valid three-day, monthly/yearly or complimentary test entitlements can
exercise suppression when the backend supports them. A monthly/yearly expiry
test needs the server's actual retained paid source. Do not fabricate or age
production receipts to create those states. Both purchase capabilities are
compiled off, so this artifact cannot validate new purchases or their refunds.

Record the receipt SHA and actual device results for first session, background
and return, no-fill/offline, safe between-rounds placement, membership changes,
privacy choices and image sharing/saving. A successful build does not set those
acceptance fields to true or authorize a production release.

## Tool references

- https://developer.android.com/tools/apkanalyzer — inspect packaged manifest and DEX.
- https://developer.android.com/tools/apksigner — verify APK signatures.
- https://developers.google.com/admob/android/test-ads — Google demo advertising IDs.

## Post-launch Android advertising recheck — 2026-12-16

The public Google Play listing for package `com.playviralquiz.mobile` is available and has been associated with the existing official AdMob app in the console. The existing interstitial ad unit and caps were retained. Account verification and app review/limited serving remain pending. The developer website serves the exact expected app-ads.txt seller record, but the AdMob console had not verified it when checked. Do not modify a matching seller record merely to evade crawler delay.

The current signed production release is not an ads-enabled acceptance build. The last real demo probe in PR #246 / run 49463739817 failed at SDK load (`NO_FILL`, adapter internal error); the previous member privacy QA passed on its specifically recorded source only. Rerun this document's existing isolated demo-ID compile and emulator workflow, preserving zero real ads, disabled purchase capabilities, test-only verification and all SDK display/impression/label/dismissal assertions. A new failure is a blocker, not a reason to weaken the acceptance gate. Console association itself does not resolve demo inventory or establish review approval.

Before using live IDs: establish account/app readiness and app-ads.txt verification; obtain successful actual demo SDK evidence and current authentic free/ad-free privacy journey evidence; confirm Play Data safety, advertising declaration and all applicable consent/age safeguards; independently approve a signed ads-enabled release and upload. No production ads, paid Google Ads campaign, store update, or billing/entitlement change is authorized by this document.
