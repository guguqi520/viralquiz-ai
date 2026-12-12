# Android release checkpoint — 12 December 2026

This checkpoint separates current deployment and Console evidence from older
launch notes. Historical screenshot times follow their supplied labels. It is a
status record, not permission to reopen a test window, charge customers, or
publish another build.

## Latest checkpoint

Version **10013 / 1.0.0** is now available internally. The owner confirmed
normal layout, reopening and Restore, and the ledger retained the original
three-day order and period. A Production candidate has been saved but not sent
for review. See the [10013 acceptance and production preparation checkpoint](android-10013-owner-acceptance-20261212.md)
for the current state. The 10012 observations below remain historical evidence.

The isolated live website fixture has since completed ordinary OTP login,
saved adult/teen/adult age declarations with marketing false, reload, and a
deletion request followed by cancellation. A normal free challenge subsequently
created one gameplay record for later deletion acceptance; training stays empty.
See [account acceptance](account-acceptance-20261212.md). No permanent erasure,
completion notice, purchase or entitlement grant is established by those checks.

## Historical 10012 internal testing release

The separately authorized **10012** upload and **Save / Publish** steps are
complete. The release owner reported the final Console read-back:

| Field | Final Console result |
| --- | --- |
| Version | `10012` / `1.0.0-license-test` |
| Release name | `10012 - Membership and account fixes` |
| Track | Existing internal testing track |
| Availability | **Available to internal testers** |
| Release time displayed | **Released on 12 Dec 20:32** |
| Previous version | `10011` — **Deactivated** |
| Localized release notes | **7 of 7** |
| Dashboard | **Internal testing: Active**, **Not reviewed** |
| Other tracks | **Production, Open testing and Closed testing: Inactive** |

The release reused the verified AAB recorded below. Its source-file SHA-256 was
unchanged before and after upload. Tester settings, prices, the billing test
window and production settings were not changed. This is internal availability;
it does not establish a Play-device installation, purchase/refund or cold-start
recovery result.

## Play Console declarations

Before the internal release, the live Console operation completed the final
**Data safety Save** after the matching website was deployed. The Preview showed
**nine data types**, including **Personal info / Other info**, and both the account-deletion
URL and the separate training-data-deletion URL. The page and modal confirmed
that the change was saved; the agent chose **Not now** at the prompt to visit
Publishing overview. Nothing was sent for review.

The immediate post-save, pre-release dashboard showed **Production: Inactive**
and **Draft app**.
The previous **Set up your app** task card had disappeared, leaving the
**Release your app** section. Both accessibility text and a screenshot confirmed
this view. It did **not** display a literal `12/12` count; that number must not be
presented as a directly observed dashboard label.

Earlier in this round, the approved **13–15, 16–17, and 18-and-over** audience
and the existing **Yes** trader setting were saved. At that earlier read-back,
the dashboard explicitly showed **11 of 12 setup tasks complete**, with only
Data safety outstanding. Both that intermediate state and the older screenshots
below are historical evidence, superseded by the final Save described above.

The supplied dashboard capture at **19:28:07** shows **9 of 12 setup tasks
complete** and marks sign-in details complete. The three outstanding items on
that dashboard are **Target audience**, **Data safety**, and **Trader status**.
This supersedes the earlier 8/12 dashboard count in `android-play-launch.md`.

The supplied target-audience summary capture at **19:29:19** shows the selected
13–15, 16–17, and 18-and-over age groups. That capture does not establish that
the summary was subsequently saved or submitted. Sign-in details being marked
complete likewise does not by itself establish successful Google reviewer
authentication or access to a private question.

## Closed test window and refund evidence

`ViralQuiz_Android_Retest_Closure_20261212.json` records an independent backend
readback at **18:27:29**. Both test access and test purchase intake were already
disabled; the production purchase gate was disabled; the reconciliation worker
remained enabled. Test membership and shared membership both read false.

