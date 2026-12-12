# Android development continuation — 11 December 2026

## Scope and current evidence

This continuation improves the Android purchase client and Google Play backend
and, after explicit owner approval, publishes version 10004 to the existing
internal test track. It does not activate native production or license-test
purchases or establish real billing acceptance. The owner created the
dedicated Cloud project during this continuation and completed the authenticated
RTDN transport resources, the 13-value Supabase configuration import and an
authenticated Google Play test notification. The owner's read-only Publisher
check subsequently passed for all three products and the voided-purchase list.
Maintenance gates are enabled and the owner confirmed the Scheduler job was
resumed. Two automatic scans passed their database health checks with advancing
cursor and completion timestamps, establishing scheduled recurrence. A real
license-test purchase remains pending.

At preparation time the deployed Google billing function was version 1, with all
12 TypeScript files matching main commit
`a0078493704f8d60b733666e473cb92328aae3db`. The reviewed catalog was already sealed
at `2026-12-11T13:55:12.424444Z`. Native production, test and worker switches were
OFF; purchase and notification tables and tester approvals were empty. The prior
temporary content-review grant had been revoked.

## Changes

- Keep purchase buttons reserved while a Play purchase is unresolved. Re-read
  authoritative server membership after purchase verification and restoration.
- Recover from a missed purchase callback after a completed activity pause/resume
  cycle, a focused app window and successful queries of both Play product types.
  An old response cannot clear a newer purchase attempt.
- Serialize restoration with purchase preparation and verification. The client
  never grants entitlement from a callback or local purchase record.
- Preserve the remaining paid period for valid user, system and developer
  cancellations. Expired, paused, on-hold, replaced and malformed receipts remain
  ineligible.
- Support post-expiry Play Store resubscription using Google's temporary prior
  account context, the durable owner mapping, an acknowledgment that restores the
  obfuscated account ID and a fresh provider read before reporting access.
- Add an optional dedicated Cloud Scheduler OIDC identity for reconciliation.
  It uses the fixed audience and exact Google identity and remains disabled by
  default. Existing server-key calls and all database release gates are retained.
- Add an explicit license-test purchase mode to the manual signed-build workflow.
  The default stays purchase-disabled. Builds pin their source, validate their
  compiled mode and record source, version and artifact hashes. No store upload
  is performed by this workflow.

## Local verification

On the integrated source, the Google billing behavioral suite passed **77 tests**
and the mobile/build workflow Python suite passed **19 tests**. The latter includes
**52 billing-controller cases**, **13 purchase-page cases**, full packaged web
assets and **18 extracted Java purchase-gate scenarios**. Google and database
transports are simulated in the backend behavioral suite. These results are not
a physical-device or Play payment test.

## Submitted source and completed CI

