# Account and privacy acceptance for Android launch

Updated on 12 December 2026 after the strict Android acceptance retry and
isolated live website profile/request checks. This document distinguishes
isolated contracts,
the ordinary-account Android workflow, and destructive disposable-account
acceptance. Adding a test to source does not mean its device run passed.

The later, separately approved disposable-account fulfillment is now complete:
nonempty synthetic training reset, exact permanent account deletion, original
protected-session denial, delivered completion notice and normal queue completion.
See [the live fulfillment record](account-deletion-fulfillment-20261212.md).
Earlier pending/zero-row snapshots below remain historical evidence, not the
current status of that fixture. The Android acceptance scope is unchanged.

## What the normal-account workflow now checks

Run **Android normal-account acceptance (manual)** on `main`, using the existing
protected `android-qa` environment and its dedicated ordinary account.
`require_premium=false` expects the real server to deny protected training;
`require_premium=true` requires an already entitled account and performs the
existing English/Chinese training rounds. Neither mode purchases a plan or
grants access. Ordinary free play still creates its normal gameplay analytics;
Premium training mode still saves its explicitly selected practice rounds.

The added account controls do not save age or consent, clear training records,
request account deletion, send email, or change the account's payment state.

| Stage | Actual check | Public evidence boundary |
| --- | --- | --- |
| Login and play | Normal password form, fresh confirmed ordinary Auth user, free five-question round, requested server membership result | No email, password, token, account UUID, user response, or raw JUnit output is exported |
| Process restart | First test writes only an app-private email/mode/receipt/process checkpoint; runner force-stops the app; second test requires a different process ID | `cold_start` reports boolean results only; the checkpoint is consumed and deleted |
| Session restoration | New process obtains its session through the shipped encrypted credential store and verifies the same ordinary account through Auth | No token injection, copied session, or entitlement shortcut |
| Age and email preferences | Real `profile_get` matches UI; unsaved teen/unknown choices disable marketing; returning to adult does not check it; reloading restores the exact original profile response | `account_controls` reports checks and zero age/marketing writes, never the user's age or consent values |
| Manual restore control | Normal Refresh status control completes; a new protected server membership read agrees with native presentation and badge state | `manual_restore` explicitly says Play receipt restoration was not tested |
| Training clear control | Real signed-in page opens the explicit confirmation, then selects Cancel | Zero `reset` requests; no record erasure is claimed |
| Sign-out | Normal account UI signs out and native member presentation becomes signed out | Success receipt is written only after this step |

The two instrumentation selections are
`normalLoginFreeRoundAndMembershipRead` and `coldStartAndRestoreRead`. They are
separate Gradle invocations with `leaveApksInstalledAfterRun=true`; no app-data
clear occurs between them. The app's private checkpoint carries no token or
password. A test failure cannot turn a partial first phase into success.

The read-only control checks install narrow temporary network guards: any
unexpected age/consent save or training reset is blocked and causes failure.
Auth and profile/membership reads still reach the real service. The guard is
removed after the check; the runner always force-stops and clears the test app
on exit. Screenshots are restricted to existing non-identity game pages.

The curator requires one correct JUnit result per phase plus the exact final
receipt. Missing, stale, duplicate, skipped or failed phases; unexpected private
fields; nonzero mutation counters; and unsupported purchase-restoration claims
prevent image publication. Only fixed source-defined failure tags are exported.

## Local validation and device-run status

The following are executable isolated checks, with synthetic identities and no
network mutation. The workflow runs the client/transport contracts before
launching the emulator; the separate player-analytics pipeline owns PostgreSQL
and Deno permission checks.

```sh
python -m unittest discover -s tests -p 'test_mobile_authenticated_*.py' -v
node --test tests/member_age_client_test.cjs tests/native_login_runtime_test.cjs tests/native_session_runtime_test.cjs
node tests/training_ui_test.cjs
node tests/training_api_test.cjs
node tests/account_deletion_client_test.cjs
node tests/run_account_deletion_edge_tests.mjs
bash -n mobile/run_android_authenticated.sh
```

The added contracts exercise unsaved profile reload, a synthetic
adult/teen/adult save sequence with marketing always false, training clear
confirmation/cancellation, duplicate confirmation, expired-membership reset,
anonymous rejection and failure handling. Existing database fixtures verify
that reset affects only the caller's learning records, preserves other users
and content, and remains available after entitlement expiry:
`tests/premium_training_db_fixture.sql` and
`tests/premium_training_units_db_fixture.sql`.

