# Android Play installation diagnostic — 12 December 2026

Status: installation of internal release 10004 remains blocked on the owner's
Apple M4 / 16 GB ARM64 AVD. Tester enrollment is confirmed. The device reports
that it is not Play Protect certified. The owner's SDK Manager screenshot now
confirms **API 37.0 Google Play ARM64 system image revision 8, Installed**.
Cold-boot certification readback is pending. This record does not establish a
single cause for the installation error.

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
| Installed system image | The 02:06 screenshot on 12 December (Australia/Perth) shows **Google Play ARM 64 v8a System Image**, API **37.0**, Revision **8**, Status **Installed**. The separate 16 KB variant is **Not installed**. |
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
The certification status after a cold boot is still unknown, and neither the
root cause of **Item not found** nor a propagation-delay diagnosis is established.

## Next verification

1. Stop the current AVD, then use **Cold Boot** in its Device Manager menu. The
   official [snapshot guide](https://developer.android.com/studio/run/emulator-snapshots?hl=en#cold-boot)
   documents this one-time cold start. Recheck Play Store's Play Protect
   certification under the same existing tester account after startup.
2. If certification is still absent, inspect the specific Play certification
   diagnostic and actual selected AVD image before choosing the next repair.
   Revision 8 installation alone does not guarantee a certified running device.
3. Retry installation from the accepted test invitation and record both the
   certification result and app-install eligibility. Keep the published 10004,
   tester membership and backend purchase gates unchanged during this diagnosis.
