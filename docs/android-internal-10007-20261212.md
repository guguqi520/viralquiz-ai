# Android internal release 10007 — stay signed in

Status: **published to the existing Internal testing track**, with the same tester list. Google Play showed **Available to internal testers**, release 7, at **12 December 2026 13:00 UTC+08:00**. Production purchasing remains compiled off. This is an internal release record, not public review approval or completed production billing acceptance. The latest store setup checkpoint is **8/12**, after the IARC questionnaire was completed and saved; four setup items remain, and no app review was submitted.

## User-visible changes and acceptance

Version 10007 fixes loss of login after the Android WebView is recreated. It saves access and refresh credentials as AES-256-GCM ciphertext in app-private preferences, with a key managed by Android Keystore. No password, personal profile or Premium entitlement is saved in this session store. Normal restart restores an already saved login; successful token rotation is saved before the interface publishes the new session.

Temporary network, timeout, rate-limit and service failures preserve the existing session for retry. Explicit sign-out clears the device session; a failed clear offers a sign-out retry. Revision guards prevent stale pages from replacing or deleting a newer login. Switching to email to read a code preserves an unfinished sign-in form. Password reset clears old saved credentials without loading that old session into the reset form. No answer or purchase mutation is automatically replayed.

The prior 10006 answer-feedback correction is retained: the chosen wrong answer is marked separately from the correct answer, and saved `selected_index` is used on reread. This display fix did not change scoring.

After receiving the 10007 update and close/reopen instructions, the owner replied **“好的，可以了。继续下一步进程”**. This records **user-confirmed same-device reopening acceptance**. The agent did not independently operate a physical device, inspect an installed-version screen or capture a new device screenshot. Earlier confirmation of the 10006 update remains distinct. The old version's already-lost temporary session could not be recovered, so the update could require one fresh sign-in before persistence became effective.

Membership expiry affects member access and must not clear account login. Explicit logout, cleared app data, uninstall/reinstall or server-side session revocation may require a later sign-in.

## Build, source and signature

