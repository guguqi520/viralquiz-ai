# Android Play installation diagnostic — 12 December 2026

Status: installation of internal release 10004 remains blocked on the owner's
Apple M4 / 16 GB ARM64 AVD. Tester enrollment is confirmed. The device reports
that it is not Play Protect certified; the exact system-image revision is still
unknown. This record does not establish a single cause for the installation error.

## Verified evidence

These observations come from live Play Console and Play website checks, the
owner's AVD screenshots, and the retained final signed bundle.

| Check | Observed result |
| --- | --- |
| Internal release | Version 10004 is **Active** and **Available to internal testers**. See the [release record](android-internal-10004-20261211.md). |
| Tester eligibility | The existing selected list has one member, the existing owner license-test account. Under that account, the invitation page explicitly showed **You're a tester**. |
| Installation page | The invitation's **Download test app** link opened `com.playviralquiz.mobile (unreviewed)` with an **Install** button, alongside **This app is not available for your device**. The install dialog showed **No eligible devices for app install**. |
| Registered device | Play Library & devices lists one **Google sdk_gphone64_arm64**, with **Show in menus** enabled. Registration alone has not established app-install eligibility. |
| AVD certification | The owner explicitly observed **Device is not certified** in Play Store. |
| App distribution setting | Play Console **Store listing device checks** is **off**. |
| Native Play Store symptom | The owner encountered **Item not found**. Successful Play installation and a real license-test transaction remain unverified. |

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
Play must offer installation. It provides no basis for changing the release or
issuing a replacement build at this stage.

## Candidate system-image issue; cause not yet confirmed

Google's official
[Android Emulator troubleshooting guide](https://developer.android.com/studio/run/emulator-troubleshooting?hl=en)
documents Play Protect certification failures on unpatched API 37 / Android 17
virtual devices and recommends updating the system image to **API 37 revision 5
or higher** through SDK Manager. An installed image below revision 5 is therefore
a candidate to investigate.

The owner's actual installed image revision has not been read. The API label
shown during AVD creation does not establish the system-image package revision.
The certification symptom matches the documented issue, but this has **not**
proved that the known defect is present or that it is the only cause of
**Item not found** / device ineligibility. No propagation-delay diagnosis is made.

## Next verification

1. Stop the AVD and inspect the installed **Google Play ARM64** system-image
   package and exact revision in SDK Manager. Read **Revision** together with
   **Status** for the AVD's selected image: revision 5 with **Not installed** or
   **Update available** does not establish that the patched image is installed.
2. If the installed API 37 image is below revision 5, update to an available
   compatible Google Play ARM64 image at revision 5 or higher. If it is already
   patched, record that result and keep the cause open.
3. Start the AVD with **Cold Boot** from Device Manager, then recheck Play Store's
   Play Protect certification status under the same existing tester account.
4. Retry installation from the accepted test invitation and record both the
   certification result and app-install eligibility. Keep the published 10004,
   tester membership and backend purchase gates unchanged during this diagnosis.