The report records revoked annual test receipts. The refunded annual receipt
also had an exact-order denial fence and matching voided-purchase history. It
does not establish the exact time or actor that closed the test window, and the
verification run made no duplicate closure write. It does not establish the
app's behavior after a fresh restart and Restore purchases action. The later
owner-reported result below closes the free-state/training-denial observation;
the exact restart and Restore execution sequence still needs its own evidence.

The same readback still has `device_tests_passed`, `billing_tests_passed`, and
`reconciliation_ready` false. Source-level tests below do not turn those release
gates on. This public note deliberately omits private account and order IDs.

### Owner-reported free-state and training-denial retest

In response to the **10012** device-retest request, the user directly confirmed:
**“免费状态，会员训练被拦截”** — free state, with member training denied.
Record this single check as **passed, owner-reported**. The version association
comes from the current 10012 retest context, rather than an independent installed
version read-back.

No new screenshot or log accompanied the response. It confirms the reported
free state and training denial, without establishing a separate Play installation
check, an exact Restore purchases execution log, cold-start recovery or the full
purchase/renewal/expiry/refund lifecycle. Age-declaration and iOS acceptance
remain separate. The global `device_tests_passed`, `billing_tests_passed` and
`reconciliation_ready` flags remain false; this documentation update does not
change backend state.

## Navigation repair candidate and automated verification