| Identifier | Verified value |
| --- | --- |
| Application ID | `com.playviralquiz.mobile` |
| Version | `10007 / 1.0.0-license-test` |
| Release name | `1.0.0-license-test (10007) - Stay signed in` |
| Change | [PR 192](https://github.com/guguqi520/viralquiz-ai/pull/192) |
| Reviewed PR head | `7aeaf1e597ba43af40be32ce85cf30557b511944` |
| Final merge / release source | `e2ddae0889dd1585cae4b61bcf46651ed47d3675` |
| Tested PR integration commit | `fac07692bcb9d6356ff02f3a9b6ddf0255d44081` |
| Identical tested and merged Git tree | `16ffe911035feb250eddea24ac5159ae99f1646e` |
| Release build | [48933221780](https://github.com/guguqi520/viralquiz-ai/actions/runs/48933221780), success, manual main run |
| CI artifact ID | `16598469758` |
| CI artifact ZIP SHA-256 | `f8d6f426d6c0d2f472845b20e3cc2b704b7e805f306addaa23b848d4c2f0a393` |
| Signed AAB | `ViralQuiz_10007_Session_Persistence_signed.aab` |
| Signed AAB size | 3,901,895 bytes |
| Signed AAB SHA-256 | `de50f04237a6ac8f0cbd306b59c69e3551b2ef665e3d342f0784c19a7a97c668` |
| Original upload certificate SHA-256 | `51d921758b9e1be35e8b853f765664b856917e317a0aaf0947ccd633343a92fe` |
| Manifest SDK | min 26 / target 37 |
| Compiled purchase modes | License test true; production false |
| Play track / release | Existing Internal testing / release 7; tester list unchanged |

Strict signature verification used the original upload certificate. The actual embedded signer fingerprint matched, and signing preserved all nonsignature payload bytes. Reproduction from the clean pinned source produced 99 files: all 98 runtime assets matched the bundle byte for byte. The only omitted file was an independently checked empty `.nojekyll` hosting marker. No other asset difference was exempted. Play displayed no supported-device count changes.

[Observed internal release page](https://play.google.com/console/u/1/developers/5029281732752181477/app/4972601771025307645/tracks/4699040484345232520/releases/7/details).

## Tests and evidence boundaries

- **82 targeted Node tests passed**, including 18 native-session cases and 12 member-persistence/lifecycle cases; the included training interface regression reports 36 scenarios.
- Packaging checks passed: mobile scaffold 4, iOS packaging compatibility 3, password reset 7, native installation/release 11, and native follow-up installer 6. These counts are separate checks, not claims of full-platform acceptance.
- [Android build CI 48932585046](https://github.com/guguqi520/viralquiz-ai/actions/runs/48932585046) passed.
- [Android emulator CI 48932585036](https://github.com/guguqi520/viralquiz-ai/actions/runs/48932585036) passed **8 actual tests, 0 failures, 0 errors, 0 skipped**, with 64 screenshots. The XML was independently parsed rather than inferred from a green workflow badge.
- Emulator cases cover encrypted-store reopening and ciphertext rotation, tamper rejection, stale save/conditional-clear rejection, packaged origin and Back behavior, seven-language navigation/home/account-deletion/plans, and public Skill Paths plus the member sign-in gate.
- Independent native and JavaScript review identified logout retry, foreground reconciliation and email-code continuity issues; the final changes were retested.

The emulator artifact is `16599675214`, ZIP SHA-256 `1b506137da19d66e30e0844aef8077b78caa29bd7bd5489bc8644f6322a31b88`. Its test XML SHA-256 is `e50346c6d6bfdf5548ca1cbc63f205f2e6ec505de3625e4e6bd1cad06ae67d19`.

The first build encountered a Maven 429 and passed on retry without source changes. The first emulator attempt found an unsupported test-probe interface and a fast native-response race with Capacitor reply-channel initialization. The probe and main-thread response delivery were corrected; the final eight tests passed without weakening assertions. Earlier iOS preview overlap failures were reproduced in prior PR artifacts and addressed by the separate Apple workstream. This record does not claim that every iOS workflow passed.

The 64 screenshots include genuine public worked examples and feedback in seven locales. They do not prove a paid-member screenshot flow or execution of the signed Play-installed AAB. User confirmation and backend purchase records provide their own separate evidence.

## Billing evidence and expired test window

The original approved test window ran from `2026-12-12T03:32:30.358660Z` to `2026-12-12T05:32:30.358660Z` (11:32:30–13:32:30 UTC+08:00). It was not extended by the 10006 or 10007 releases. Its account-specific authorization is preserved privately; no account email, UUID or credentials are duplicated in this release note.

During that window, the coordinator independently verified the initial monthly Google test receipt, acknowledgement, correct account binding, automatic Premium access, an actual member question read and a saved answer. One initial order plus six accelerated renewals resulted in seven orders. The final period ended at `2026-12-12T04:13:21.698Z`. The 04:16:34 UTC readback found the receipt revoked for `subscription_not_current`, zero check failures and Google-test/shared membership false. This establishes natural-expiry revocation, not cancellation or refund.

The coordinator's later **06:40 UTC read-only check** recorded:

| Item | Observed state |
| --- | --- |
| Original window | Expired at 05:32:30.358660 UTC |
| Current test approval | `false` |
| Release production policy | `enabled=false` |
| Stored release test policy | `test_enabled=true` |
| Stored test-access policy | `enabled=true`, but its approved window is expired |
| Worker policy | `worker_enabled=true` |
| Purchases / orders | 1 / 7 |
| Monthly receipt | Revoked; final period end `04:13:21.698Z` |
| Latest provider check | `2026-12-12T06:38:05.748Z` |
| Provider check failures | 0 |
| Shared Premium access | `false` |
| Completed RTDN records | 10 |
| Voided-purchase records | 0 |
| Maintenance last completion | `2026-12-12T06:39:03.741Z` |
| Maintenance health | Healthy; no error |

The coordinator supplied this current backend readback; the documentation author did not mutate backend state. Expiry makes approval ineligible, but it does not automatically change the stored booleans to false. No flag-clearing action is claimed at this checkpoint. Ongoing maintenance is required for previously accepted receipts. No new purchase, entitlement grant, test-window extension or production activation was performed by this documentation update.

## Later checkpoint: test-switch cleanup at 06:43 UTC

After the 06:40 UTC observation above, the coordinator completed a guarded transaction at **`2026-12-12T06:43:01.911271Z`**. It changed only `release_policy.test_enabled` and `test_access_policy.enabled` from true to false. The original run, start/end timestamps, approval/artifact hashes and one historical row in each of the two approval lists were preserved. It did not erase receipts, extend a test window, grant membership or disable maintenance.

An independent readback at **`2026-12-12T06:43:12.237635Z`** confirmed:

| Item | Post-cleanup state |
| --- | --- |
| Production policy | `enabled=false` |
| Test purchase policy | `test_enabled=false` |
| Test-access policy | `enabled=false` |
| Worker policy | `worker_enabled=true` |
| Current test approval / shared Premium | Both `false` |
| Purchase / order counts | Preserved at 1 / 7 |
| Historical approval rows | Preserved at 1 / 1 |
| Scheduler completion after cleanup | `2026-12-12T06:43:03.783616Z` |
| Maintenance error / blocked status | No error; `blocked=false` |

The 06:40 UTC true flags remain correct historical observations; the later transaction establishes actual cleanup, rather than attributing it to automatic expiry. The existing 10007 binary still contains its compiled license-test capability, but server policies now deny new test purchases/access without a distinct later authorization. Previously accepted receipts continue to receive scheduled maintenance.

## Play setup checkpoint at approximately 06:42 UTC

The coordinator read the live Play dashboard as **6 of 12 setup items complete**. The unfinished items shown were **Sign-in details, Content rating, Target audience, Data safety, Trader status and Store listing**. The phone-screenshot section was empty at that observation. Genuine PR 192 public-gameplay captures are available for selection; this checkpoint does not claim that a subsequent screenshot upload or listing save has completed.

## Later checkpoint: localized screenshots and listing saved

After the earlier empty phone-screenshot observation, the coordinator uploaded **18 RGB PNG screenshots**, all **1080 × 2400**. Each output's RGB pixels were checked against the actual PR 192 Android emulator capture. The selection contains genuine public gameplay and feedback; it does not manufacture paid access or claim capture from the signed Play-installed AAB.

| Store locale | Screenshots saved |
| --- | --- |
| en-US | 3 |
| zh-CN | 3 |
| de-DE | 3 |
| ja-JP | 3 |
| fr-FR | 2 |
| pt-BR | 2 |
| es-ES | 2 |

The coordinator completed **Next / Review → Save**. The live listing displayed **Ready to send for review** and **Change saved. Send for review in Publishing overview.** This records saved listing changes, **not a review submission**. The dashboard subsequently showed **7 of 12 setup items complete**; the remaining items were **Sign-in details, Content rating, Target audience, Data safety and Trader status**.

At the initial IARC form checkpoint, contact-email and Game fields were prepared while terms remained unchecked. The owner later explicitly approved the terms; the coordinator accepted them and proceeded into the questionnaire. The questionnaire is still in progress, with no final rating claimed at this checkpoint. The sign-in-details form was inspected without entering an account or secret; temporary unsaved changes were discarded. The coordinator subsequently saved five AI-use asset labels: the feature graphic and the en-US, zh-CN, de-DE and ja-JP home screenshots. The saved listing and labels do not establish that all remaining Console declarations are complete.

`mobile/store-listing/products.json` now records current 10007 evidence while preserving the original `reported_console_state` as historical setup evidence. Its older draft/empty-state fields must not override the current checkpoint.

## Newly approved follow-up window: 07:02 UTC

The owner explicitly approved a new two-hour test for **the same original tester**, covering annual purchase, in-app restoration, subscription cancellation and refund/revocation of a newly created test order. Only the Google Play license-test payment instrument is permitted; no real charge or production activation is authorized. The operational plan permits at most two initiated annual test purchases. These product/count limits are operator-controlled: the existing database gates enforce account, deadline, catalog and provider-backed test receipts.

After independent review, the coordinator executed the exact approved SQL, SHA-256 `fe3e1ad4d09edf13b92dfd95b9f41b01152ec8d012ebbda0c2b2dcaed9c8e59c`. The new window is a separate run; it does not rewrite or extend the first run.

| Item | Actual activation and independent readback |
| --- | --- |
| Started | `2026-12-12T07:02:06.422764Z` |
| Expires | `2026-12-12T09:02:06.422764Z` |
| Local display | 15:02–17:02 UTC+08:00 on 12 December 2026 |
| Exact duration | 7,200 seconds |
| Independent readback | `2026-12-12T07:02:23.939179Z` |
| Production policy | `false` |
| Test / test-access / worker policies | All `true` |
| Approved target's current approval / purchase readiness | Both `true` |
| Other approved users | 0 |
| Shared Premium access | `false` |
| Legacy current-slot rows / per-run history rows | 1 / 2 |
| Prior run's access row | Unchanged |
| Purchase / order counts | Still 1 / 7 |
| Maintenance | Healthy |

The coordinator instructed the owner to begin the first **Yearly** license-test purchase. No new annual purchase had been observed at this readback. Restore, cancellation and refund/revocation are pending outcomes, not consequences of opening the window. No member entitlement was granted by activation. The original approval files and signed-build receipts remain immutable; the follow-up has its own approval evidence and actual timestamps.

These documentation edits are local. They do not claim a new GitHub push, merge, build, release or public review submission.

## Final IARC checkpoint: questionnaire saved

After the owner explicitly approved the IARC terms, the coordinator accepted them, completed the **Game** questionnaire and saved it. The live page confirmed **Change saved. Send for review in Publishing overview.** The later prompt was dismissed with **Not now**; no app review was submitted. The dashboard then showed **8 of 12 setup items complete**, with **Sign-in details, Target audience, Data safety and Trader status** remaining.

Answers were No for violence/fear, sexuality, gambling, offensive language and crude humour. Ordinary Premium is **digital goods: Yes**; paid random items, trading, cash rewards and NFTs were No. Miscellaneous items were No, including native user communications, precise-location sharing, extremism and crime techniques.

A public vowel question includes the lexical option **CIDER**, observed as question `ai-3b6f21064e08c03471b4`; the daily content record `fq-auto-46a202ab19370cc4143366d30e89848d` also includes this vocabulary item. The coordinator conservatively declared **Alcohol → Reference → Rarely**. This is a word reference, with no depiction of drinking or encouragement of alcohol use. Such a reference can affect regional classifications; the calculated outcomes below must not be replaced by the intended 13+ target audience.

| Region | Calculated rating displayed |
| --- | --- |
| Australia | General — very mild themes; in-game purchases |
| Brazil | 14+ |
| North America | Everyone — Alcohol reference |
| South Korea | 15+ |
| Taiwan | Parental guidance 15 |
| Saudi Arabia | 12 |
| Indonesia | 13+ |
| Europe | PEGI 3 |
| Germany | All ages |
| Rest of world | 3+ |
| Russia | 3+ |

The [saved questionnaire](https://play.google.com/console/u/1/developers/5029281732752181477/app/4972601771025307645/app-content/content-rating-iarc-questionnaire?source=dashboard) is the source of these observed outcomes. This is not a claim of a public listing or final app approval.

The [Target audience page](https://play.google.com/console/u/1/developers/5029281732752181477/app/4972601771025307645/app-content/target-audience-content?source=dashboard) remained blocked by: **“You must complete the sign-in details section before starting the target audience and content questionnaire.”** No additional account, reviewer grant or credential was created by this step.

## Remaining acceptance and store work

1. Verify positive restore, cancellation with a valid remaining paid period, refund/revocation and applicable interrupted/failed payment paths against real test-provider state. Natural expiry and simulated cases do not substitute for those outcomes.
2. Complete annual-plan and three-day-pass acceptance separately. The pass's 72-hour expiry cannot be proven by this two-hour window. The newly approved annual sequence must remain within its 09:02:06.422764 UTC deadline; tests outside that scope need separate authorization. The prior run remains closed and preserved.
3. Establish ordinary private reviewer credentials and appropriate continuing access, then verify repeated sign-in. Do not reuse administrator privileges or manufacture sessions.
4. Complete a controlled disposable account's actual deletion, related-record checks and completion communication. The deployed request intake alone is not fulfillment.
5. Complete the remaining Sign-in details, Target audience, Data safety and Trader status tasks. The IARC questionnaire is now saved and its regional ratings recorded, but saved changes do not establish app-review submission. Keep provider/log retention and the final listing aligned with the actual app.
6. Verify merchant payout readiness and the final production candidate before any public rollout. This internal release is not a production billing acceptance sign-off.

The coordinator's complete retained test report and build/signature archive contain the original release evidence. They include no private key, password or actual session credential. The archived signing receipt is a pre-upload snapshot; the separate final release verification records the subsequent successful Play publication. This source note summarizes those two time points without rewriting the original receipts.

## Asset declaration checkpoint

The saved listing's individual asset declaration now marks the confirmed generated promotional feature graphic and the four actual home screenshots that contain the generated `ai-cover.png` illustration (en-US, zh-CN, de-DE and ja-JP). The coordinator selected those five assets, saved the declaration, and observed `Label assets as created or edited using AI` selected with the listing still `Ready to send for review`. This saved asset metadata; no app review or production release was submitted.

The fourteen method/feedback images remain genuine captures of the text/vector interface. Screenshot provenance is unchanged: no screenshot was generated, redrawn, cropped or resized. The original Android 512 PNG icon's creation provenance is not established by the separate iOS SVG-rasterization record; no unsupported origin claim is made for it.

At the earlier asset-declaration checkpoint, the IARC initial category form contained the support email and Game choice, with its terms unchecked. Acceptance of those terms and a new two-hour account-specific billing test window were then explicit approval requests. The later sections above record the owner's answers, actual acceptance and activation, and completed saved questionnaire; the earlier pending state is historical.

## Documentation publication boundary

These additional local evidence changes have not been published to GitHub. The attempted Git push was blocked by automatic approval review; no successful remote push, new PR or merge is claimed. The recorded earlier 10007 internal Play release remains a separate completed action.
