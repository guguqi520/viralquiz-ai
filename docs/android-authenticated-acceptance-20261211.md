# Android normal-account acceptance — 11 December 2026

Latest member-content evidence is the positive run 6 below. Runs 3–5 remain historical records of login recovery, the ordinary nonmember boundary and the corrected paywall.

## Positive member training acceptance — run 6

Manual [run 6 / 48795130081](https://github.com/guguqi520/viralquiz-ai/actions/runs/48795130081) completed successfully on source [`6a30379e06e01e81327caf21d5b00903d68c94f1`](https://github.com/guguqi520/viralquiz-ai/commit/6a30379e06e01e81327caf21d5b00903d68c94f1), after the ordinary-account training checks in [PR #184](https://github.com/guguqi520/viralquiz-ai/pull/184) were reviewed and merged. The release coordinator downloaded only the curated artifact, matched its ZIP SHA-256 to GitHub's digest, and checked the receipt and sanitized JUnit. No raw credential-bearing job log was used for this acceptance.

| Field | Verified value |
| --- | --- |
| Workflow / job | `android-authenticated-acceptance.yml` / `150018165676` |
| Source | `6a30379e06e01e81327caf21d5b00903d68c94f1` |
| Result / receipt `passed` | Success / `true` |
| Mode | `require_premium=true` |
| Environment | API 37 `google_apis` emulator, Pixel 6 profile |
| Normal password login / ordinary account verification | `true` / `true` |
| Free round | 5 questions; score 3; English |
| Membership check | `real_premium_read` |
| Training locales | `en`, `zh-CN` |
| Guided rounds completed | 2; one per language |
| Ongoing-practice rounds completed | 2; one per language |
| Real training answers submitted and graded | 20 |
| Real hint responses verified | 4 |
| Page reload and saved-session resumption verified | 4 |
| Newly saved results read back after reopening | 4 |
| Normal UI sign-out | `true` |
| JUnit | 1 test, 0 failures, 0 errors, 0 skipped; 197.935 seconds |
| Play installation / purchase tested | `false` / `false` |
| Evidence artifact ID | `16527068236` |
| Artifact name | `viralquiz-android-authenticated-6a30379e06e01e81327caf21d5b00903d68c94f1` |
| Artifact ZIP bytes | `845255` |
| Artifact ZIP SHA-256 | `49fde334c41f185d47f2e2ae9b92e9aa59b19acf365c4a433e97b6b44d4d482f` |
| Acceptance JSON SHA-256 | `28a2e7d76579eb4872a805664084cf6eebd84ae37fd6317cb68108da408a0703` |
| Sanitized JUnit SHA-256 | `b48c8fe33c346172f6a655edfbd3e78467aaef0766190388dffb720f88047544` |

The scenario used the normal password form and normal authenticated API. It read the published Premium library, then completed guided and ongoing practice for the `logic-ordering` unit in each language. Each round requested a real hint, submitted five answers through the existing buttons, received server feedback, reopened the page after the first answer and resumed at question two. After completion it reopened the unit and used the normal read client to confirm a new saved result with the same learning-session ID, five answers and the score observed during the round. Existing learning history was not reset.

### Complimentary access was revoked after the test

The release coordinator enabled the installed, restricted review-access policy for one existing ordinary QA account for this acceptance, with a maximum duration of 24 hours. This was complimentary access to published general Premium content. It added no administrator/editor role and did not create a paid membership or purchase receipt.

| Access event | Recorded UTC timestamp |
| --- | --- |
| Approved / enabled | `2026-12-11T13:43:47.263729Z` |
| Scheduled expiry | `2026-12-12T13:43:47.263729Z` |
| Actually revoked | `2026-12-11T13:54:06.009837Z` |

After the run completed, the coordinator revoked the matching temporary grant and independently checked that the review policy was disabled, active review-account count was zero and the ordinary QA account no longer had combined Premium content access. The account remained an ordinary Auth account. Native production purchasing, license-test purchasing and the billing worker remained closed. This is a completed, revoked acceptance window; it is not a standing store-review account grant.

The curated artifact contains exactly `acceptance.json`, `junit.xml`, `free-question-en.png`, `free-feedback-en.png`, `free-result-en.png` and `premium-question-en.png`. It omits account identity, credentials, learning-session IDs and raw diagnostics.

### Limits of run 6

- The positive training coverage is guided and ongoing practice in one unit, in English and Simplified Chinese. It does not establish every unit, checkpoint/review mode or authenticated coverage in all seven interface languages.
- The source was exercised in the debug emulator lane. `play_install_tested=false` and `play_purchase_tested=false`: Google Play installation, purchase, restore, renewal and refund remain separate acceptance work.
- Normal UI sign-out and removal of local session state were checked. Global server-session invalidation, email OTP delivery, completed account deletion and physical-device behavior were not independently accepted by this run.
- This run did not upload a store binary or approve production, Apple signing or TestFlight distribution. The separately recorded internal binary remains tracked in [Android internal 10003 evidence](android-internal-10003-20261211.md).

## Ordinary nonmember baseline — run 4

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
- At the historical run 4 checkpoint, the published Play binary was [10002](android-10002-internal-release.md), fixed to `f1fa11f0289633ac1235ce341f84be53db51f6f8`. This later-source emulator run did not update that binary. Distributing password recovery and the newer Premium client then required a separately identified, signed internal build with an unused version code greater than 10002.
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

### Limits of run 5

- This is an English ordinary-account flow in the existing API 37 `google_apis` emulator lane. It does not establish authenticated coverage in the other six languages or physical-device behavior.
- `play_install_tested=false` and `play_purchase_tested=false`. This is not a Google Play-installed release, purchase, restore, renewal or refund test.
- The account is an ordinary nonmember. A successful real entitlement refusal does not validate an entitled Premium course or paid practice journey.
- Normal UI sign-out and local session removal were verified; global server-side session revocation was not independently verified. This run also does not establish email OTP delivery, live password-reset submission or completed account deletion.
- This run does not establish that version 10003 has been uploaded, published or accepted by testers. Signed-build identity and internal-release status must be recorded separately; no production or Apple distribution approval follows from this acceptance.
