# Android Play installation diagnostic — 12 December 2026

Status: internal release **10004 was successfully installed from Google Play**
on a new **API 37.2 Google Play ARM64 AVD**, running on the owner's Apple M4 /
16 GB computer. The app opened its home page and the existing ordinary app QA
account signed in. Membership prices are displayed, but the license-test window
remains closed and no purchase has been made. The new AVD's Play Protect
certification status has not been separately observed.

## Current acceptance checkpoint

The owner's installation and app screenshots establish the following results.

| Check | Observed result |
| --- | --- |
| Installed version | `versionCode=10004`; `versionName=1.0.0-license-test` |
| Installer | `installerPackageName=com.android.vending` |
| Installed SDK values | `minSdk=32`; `targetSdk=37`. The difference from the uploaded AAB's minimum API 26 is recorded below. |
| App startup | ViralQuiz opened its home page in the new API 37.2 AVD. |
| App authentication | Normal sign-in with the existing ordinary QA app account completed. This is separate from the Google account used for Play tester enrollment. |
| Membership catalog | The page displays monthly **$9.99** and annual **$79.99**, supplied by Google Play `ProductDetails`; no native membership price fallback is used. The screenshot alone does not identify the currency code or a test payment instrument. |
| Purchase availability | **Continue with Google Play** is disabled. The test window and backend purchase gates remain closed; no real license-test transaction has occurred. |
| New AVD certification | Not separately checked or evidenced. Successful installation is not recorded as a certification check. |

Build 10004 displays: **Purchases are not available in this build. You can still
sign in and check any existing membership.** This is a generic unavailable
message, not proof that the compiled license-test flag is off. The native
[product query](../mobile/native/android/ViralQuizBillingPlugin.java) supplies
the formatted prices; the [membership page](../mobile/native/web/native-plans.js)
uses the combined native and backend availability result to disable purchasing.
Catalog display is not evidence of an enabled test window or a completed payment.

## Earlier failed environment: retained evidence

These observations come from live Play Console and Play website checks, the
owner's earlier API 37.0 AVD screenshots, and the retained final signed bundle.
They describe the earlier installation failure, which is no longer the current
blocker after installation on the new AVD.

| Check | Observed result |
| --- | --- |
| Internal release | Version 10004 is **Active** and **Available to internal testers**. See the [release record](android-internal-10004-20261211.md). |
| Tester eligibility | The existing selected list has one member, the existing owner license-test account. Under that account, the invitation page explicitly showed **You're a tester**. |
| Installation page | The invitation's **Download test app** link opened `com.playviralquiz.mobile (unreviewed)` with an **Install** button, alongside **This app is not available for your device**. The install dialog showed **No eligible devices for app install**. |
| Registered device | At that checkpoint, Play Library & devices listed one **Google sdk_gphone64_arm64**, with **Show in menus** enabled. Registration alone did not establish app-install eligibility. |
| Earlier AVD certification | The owner explicitly observed **Device is not certified** in Play Store. |
| Installed system image | The owner's SDK Manager screenshot on 12 December shows **Google Play ARM 64 v8a System Image**, API **37.0**, Revision **8**, Status **Installed**. The separate 16 KB variant is **Not installed**. |
| Certification follow-up | Following the cold-boot instructions, the 02:12 screenshot still shows **Device is not certified**. The 02:13 **Fix device issue** result says **Couldn't fix device certification issue** and recommends checking for and installing the latest system updates. It does not identify an outdated Emulator binary or Play services version. |
| App distribution setting | Play Console **Store listing device checks** is **off**. |
| Native Play Store symptom | The owner encountered **Item not found** in the earlier environment. Installation subsequently succeeded on the new API 37.2 AVD; a license-test transaction remains pending. |

## Exact 10004 bundle inspection

The retained `viralquiz-1.0.0-license-test-10004-signed.aab` has SHA-256
`ed8895c014f77fcb7cbab1d6784a178efca570dc9ce932e8c00ad72e9d953a09`.
Its 469 original payload entries are byte-identical to the retained CI unsigned
AAB; signing added only three `META-INF` entries.

The protobuf manifest was read directly from the signed AAB using the field
definitions in AOSP's
[Resources.proto](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/tools/aapt2/Resources.proto).
All 41 elements and their attributes matched the CI manifest exported from the
actual release APK by `apkanalyzer`.

| Potential filter | Actual bundle result |
| --- | --- |
| Identity | `com.playviralquiz.mobile`, versionCode `10004`, versionName `1.0.0-license-test` |
| SDK range | Minimum API 26, target API 37; no `maxSdkVersion` |
| Required hardware | No `uses-feature` declarations |
| Screen / graphics | No `supports-screens`, `compatible-screens`, `supports-gl-texture`, or OpenGL ES requirement |
| Native ABI | No `.so` files, ABI library directories, or `base/native.pb` |
| Shared libraries | No `uses-library` or `uses-native-library` requirement |
| Delivery | Only the base module; all three asset-directory targeting messages are empty |
| Permissions | Internet, network state, Play Billing, and the app's own receiver permission; no camera, location, or telephony permissions |

No explicit bundle hardware or SDK restriction was found that explains exclusion
of this ARM64 phone AVD. This result does not certify the device or prove that
Play must offer installation. The same published release subsequently installed
on the new AVD; this investigation provides no basis for replacing the build to
resolve the earlier installation failure.

## Installed minimum SDK: non-blocking distribution difference

The uploaded AAB and retained CI release manifest declare minimum API **26**,
while the owner's report for the Play-installed app shows minimum API **32**
and target API **37**. Both observations are retained; the exact distribution
transformation has not been attributed conclusively.

The AAB records bundletool **1.18.3**. Google's
[release notes for that version](https://github.com/google/bundletool/releases/tag/1.18.3)
describe default sparse-resource encoding for SDK 32 and above, providing a
possible APK-variant explanation. This is a diagnostic lead, not proof of the
installed APK's transformation or an attribution to automatic protection.
Installation, startup and normal QA sign-in have succeeded, so this difference
does not reopen the installation blocker.

## Older-image hypothesis checked; cause remains open

Google's official
[Android Emulator troubleshooting guide](https://developer.android.com/studio/run/emulator-troubleshooting?hl=en)
documents Play Protect certification failures on unpatched API 37 / Android 17
virtual devices and recommends updating the system image to **API 37 revision 5
or higher** through SDK Manager. This was a reasonable initial hypothesis before
the installed revision was known.

The subsequent SDK Manager screenshot confirms revision **8** is installed for
the Google Play ARM64 API 37.0 image. The image meets the documented patch
threshold; this evidence does not support blaming an installed revision below
5. The running AVD's selected image path has not been independently inspected.
The owner's follow-up for the earlier AVD still reported an uncertified device.
The general system update recommendation from the repair dialog does not
establish which component caused the failure. Neither the root cause of **Item not found** nor a
propagation-delay diagnosis is established.

The controlled comparison with a new API 37.2 Google Play ARM64 AVD has now
succeeded in installing and opening the app. The earlier SDK Manager screenshot
showed the API 37.2 revision 7 image as **Not installed**; it is not evidence of
the new AVD's final installed revision. Read **Revision** together with **Status**
if checking an image again. No claim is made that a particular image revision
fixed the failure or that the earlier certification symptom was its sole cause.

## Remaining acceptance

The next stage is the separately approved, bounded Google Play license test.
Confirmation of a test payment instrument, a completed purchase, server-verified
entitlement, restore and protected-content access remain pending. Price display
and successful login do not satisfy those checks. No test window was opened by
this diagnostic work; production purchases remain disabled.
