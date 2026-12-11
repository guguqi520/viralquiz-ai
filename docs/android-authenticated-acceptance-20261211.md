# Android normal-account acceptance — 11 December 2026

## Successful run and exact evidence

After the owner confirmed the password reset and securely saved the QA credential, manual [run 4 / 48781558852](https://github.com/guguqi520/viralquiz-ai/actions/runs/48781558852) completed successfully. The release coordinator checked the retained acceptance receipt and sanitized JUnit result. This is real normal-account emulator acceptance, not a Play-installed release or a purchase test.

| Field | Verified value |
| --- | --- |
| Workflow | `android-authenticated-acceptance.yml` |
| Source | `a732c8bae318f1ae7327f433e1b472a312afc094` |
| Result | Success |
| Environment | Existing GitHub Android emulator lane; API 37 `google_apis`, Pixel 6 profile |
| Locale | `en` |
| Normal password login | `true` |
| Ordinary non-administrator account verified | `true` |
| Free questions completed | `5` |
| Free score | `3` |
| Membership check | `real_entitlement_denial`: actual `403 / entitlement_not_available` |
| Normal UI sign-out | `true` |
| JUnit | 1 test, 0 failures, 0 errors; 21.877 seconds |
| Evidence artifact ID | `16520492483` |
| Artifact name | `viralquiz-android-authenticated-a732c8bae318f1ae7327f433e1b472a312afc094` |
| Artifact ZIP bytes | `913862` |
| Artifact ZIP SHA-256 | `12a8e3ec1d9b9f6bc813fd3bb06fb689c47d3b6a22fcc48ddfa3b73f2d69ef90` |

The scenario used the app's normal password form and independently verified the ordinary account. It completed the free round and score/feedback flow, checked the real member-entitlement refusal, and signed out using the ordinary account UI. No session, account authority, entitlement or receipt was injected. The QA identity and credentials are deliberately absent from this record.

## Earlier failed run remains historical evidence

[Run 3 / 48774109720](https://github.com/guguqi520/viralquiz-ai/actions/runs/48774109720) failed on source `44f27e57c182ce258be0ba5c84d787bcf7630e04`. Its curated failure code is `VQ_QA_LOGIN`; JUnit records 1 test, 1 failure, 0 errors, 0 skipped, and 72.374 seconds.

The retained artifact is `16517833213`, SHA-256 `a1a6c2fcd2957ca06757b1b6c05e277c9ea3cb3dd128a2b1fc0921ab010d45b6`. The release coordinator's narrow, sanitized server-log check matched exactly one native password-grant POST rejected with HTTP 400 / `invalid_credentials`. No raw request fields are reproduced here. The later successful run does not relabel this failed run or its original artifacts.

## Acceptance boundary and next internal build

- This verifies one English ordinary-account flow on an emulator. It does not establish seven-language authenticated coverage, physical-device behavior, email OTP delivery, completed account deletion or the live password-reset submission itself.
- The genuine entitlement denial is the expected nonmember result. No entitled Premium course/practice journey, Google Play purchase, restore, renewal or refund was accepted by this run.
- The original evidence exposed a separate paywall presentation issue. Track its correction and final layout check separately; this functional pass is not final layout sign-off. Preserve the original screenshots.
- The published Play binary remains [10002](android-10002-internal-release.md), fixed to `f1fa11f0289633ac1235ce341f84be53db51f6f8`. This later-source emulator run did not update that binary. Distributing password recovery and the newer Premium client requires a separately identified, signed internal build with an unused version code greater than 10002.
- Keep the existing internal tester scope and production purchasing/release closed. No new store upload, production approval, Apple signing or TestFlight distribution is established by this acceptance.

Source status and remaining store work: [Android launch preparation](android-play-launch.md) and [mobile/Premium integration status](mobile-premium-integration-status.md).

## Final corrected-layout acceptance — run 5

After the paywall presentation fix, manual [run 5 / 48784623889](https://github.com/guguqi520/viralquiz-ai/actions/runs/48784623889) completed successfully on source [`03a381436be66bbe6d0060c94a292ecf4d80f853`](https://github.com/guguqi520/viralquiz-ai/commit/03a381436be66bbe6d0060c94a292ecf4d80f853), with `require_premium=false`. The release coordinator verified the curated receipt, sanitized JUnit and corrected screenshots. The run 3 and run 4 sections above remain their original historical checkpoints; neither their results nor their original artifacts have been rewritten.

| Field | Verified value |
| --- | --- |
| Workflow | `android-authenticated-acceptance.yml` |
| Run / job | `48784623889` / `149981660670` |
| Source | `03a381436be66bbe6d0060c94a292ecf4d80f853` |
| Result / receipt `passed` | Success / `true` |
| Mode / locale | `require_premium=false` / `en` |
| Normal password login | `true` |
| Ordinary non-administrator account verified | `true` |
| Free questions completed / score | `5` / `3` |
| Membership check | `real_entitlement_denial`: actual `403 / entitlement_not_available` |
| Normal UI sign-out | `true` |
| JUnit | 1 test, 0 failures, 0 errors, 0 skipped; 25.747 seconds |
| Evidence artifact ID | `16522073582` |
| Artifact name | `viralquiz-android-authenticated-03a381436be66bbe6d0060c94a292ecf4d80f853` |
| Artifact ZIP bytes | `953856` |
| Artifact ZIP SHA-256 | `aefe51f1ee2186ec0b0e27f6bba54c480412d093916df4e1846db301169bf3ff` |

The ordinary account again completed normal password login, the free five-question round, the genuine nonmember entitlement refusal and normal UI sign-out. The retained `member-paywall-en.png` now shows one membership-required paragraph, no redundant **Sign in** action for the signed-in nonmember, and the **Premium plans** link. The coordinator's visual review confirmed this specific correction. The updated instrumentation also requires that single notice, absence of the sign-in link, presence of the plans link, hidden private workspace and absence of private answer options; the real entitlement-denial check remains unchanged.

The curated artifact contains `acceptance.json`, `junit.xml`, `free-question-en.png`, `free-feedback-en.png`, `free-result-en.png` and `member-paywall-en.png`. Account identity and credentials are omitted. The original run 4 screenshots remain historical evidence of the presentation issue.

### Limits of this final acceptance

- This is an English ordinary-account flow in the existing API 37 `google_apis` emulator lane. It does not establish authenticated coverage in the other six languages or physical-device behavior.
- `play_install_tested=false` and `play_purchase_tested=false`. This is not a Google Play-installed release, purchase, restore, renewal or refund test.
- The account is an ordinary nonmember. A successful real entitlement refusal does not validate an entitled Premium course or paid practice journey.
- Normal UI sign-out and local session removal were verified; global server-side session revocation was not independently verified. This run also does not establish email OTP delivery, live password-reset submission or completed account deletion.
- This run does not establish that version 10003 has been uploaded, published or accepted by testers. Signed-build identity and internal-release status must be recorded separately; no production or Apple distribution approval follows from this acceptance.