The integrated two-process test has now passed with `require_premium=true`:
[run 48982225890, attempt 2, job 150664136600](https://github.com/guguqi520/viralquiz-ai/actions/runs/48982225890/job/150664136600),
using source `a152b92a4d9d10c5223c09115e3946d5009815b8`. All 18 job steps
completed successfully. The curated aggregate JUnit reports no failures,
errors or skipped tests; the receipt confirms normal ordinary-account login,
five free questions, real Premium access, English/Chinese training, a different
process after restart, stored-session restoration, matching membership
presentation, a fresh read after manual status refresh, unsaved profile checks,
training-clear cancellation and normal UI sign-out.

The new artifact is `16620359920`, created at `2026-12-12T14:23:32Z`, with ZIP
SHA-256 `dea2402d0e8253cdea1a88a702e82f4e79476ab79bd12d2cf122882a161ace77`.
The first attempt's `VQ_QA_COLD_MEMBER_UNAVAILABLE` failure remains historical
evidence. The retry followed the deployed Premium category-query optimization;
it did not relax the required membership assertion or change entitlement.

This is Android emulator debug instrumentation. Its receipt still records
zero age/marketing writes and zero training-reset requests, and explicitly
does not claim a Play-installed signed build, a real Play receipt, purchase,
refund, renewal or restoration of a paid subscription. Separately, the owner
reported that the installed 10013 build's layout, reopening and Restore worked
normally. That device report does not change the emulator receipt's scope or
establish live profile mutation or erasure. The separate website fixture below
now supplies age-persistence and reversible deletion-intake evidence; it does
not change the debug receipt's zero-write results.

## Isolated live fixture required for mutation acceptance

The ordinary QA/owner account is not a disposable fixture. Restoring an age band
after a test does not undo declaration timestamps or audit history; restoring
training after a reset is not supported. Do not mutate either on that account.

Use one newly controlled, confirmed ordinary account with a private explicit
UUID allowlist, no editor/admin role, no real purchase or billing history, and
no genuine user records. Keep its secret only in an approved private test
environment, outside Git, logs and shared evidence. The project owner has
authorized test work; the safeguard is verified account isolation, not repeated
generic permission prompts. Do not grant an editor role to a fixture.

For age persistence, save `18_or_over`, `13_17`, then `18_or_over` through the
ordinary profile flow; each preference save must explicitly retain
`marketing_opt_in=false`. Read back the correct band, declaration timestamp,
policy version and false consent after each save. Do not create a marketing
subscription. No date of birth, identity document or actual age verification is
part of this feature. A separate synthetic contract covers blocking a forged
minor opt-in without making a real marketing enrollment.

For actual training erasure, create only clearly identified fixture training
data through an already approved test path. A free fixture can test clearing
an empty account but cannot prove that existing rows were erased. Creating
nonempty rows may require a separately controlled entitled fixture or an
approved test-data setup; do not bypass production access rules. Record
before/after counts for this UUID only, confirm the UI's exact
`RESET_MY_TRAINING` action once, and prove other fixture accounts, the public
content bank, Auth identity and membership state remain intact. Do not restore
real history by inserting guessed rows.

### Historical website profile/intake phase on 12 December 2026

This section records the earlier account-present phase. The subsequent completed
reset, deletion and notice delivery are already documented in the
[live fulfillment record](account-deletion-fulfillment-20261212.md).

The earlier unconfirmed-account, zero-profile and Gmail `UNAUTHORIZED` checks
remain historical pre-login evidence. The Gmail connection was subsequently
verified, and the new message for the exact controlled alias was read in INBOX.
The owner separately authorized use of that OTP. The fixture then signed in
through the ordinary product email-code flow; no session or entitlement was
injected. The exact-account read-backs at that phase showed one email-confirmed,
nonanonymous ordinary Auth account, without editor/admin privileges, reviewer
assignment, purchases, Play test assignments or shared entitlement.

The curated record is `ViralQuiz_Account_Live_Acceptance_20261212.json`.
It combines real website actions with backend queries restricted to the exact
allowlisted fixture. Profile and request observations ran from 15:24:44 to
15:26:28 UTC (23:24:44 to 23:26:28, UTC+8). It excludes email,
account/request UUIDs, OTPs, credentials and tokens. Its age bands are synthetic
fixture declarations, not independently verified age.

The saved age sequence was `18_or_over` -> `13_17` -> `18_or_over`, followed by
a reload. Each change advanced `age_declared_at`; the final adult declaration
at `2026-12-12T15:25:04.332498Z` remained unchanged after reload. The age-policy
version stayed `2026-12-12`. The teen response was marketing-ineligible and its
checkbox disabled and unchecked; returning to adult restored eligibility
without selecting marketing. Session restoration after reload also passed.

Every stage retained `marketing_opt_in=false`, `marketing_opt_in_at=null` and
zero opted-in history entries. After the preference save there was one
`player-preferences` false history entry, not zero total consent history;
`marketing_withdrawn_at` and `marketing_age_paused_at` remained null. This proves
age persistence and continued non-enrollment, not actual marketing subscription,
withdrawal from a subscription, or account-switch acceptance.

The same ordinary account submitted a deletion request and then withdrew it
through the product UI. The actual receipt states were **`requested` ->
`cancelled`**. The curated identity-preservation check passed; the original
`requested_at=2026-12-12T15:25:46.927829Z` and
`target_by=2027-01-11T15:25:46.927829Z` were unchanged, exactly 30 days apart.
Cancellation recorded `closed_at=2026-12-12T15:26:04.733636Z`. Open requests fell
from one to zero, while the single receipt remained and its event count rose
from one to two. Auth and the profile remained present; both cleanup and
notification confirmations were false. This is successful intake/withdrawal,
not account erasure, processing completion or notice delivery.

At the request/cancellation snapshots, gameplay and training counts were zero.
Later, the normal free daily challenge was completed with five answered
questions, score five and no timeout. The `15:28:42.569894 UTC` read-back showed
one real gameplay round; training remained empty and no purchase or entitlement
grant was created. This prepares actual account-linked data for later separately
authorized deletion acceptance; it is neither an Android rerun nor evidence of
erasure. Keep the earlier zero counts attached to their original snapshots.

At the end of this earlier phase, nonempty training erasure, permanent account
erasure and completion-notice delivery had not yet been performed. The later
[live fulfillment record](account-deletion-fulfillment-20261212.md) documents
their completion on the same isolated fixture. The owner and original
purchase-test accounts were outside that deletion scope.

## Deletion request: deployment is established; fulfillment is separate

The tracked deployment record in
`mobile/store-listing/data-safety-draft.json` records migration
`20261211084240_account_deletion_request_v1` and ACTIVE Edge version 1 observed
on 11 December 2026. This replaces the stale claim that the endpoint is only
an undeployed design. It does not establish operational erasure or delivery
of a completion notice. The public deletion page and authenticated request
gateway are intake, status and a restricted manual queue.

The existing isolated SQL fixture checks fresh operator authorization,
ownership, request idempotence, fixed 30-day target, cancellation, preserved
Auth identity at `admin_start`, refusal to complete before Auth deletion,
completion acknowledgments, null account references and retention cleanup.
It deletes synthetic Auth rows only inside its disposable database. The
optional local runner `tests/run_account_deletion_sql_tests.mjs` uses an
in-memory PGlite engine and does not connect to Supabase.

Complete a live fixture deletion in this order:

1. Verify the exact disposable Auth UUID against the private allowlist and
   inspect only its relevant relationships and billing state. Record no
   owner or unrelated account details. Capture any required test notification
   destination through the approved private process before deleting Auth.
2. Use that account's ordinary deletion page, check the explicit confirmation
   and submit. Read `requested`, receipt identity and target date; retry must
   preserve them. A cancellation check can occur before the final submission
   and must preserve the account.
3. An existing authorized operator reads the queue and selects only that
   receipt. Mark it `processing`. Verify the Auth row still exists: this
   transition is not erasure. Do not elevate the fixture's privileges.
4. Through the separately authorized account administration path, remove the
   exact fixture Auth account and account-associated data. Check profiles,
   consent/gameplay, training sessions/answers/review queues and rate records.
   Review retained billing/security/deletion audit records explicitly; not all
   relations cascade. Do not use an unrestricted table delete or a broad
   user-selection query. Subscription renewal is a separate provider action;
   the required fixture has none.
5. Verify Auth absence, failed normal authenticated access, removal of the
   selected fixture's applicable rows and survival of unrelated fixture rows.
   The minimal deletion receipt must have a null account reference. Record
   only sanitized counts/results in shared evidence.
6. Deliver a completion notice only through an explicitly authorized test
   channel to the controlled fixture recipient. No permission to email other
   people is implied. A console checkbox or synthetic test is not evidence
   that a notice was sent or delivered. If that channel is unavailable, leave
   notification acceptance and the request's completion transition pending.
7. Mark `admin_complete` only after actual cleanup and actual notification
   are both confirmed. Read back `completed`. Do not attest notification
   merely to satisfy the gateway. This transition cannot restore account
   access and does not cancel external subscriptions.

The product's target is normally 30 days from submission, not an automatic job
or deadline extension on retry. Completed/withdrawn receipts become eligible
for cleanup after 90 days; up to 50 are removed on an accepted gateway call.
There is no independent scheduled purge or promise of exact-day deletion.

**Current acceptance boundary:** the earlier profile/intake checks and the later
nonempty synthetic training reset, exact account/data erasure, original protected
session rejection, delivered completion notice and normal operator completion
have passed on the isolated fixture; see the
[live fulfillment record](account-deletion-fulfillment-20261212.md). This was a
website/product and server check, not an Android device rerun or an independent
refresh-token replay. Actual marketing opt-in/withdrawal and account-switch
acceptance remain outside this record. Historical Data safety `tested_here`
flags retain their original reviewer scope; the later fulfillment evidence is
linked separately. These checks do not establish production readiness.

Google Play's account-deletion guidance requires an in-app path and functioning
web resource for apps with account creation, includes account-associated data,
and permits clearly disclosed legitimate retention. It does not certify this
specific implementation or turn a queued request into a completed deletion:
<https://support.google.com/googleplay/android-developer/answer/13327111?hl=en>
(reviewed 12 December 2026). See the endpoint's
`supabase/functions/account-deletion-request/README.md` for the existing
operator process and cross-platform guidance.