[PR #202](https://github.com/guguqi520/viralquiz-ai/pull/202) starts from main
revision `2fa7a78a1c6e6a0df9fb7d182b53a38c6a3a2422`. Its initial reviewed candidate
was `3e19aeccb46a3f2503cb0eab2e3b2d69f50c361a`; subsequent fixes must be checked
against their own source revision.

At that initial candidate, the following GitHub jobs completed successfully:

| Evidence | Run | Scope |
| --- | --- | --- |
| Android APK and unsigned release bundle | [48969946046](https://github.com/guguqi520/viralquiz-ai/actions/runs/48969946046) | Compiled app, actual manifest and purchase-disabled build checks; no signing or upload |
| Android packaged app and seven-language smoke | [48969946033](https://github.com/guguqi520/viralquiz-ai/actions/runs/48969946033) | Emulator launch, localized public pages, navigation and sign-in gates; no Play purchase |
| iOS unsigned device archive | [48969946034](https://github.com/guguqi520/viralquiz-ai/actions/runs/48969946034) | Unsigned archive; no App Store upload |
| iOS simulator preview | [48969946064](https://github.com/guguqi520/viralquiz-ai/actions/runs/48969946064) | Simulator preview build and launch; no App Store upload |
| Password-reset verification | [48969946059](https://github.com/guguqi520/viralquiz-ai/actions/runs/48969946059) | Offline fresh-verification behavior |

The iOS screenshot run was still running at the initial-candidate checkpoint.
No later success is asserted for that run in this record.

Local Node.js 24 verification of that same initial candidate passed:

| Command scope | Result | What it establishes |
| --- | --- | --- |
| `tests/google_play_billing_*_test.cjs` | 104 tests passed | Simulated provider receipts, account binding, restoration, refund/revocation, worker authentication and reconciliation behavior |
| Native, member, player, training API/UI and native-origin runtime tests | 106 Node test entries passed | Offline session and page behavior, including older grouped assertion suites; not 106 device journeys |

The integrated working copy subsequently passed **127 Node runtime test entries**
after the navigation fixes, including the real billing-controller race during an
account change. The billing simulation suite remained **104/104**, and the
selected Python/JVM checks were **21/21**, as run by the integration owner. These
results describe the integrated local files, not the older `3e19aecc` CI source.
The final PR and merged-source evidence are recorded separately below.

The final PR 202 head was `9e6ecabe36285894ce2e345cbb1aefc6e36ea849`.
Its Android build [48971148508](https://github.com/guguqi520/viralquiz-ai/actions/runs/48971148508),
packaged seven-language emulator smoke [48971148514](https://github.com/guguqi520/viralquiz-ai/actions/runs/48971148514),
native runtime [48971148595](https://github.com/guguqi520/viralquiz-ai/actions/runs/48971148595),
password-reset, iOS archive and iOS simulator checks all completed successfully.
PR 202 was merged as `5c1f2c220229a49c1a31babdee0ce5fbd01093b3`.
This merge did not upload a Play build. The age/account integration then passed
137 local Node runtime entries and its own PostgreSQL/Deno CI; it is tracked
separately in [PR 203](https://github.com/guguqi520/viralquiz-ai/pull/203).

PR 203's final reviewed head was
`4be5866ee9a7d703fd2e50c996ca713d2e60af88`. Its tree matches final main
`805e32806991d0f3d157b8fa8a7037f33065a040` (tree prefix `33845fa5`), as verified
by the integration owner. The owner also confirmed that this tree had passed
the Android packaged smoke before the final merge. The following results
describe this final integration, rather than the older PR 202 candidate:

| Evidence | Result | Source and boundary |
| --- | --- | --- |
| [Website deployment 48973393922](https://github.com/guguqi520/viralquiz-ai/actions/runs/48973393922) | Success | Main `805e328`; four public pages returned HTTP 200 with the expected age and partial-deletion markers |
| [Android version 10012 build 48973563502](https://github.com/guguqi520/viralquiz-ai/actions/runs/48973563502) | Success | Main `805e328`; manual `license_test_purchases=true`, `version_code=10012`; unsigned build followed by separately verified signing |
| [Normal-account acceptance 48973473300](https://github.com/guguqi520/viralquiz-ai/actions/runs/48973473300) | Success | Main `805e328`; existing ordinary account, `require_premium=false`; scope below |
| [iOS unsigned archive 48972810582](https://github.com/guguqi520/viralquiz-ai/actions/runs/48972810582) | Success | PR 203 head `4be5866`; archive only, no upload |
| [iOS simulator 48972810580](https://github.com/guguqi520/viralquiz-ai/actions/runs/48972810580) | Failure | PR 203 head `4be5866`; `simctl install` exceeded 180 seconds before the UI checks started |

The release agent independently read the completed status and full source SHA
of both final Android runs and both final iOS runs through GitHub. The integration
owner reported the website HTTP checks, tree comparison and simulator timeout
step. Screenshot run `48972810613` is not used as passing evidence. Earlier iOS
successes at PR 202 remain historical; they do not turn this later simulator
installation failure into a pass.

The successful normal-account run covered ordinary password sign-in and real
identity verification, a complete five-question round, session continuity across
documents and Android Back, a non-member 403 access gate, and UI sign-out. It did
not test a cold process restart, Play installation, a purchase, a refund, or an
authenticated age-declaration journey.

The three-day pass tests cover the 72-hour period anchored to Google's purchase
completion, exact product/offer/account matching, full-refund revocation,
consumption only after expiry, durable consumption intent, and retries after
lost consume/read responses without extending the original period. These are
simulated receipts, not evidence of a completed Play license purchase.

An audit found that the existing PR build workflows did not run the native
member-state, plans, membership-recovery, or session runtime suites. The new
`native-ui-runtime.yml` workflow adds those suites and related shared account
flows to pull-request and main-push checks. It uses fixtures and no app secrets.

## Local presentation records and age-policy rollout

The navigation candidate adds two WebView `sessionStorage` records. Membership
presentation stores only `{revision, status, at}` for the same native session
revision and is reusable for at most five minutes. The automatic-restore attempt
stores only `{revision, at}` and suppresses repeat background attempts for 110
seconds. Manual Restore purchases remains available. Neither record contains
access tokens, refresh tokens, passwords or purchase receipts, and neither
authorizes protected content or a purchase.

These two records are separate from the Android encrypted credential store.
The earlier statement that the credential store does not cache entitlements
still applies to that store; it must not be read as a claim that no membership
presentation is cached anywhere. The time limits govern reuse, not guaranteed
physical deletion at the exact deadline. The Data safety draft now makes these
distinctions explicit.

The age-policy **database, Edge service and matching website UI are deployed**.
Website deployment used main `805e328`. The profile stores a coarse
self-declared `age_band` (`13_17`, `18_or_over`, or unknown) and policy timestamps.
It does not collect a date of birth or identity document and does not claim
verified age. The backend limits promotional opt-in to a declared adult with
separate explicit consent. The earlier backend read-back showed three profiles,
zero age declarations and zero marketing opt-ins; those are counts at that
read-back, not a claim of continuous monitoring after the website went live.

The live Console now has the ninth type, **Personal info / Other info**, saved
as Collected, not Shared, non-ephemeral and Required. Its purposes are app
functionality, account management, age-based eligibility for optional marketing
consent, and the product's privacy-policy guard. No age-based analytics,
personalized questions, marketing sender or independent age verification is
claimed. At that deployment checkpoint a saved real-account age journey was
still outstanding. The later isolated website run now verifies adult/teen/adult
persistence and reload with marketing continuously false. Actual marketing
enrollment, withdrawal and account-switch acceptance remain separate.

At the earlier documentation handoff, the website age UI was live while active
Play build **10011** lacked it and signed **10012** was awaiting upload. That
state is now historical: **10012**, containing the age UI, is available on the
existing internal testing track, and **10011 is deactivated**. No real-account
saved age journey or production-track rollout is established by that publication.
Deployment and acceptance evidence is recorded in
[the age-preferences deployment record](age-preferences-deployment-20261212.md).

The existing training reset was also verified from the live function definition:
it requires a verified account and explicit confirmation, deletes only that
account's training records, and runs before the membership check. The public,
seven-language explanation and navigation are now live. A browser read of
[the partial-deletion section](https://playviralquiz.com/account-deletion.html#training-data-deletion)
confirmed the instructions, ordinary sign-in and explicit confirmation, no active
Premium requirement, and retention of the account and subscription. Opening the
page or link does not perform a deletion. The final Data safety Preview showed
this link alongside the existing account-deletion URL, then was saved.

The iOS bundle no longer imports Android's encrypted-session and five-minute
presentation-cache paragraph. It retains the existing seven-language tab-session
description from `i18n-pages.js`. A targeted test executes the generated privacy
page's locale scripts in their actual order and verifies both HTML and plain-text
messages in all seven languages. That test first reproduced the incorrect
Android paragraph and then passed with the adaptation; the existing public
assets/custom-scheme packaging test also passed. This is local packaging
verification, not a new simulator or authenticated-device result.

## Signed 10012 and internal release evidence

The released **10012** build was signed using the existing upload
certificate and passed strict signature verification, as reported by the
integration owner. Its evidence is:

| Field | Verified value |
| --- | --- |
| Source main | `805e32806991d0f3d157b8fa8a7037f33065a040` |
| Version code | `10012` |
| Signed AAB SHA-256 | `b4cec57e2edcc7eb78a7d956b8f997e66f139c3ff8657b7e310d60502910f5c5` |
| Upload certificate SHA-256 | `51d921758b9e1be35e8b853f765664b856917e317a0aaf0947ccd633343a92fe` |
| Content preservation | All 478 non-signature archive entries remained byte-identical to the unsigned build |
| Play upload and internal publication | Complete; available to internal testers |
| Upload source AAB before/after SHA-256 | Both match the signed AAB digest above |

The certificate was matched to the 10011 baseline. No private key, password or
backup location is included here. The manual GitHub signing workflow was not
used in this round. Signing and ordinary-account QA do not establish Play
installation, cold-start recovery, post-refund restoration or real billing
acceptance; those still require their own observed evidence.

The user's earlier approval covered **10011**. The later explicit approval for
**10012 on the existing internal testing track** authorized the upload and
publication now recorded above. The previous documentation's awaiting-upload
state is historical. This action did not send Data safety changes for review,
enable production charging or publish to the production track.

After publication, the integration owner performed a fresh read-only check of
the **Google Play billing** controls:

| Control | Post-release value |
| --- | --- |
| `production_enabled` | `false` |
| `test_intake_enabled` | `false` |
| `test_access_enabled` | `false` |
| `worker_enabled` | `true` |
| `billing_tests_passed` | `false` |
| `device_tests_passed` | `false` |
| `reconciliation_ready` | `false` |

These are Google Play controls. Internal-track publication did not change them
or convert the ordinary-account QA result into Play billing/device acceptance.