- Pull request: [#187](https://github.com/guguqi520/viralquiz-ai/pull/187)
- Source head: `daf63563f708131d36eddc00b0175bce3eba47e4`
- Merged main commit: `6502658c98d43d2abbd2b2801d4157a9823b21ce`
- Tested PR merge revision: `33cddc5546cd69f384fb02aeea5bacec506ca86f`
- [Backend CI](https://github.com/guguqi520/viralquiz-ai/actions/runs/48803224278):
  passed full Deno type checking, all 77 behavioral tests and the composed
  disposable PostgreSQL policy/reviewer/scheduler fixtures.
- [Android build](https://github.com/guguqi520/viralquiz-ai/actions/runs/48803224277):
  compiled the debug APK and unsigned release APK/AAB; actual manifest, compiled
  purchase mode and bundle checks passed.
- [Emulator CI](https://github.com/guguqi520/viralquiz-ai/actions/runs/48803224260):
  passed actual API 37 / Pixel 6 packaged-app and instrumentation checks for
  seven-language pages, public Skill Paths, sign-in gates and Back behavior.
  The runner collected 62 evidence files.

The build artifact is
`viralquiz-android-purchases-disabled-10000-33cddc5546cd69f384fb02aeea5bacec506ca86f`,
[artifact 16533235547](https://github.com/guguqi520/viralquiz-ai/actions/runs/48803224277/artifacts/16533235547).
Its GitHub ZIP digest is
`sha256:545612d1fe0e9c8fad593a03879f745342f736e1ea1bedc697ade8603e92a583`.
The emulator evidence artifact is
[16534090724](https://github.com/guguqi520/viralquiz-ai/actions/runs/48803224260/artifacts/16534090724),
with ZIP digest
`sha256:11f9834de286ddecb4a6f91cf437877bce74a8ca51fdb6c0b3f40f22c1b46c03`.

This is a development build with purchases disabled, not a signed upload
candidate. Its version code 10000 must not be reused for a newer Play upload.

## Backend deployment and live checks

`google-play-billing` version **2** was deployed ACTIVE at
`2026-12-11T14:32:48.543Z`. The existing gateway setting `verify_jwt=false` was
preserved because each route performs its own authentication. All 12 retrieved
TypeScript files match the tested source after deployment. No database schema,
secret value or release policy was changed by deployment.

| Live probe | Observed result |
| --- | --- |
| User context without a session | HTTP 401, `login_required` |
| Reconcile without an identity | HTTP 401, `server_only` |
| Reconcile from a browser origin | HTTP 400, `invalid_worker_request` |
| RTDN listener before configuration import | HTTP 503, `rtdn_not_configured` |

The post-deployment database read confirmed production/test/worker switches OFF,
the same reviewed catalog seal, and zero purchase, notification, tester and
test-access records. Device, billing and reconciliation approvals remain false.
These are live boundary checks, not Google purchase acceptance.

## Scheduler prerequisite and rollback

Two guarded attempts to install the old private pg_net/pg_cron prerequisite
failed and rolled back. The first rejected remaining API-role access; the second
failed inside additional ACL diagnostics. Post-checks confirmed neither extension,
schema nor enqueue helper remained installed. No scheduler job was created.
The installed billing/content function fingerprint remained
`7981301dcfe79bc60f54770e985a516d59f80cf63d160a553727a4b90184628f`.

Managed Supabase owns the pg_net PUBLIC grants and the project role cannot revoke
them. The private-queue requirement was preserved. The replacement connection is
documented in [Cloud Scheduler setup](google-play-cloud-scheduler-20261211.md).
The older extension/scheduler SQL files are historical fixtures and must not be
installed into this project.

## Cloud setup, Supabase import and authenticated RTDN test completed

The available browser returned HTTP 403 / “Site Unavailable” for the Google Cloud
project-creation page, including one reload. No login form was available in that browser. The agent did not create a
project, service account, credentials, RTDN subscription or Scheduler job there.

The owner then created the project in their own browser. A screenshot at 22:34
on 11 December 2026 (Australia/Perth), followed by the owner's explicit project-ID
reply, confirms `viralquiz-517414` and project number `638354274936`. The owner then ran the prepared Cloud Shell batch. The resulting screenshot
confirms all three APIs and dedicated service accounts; their exact identifiers
are recorded in [the updated setup runbook](google-play-cloud-setup-20261211.md).

After explicit owner approval, the Play API account was added to Google Play and
verified **Active**, with only ViralQuiz app/quality read, financial-data read and
order/subscription management. Production/test publishing, admin, and other app
permissions remained unselected. An initial automatic approval review blocked
submission because it referenced a prior incorrect checkbox state. A fresh full
permission-panel read confirmed the corrected values before the subsequent
submission succeeded. The incorrect publishing selection was never submitted.

The owner's later Cloud Shell screenshot confirms successful RTDN setup with
`RTDN_TRANSPORT_READY`. The topic is
`projects/viralquiz-517414/topics/viralquiz-play-rtdn`; the subscription is
`projects/viralquiz-517414/subscriptions/viralquiz-play-rtdn-push`. The push
identity is `viralquiz-rtdn-push@viralquiz-517414.iam.gserviceaccount.com`, subject
`115245012404501665509`. The endpoint and OIDC audience both equal
`https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/rtdn`.
The subscription uses wrapped messages, seven-day retention and no inactivity
expiry, and the setup verified the required resource-scoped IAM bindings.

That receipt records `playTopicConfiguredByThisScript=false`,
`testMessageSent=false` and `paymentEnabled=false`. It records the transport
setup only; the configuration import, Play topic registration and test action
were completed separately afterward.

The prepared [private configuration script](../tools/google_play_prepare_secrets.py)
was run by the owner. It creates at most one API credential plus independent
stable HMAC/AES values in an owner-only Cloud Shell directory, reusing validated
existing material on retries. It writes
`~/viralquiz-google-play-private/viralquiz-google-play-secrets.txt` with 13 names
and prints only a non-secret receipt; it performs no upload.

The owner bulk-pasted the private file into the Supabase Secrets **Name** field
and saved all 13 Google Play configurations at `2026-12-11T15:20:02Z`
(23:20:02 Australia/Perth). A read-only inspection checked names and SHA-256
digests: all ten non-secret identity/metadata and flag digests match the intended
values. The three private entries have stored digests; their values were not read.
The initial import set `GOOGLE_PLAY_RTDN_ENABLED=true`; production billing, test
mode and both reconciliation flags were false. The later maintenance activation
is recorded below. Preserve the private directory and
reuse its values on retries. Do not share or commit the file or keys. The
[setup runbook](google-play-cloud-setup-20261211.md#5-completed-private-preparation-supabase-import-and-rtdn-test)
records the completed import and recovery precautions.

An anonymous post-import RTDN probe returned HTTP 401,
`invalid_push_identity`. Play Console saved the exact topic
`projects/viralquiz-517414/topics/viralquiz-play-rtdn` and enabled the option
covering all subscription, voided-purchase and one-time-product notifications.
A test sent from Play produced this durable inbox record:

| Evidence | Observed value |
| --- | --- |
| Message ID | `23767981681135721` |
| Notification kind / status | `test` / `done` |
| Provider event time | `2026-12-11T15:23:33.319Z` |
| Received and finished time | `2026-12-11T15:23:36.156154Z` |
| Attempts | `0` |
| Encrypted envelope | Ciphertext present; key ID `play-v1` |

This proves authenticated notification ingestion and durable encrypted
persistence. It does not establish Android Publisher OAuth or purchase receipt
verification, a real payment, payment acknowledgment or entitlement access.
The test notification completed without scheduled worker processing.

The database read after the RTDN test found zero purchases and zero approved test
accounts. At that point, `enabled`, `test_enabled`, `worker_enabled` and
`reconciliation_ready` were `false`. The catalog seal was
`e598c4b71c3b2cfeacb0f50e30d3a69f23cdcc96d1521cba4ccf5dce51dc073e`.
The owner's later API-check screenshot confirms all three reviewed product options ACTIVE,
`voidedListReadable=true`, zero sampled voided purchases and no next page. This
establishes actual OAuth and those authorized reads, not purchase lifecycle tests.
Both the initial Scheduler preflight and a later `--prepare-paused` attempt
stopped at `BILLING_NOT_ENABLED`; neither created a job. After the owner linked
an account and the Billing page confirmed the project association, the next
attempt passed billing but stopped at `IAM_PERMISSION_CHECK_FAILED`, before job
creation or any IAM grant. At 00:03:26 on 12 December 2026 (Australia/Perth), the
owner's read-only diagnostic from SHA-256-verified commit `216250c4` returned
HTTP 403 / `SERVICE_DISABLED` for `cloudresourcemanager.googleapis.com`, stage
`PROJECT_PERMISSIONS`; no job creation was attempted. The remedy is now complete:
the owner's 00:06:47 screenshot confirms successful API enablement
and `SCHEDULER_PREPARED_PAUSED` from the unchanged pinned script. The fixed
`viralquiz-play-reconcile` job in `australia-southeast1` had the exact reviewed
email, subject, endpoint and audience, minute schedule and state `PAUSED` at
preparation.
No dispatch, additional IAM grant or payment-gate activation occurred.

The guarded maintenance SQL subsequently passed its function-hash, ACL and state
preconditions and changed only `worker_enabled` to `true`. Sanitized readback at
`2026-12-11T16:09:11.693417Z` confirmed production/test gates and approval evidence
false, the unchanged catalog, zero purchases/test accounts, and null scan cursor
and completion time. At `2026-12-11T16:09:52Z`, only the two reconciliation
environment flags were saved true; their SHA-256 digests match `true`, while the
other 11 digests remain unchanged. Billing and test-mode environment flags remain
false. At 00:10:52 on 12 December 2026 (Australia/Perth), a manual run while
`PAUSED` failed with `FAILED_PRECONDITION`: `Job.state must be ENABLED for RunJob`.
No dispatch occurred; readback at `2026-12-11T16:10:58Z` still showed null cursor
and completion. The corrected flow resumes the prepared job after maintenance
activation and then observes its first scheduled scan. The owner resumed the job
and confirmed success at 00:13:13: `Job has been resumed.` The CLI did
not print YAML state/schedule metadata. The first post-resume database read at
`2026-12-11T16:13:33Z`, before the next minute tick, still had null cursor and
completion, no error and no active lease. The first scheduled scan subsequently
passed: readback at `2026-12-11T16:14:43.897393Z` found cursor
`2026-12-11T16:13:33.585027Z`, completion `2026-12-11T16:14:04.597852Z` and
`maintenance_healthy=true`. There was no blocked scan, active scan/page/lease,
last error or backlog; page count was zero, with one completed test notification.
Orders, purchases, fences, history and test accounts remained zero. Worker is
true; production/test gates and approval flags remain false, with the same
catalog. A second automatic cycle was verified at `2026-12-11T16:15:47.089145Z`:
cursor advanced to `2026-12-11T16:14:35.283144Z`, completion advanced to
`2026-12-11T16:15:05.793786Z`, and `maintenance_healthy` remained true. There was
no blocked scan, active scan/page/lease, error or backlog; all zero-record counts
were unchanged. Production/test gates, release evidence and device/billing/
reconciliation approval flags remained false. This verifies scheduled recurrence;
it does not approve purchases. A delivery or scan failure requires pausing and
diagnosis, without repeated manual runs.

A subsequent backend readback found `google-play-billing` ACTIVE at version 3,
with `verify_jwt=false` and all 12 source files still matching the reviewed code.
The ordinary app QA account has no current or future reviewer grant, no native
purchase, and no Stripe, production Google, test Google or reviewer content
access. No test window has been opened. The owner has no Android phone and has
now confirmed Android Studio is installed. A persistent Play Store AVD has not
yet been verified and remains the next device prerequisite.

The remaining acceptance work includes installation of the approved signed build
through Play, a real Play license-test purchase,
restoration and expiry/renewal/refund lifecycle checks.
Public release follows those results; source and notification transport checks
cannot substitute for payment acceptance.

## Published internal release 10004

[Release 10004 evidence](android-internal-10004-20261211.md) records the successful
manual build from `6059c2d72beba15286ab09499eedac208c0dfd45`, reuse of the existing
upload identity, strict signature verification and owner-approved publication.
Google Play showed Active, Available to internal testers and Not reviewed for
release 4, with the existing one-person tester list unchanged. This replaces
10003 only on the internal test track; production purchasing remains closed.

## Primary references

- [Google subscription lifecycle](https://developer.android.com/google/play/billing/lifecycle/subscriptions)
- [Google subscription acknowledgment and restored account IDs](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptions/acknowledge)
- [Cloud Scheduler HTTP authentication](https://docs.cloud.google.com/scheduler/docs/http-target-auth)
- [Supabase managed pg_net privilege limitations](https://supabase.com/kb/troubleshooting/revoking-access-to-pg_net-objects-has-no-effect-0bbc16)
