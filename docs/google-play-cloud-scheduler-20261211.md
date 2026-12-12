# Google Play reconciliation through Cloud Scheduler OIDC

## Current status and reason for this connection

The confirmed project is `viralquiz-517414`, number `638354274936`. The existing
Scheduler identity is `viralquiz-reconcile@viralquiz-517414.iam.gserviceaccount.com`,
immutable subject `101589922537196803165`. The owner's screenshot at 00:06:47 on
12 December 2026 (Australia/Perth) confirms successful Cloud Resource Manager API
enablement and `SCHEDULER_PREPARED_PAUSED`. The exact fixed job in
`australia-southeast1` had the reviewed identity, endpoint and audience, minute
schedule and state `PAUSED` at that step. No dispatch or payment-gate change
occurred during preparation.
Maintenance was subsequently enabled: the database worker gate was verified true
at `2026-12-11T16:09:11.693417Z`, and both reconciliation environment flags were
saved true at `2026-12-11T16:09:52Z`. A manual run while paused was rejected
because `RunJob` requires state `ENABLED`, with no dispatch. The owner's 00:13:13
receipt then confirmed `Job has been resumed.` The CLI printed that success
message, without a YAML state/schedule readback. Two automatic scan cycles have
now been verified. The latest sanitized read at `2026-12-11T16:15:47.089145Z`
confirmed cursor advancement to `2026-12-11T16:14:35.283144Z`, completion
advancement to `2026-12-11T16:15:05.793786Z` and `maintenance_healthy=true`, with
no error or backlog. Worker remains true; production/test gates, release evidence
and device/billing/reconciliation approval flags remain false. This establishes
scheduled recurrence without opening purchase access.

Earlier preparation stopped first at `BILLING_NOT_ENABLED`, resolved by the
owner's billing association, then at `IAM_PERMISSION_CHECK_FAILED`. The
00:03:26 read-only diagnostic from verified commit `216250c4` identified HTTP 403
/ `SERVICE_DISABLED` for `cloudresourcemanager.googleapis.com` at
`PROJECT_PERMISSIONS`, before job creation. Explicit API enablement resolved that
blocker; no additional IAM-role binding was granted.
The agent's Cloud browser returns HTTP 403, so the prepared Cloud-side steps run
in the owner's existing Cloud Shell.

Authenticated RTDN transport has passed independently: Play test message
`23767981681135721`, event time `2026-12-11T15:23:33.319Z`, reached the durable
inbox and finished at `2026-12-11T15:23:36.156154Z` as `kind=test`, `status=done`,
with an encrypted `play-v1` envelope. At that check there were zero purchases,
zero test accounts, and all native database release gates were false. This proves
notification delivery; it does not prove Scheduler execution or purchase behavior.

The earlier pg_cron/pg_net prerequisite failed its effective-ACL guard and rolled
back. Read-only checks confirmed the extensions, their schemas and the enqueue
helper are absent, with existing function/ACL fingerprints unchanged. Do not
retry that candidate or remove its privacy checks. Supabase documents that the
managed pg_net grants belong to `supabase_admin`, beyond tenant `postgres` control.

Cloud Scheduler instead sends a short-lived Google-signed OIDC token. It sends no
Supabase server key and needs no database HTTP queue or schema migration.

## Three separate Google identities

| Identity | Immutable subject | Purpose |
| --- | --- | --- |
| `viralquiz-play-api` | `107864370381016665719` | Server receipt/API reads; existing app-scoped Play permissions |
| `viralquiz-rtdn-push` | `115245012404501665509` | Authenticated Pub/Sub delivery to `/rtdn` |
| `viralquiz-reconcile` | `101589922537196803165` | Authenticated Scheduler delivery to `/reconcile` |

All three are in `viralquiz-517414.iam.gserviceaccount.com`. The Scheduler identity
needs no Play order-management access or downloaded key. It is distinct from the
Google-managed service agent
`service-638354274936@gcp-sa-cloudscheduler.iam.gserviceaccount.com`.

## 1. Check the existing Play API credential with read-only calls

The owner ran the reviewed
[google_play_check_api.py](../tools/google_play_check_api.py) in the existing
Cloud Shell. The screenshot confirms all three reviewed options ACTIVE,
`voidedListReadable=true`, `voidedSampleCount=0` and `voidedHasMore=false`.
This verifies actual OAuth and the four authorized reads. The command is retained
for a deliberate recheck when needed:

```bash
python3 tools/google_play_check_api.py
```

It reads the existing owner-only
`~/viralquiz-google-play-private/google-play-service-account.json`; it creates no
key and does not switch the active gcloud account. The owner's Python environment
must already contain the official `google-auth` and `requests` packages. Missing
dependencies stop the check; the script does not install packages automatically.

The script pins the project, API account email/subject, package
`com.playviralquiz.mobile`, Google OAuth token endpoint and API host. It obtains
an access token in memory and makes these four Android Publisher GET requests:

| Read | Required reviewed result |
| --- | --- |
| Monthly subscription | `general_premium_monthly_google`, active auto-renewing base plan `monthly`, period `P1M` |
| Annual subscription | `general_premium_annual_google`, active auto-renewing base plan `annual`, period `P1Y` |
| One-time product | `general_pass_3d_google`, active buy option `three-day` |
| Voided purchases | One sample page from the valid last-30-day window; `type=1`, quantity-based partial refunds included |

The only output is sanitized catalog metadata, timestamps and a count/pagination
boolean. No key, access token, order ID, purchase token or raw provider error is
printed. The result is a credential-and-catalog readiness check. An inactive or
mismatched product stops it before subsequent reads. Even a complete pass does
not prove full voided-history reconciliation, regional availability, pricing,
purchase acknowledgment, restore, refund handling or membership access.

## 2. Inspect Scheduler prerequisites without changing them

Run the reviewed
[google_play_prepare_scheduler.py](../tools/google_play_prepare_scheduler.py):

```bash
python3 tools/google_play_prepare_scheduler.py
```

The default mode is read-only. It verifies the exact active project ID/number,
existing enabled Cloud Billing association and Scheduler account email/subject.
It then reports Scheduler API/job metadata. A billing-disabled, unauthorized,
malformed or conflicting result stops preparation. No billing account is linked,
upgraded or selected by this script.

The owner completed the read-only diagnostic mode from pinned commit `216250c4`:

```bash
python3 tools/google_play_prepare_scheduler.py --diagnose-permissions
```

The verified script SHA-256 was
`d45143462912dbcee7d055e813be9ceb3a29d8fefc6907f073292219c92c5f68`.
The result was HTTP 403 / `SERVICE_DISABLED` for
`cloudresourcemanager.googleapis.com` at `PROJECT_PERMISSIONS`, before any
job-creation attempt.

This reports the failing stage (`PROJECT_PERMISSIONS` or
`SCHEDULER_ACCOUNT_ACT_AS`), HTTP status, and only allowlisted Google ErrorInfo
reason/service values. Unknown details remain `UNKNOWN`; raw errors, URLs,
consumer metadata and tokens are suppressed. A successful HTTP response that
lacks a required permission still fails closed and lists only the expected
missing permission names. The mode enables no API, grants no role and creates no
job. A pre-creation failure now explicitly says creation was not attempted; it
does not suggest pausing a job that this run never tried to create.

The observed blocker was the disabled Cloud Resource Manager API. The fixed
`X-Goog-User-Project` header requires the called API
to be enabled and the caller to have `serviceusage.services.use` on this project.
The script does not silently enable Resource Manager, IAM or Service Usage APIs.

The owner completed the remedy by enabling that API explicitly and rerunning
the same pinned script in preparation mode:

```bash
gcloud services enable cloudresourcemanager.googleapis.com --project=viralquiz-517414 --quiet
python3 tools/google_play_prepare_scheduler.py --prepare-paused
```

The 00:06:47 screenshot confirms the enable operation succeeded and the script
returned `SCHEDULER_PREPARED_PAUSED`. These steps added no IAM-role binding and
did not activate a Supabase or database gate.

Cloud Scheduler counts paused jobs. Its published price is USD 0.10 per job per
31 days, with three free jobs per billing account. The shared account allowance
has not been established by the project billing check. Review that small job
charge/free allowance before running the mutation mode. Any new billing-account
association remains a separate owner decision. Other transport and API usage
follows the corresponding service pricing.

## 3. Prepared job confirmed paused

The owner completed this command after reviewing billing and the job cost. It
is retained for a deliberate recheck or recovery of the same configuration:

```bash
python3 tools/google_play_prepare_scheduler.py --prepare-paused
```

This may enable only `cloudscheduler.googleapis.com` when absent. It checks the
caller's job create/get/list/pause/update permissions, `serviceusage.services.use`
for the fixed quota project, and `iam.serviceAccounts.actAs` on the dedicated
Scheduler identity. It also verifies Google's normal
`roles/cloudscheduler.serviceAgent` grant. Missing IAM permissions cause a stop;
the script adds no IAM roles and does not create or replace service accounts.

The owner receipt confirms this pinned job configuration:

| Field | Value |
| --- | --- |
| Project | `viralquiz-517414` / `638354274936` |
| Region | `australia-southeast1` |
| Job | `viralquiz-play-reconcile` |
| OIDC identity | `viralquiz-reconcile@viralquiz-517414.iam.gserviceaccount.com` / `101589922537196803165` |
| Endpoint and audience | `https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/reconcile` |
| Method and body | `POST`, `{"action":"run"}` |
| Content type | `application/json` |
| Final schedule/time zone | `* * * * *`, `Etc/UTC` |
| Deadline | 120 seconds |
| Retry count/duration | 0 / 0 seconds |
| Final state | `PAUSED` |

Google's create command has no create-paused option, and the API `state` is output
only. **Do not create an every-minute enabled job and then try to pause it.** The
script first schedules a bootstrap date 30 days ahead, immediately pauses the
job, reads back `PAUSED`, and only then updates it to every minute. Google
documents that editing a paused job keeps it paused until explicitly resumed.

The script reads before creating. It reuses an exact existing paused job or safely
recovers its own interrupted future bootstrap. An unexpected enabled job, changed
target, wrong identity, extra credential/custom header or conflicting schedule
stops processing. HTTP target headers permit only the reviewed content type and
documented computed values: exact `Google-Cloud-Scheduler` User-Agent, endpoint
Host and body byte length when present. App Engine User-Agent variants do not
apply to this HTTP target. No `apikey` or copied Bearer credential belongs in a
job; Google mints its OIDC token at dispatch.

Creation and pausing are not atomic. If the process stops after creation, a job
can remain enabled with its future bootstrap date. Preserve it and rerun the same
script, or pause the exact job:

```bash
gcloud scheduler jobs pause viralquiz-play-reconcile \
  --project=viralquiz-517414 --location=australia-southeast1
```

Do not edit the job concurrently with the script. A successful
`SCHEDULER_PREPARED_PAUSED` receipt proves the read-back configuration and paused
state, not execution. No setup mode calls `jobs run`, `jobs resume`, Supabase or
any payment API. The source review includes 25 offline safety checks with mocked
Cloud responses and unusable local credential fixtures; these are not live evidence.

## 4. Maintenance enabled; scheduled recurrence verified

The guarded activation SQL, SHA-256
`3357c720a83a824008596ac9beedeca90a7712b2148df5d0b50d85aa55673db5`, passed its
embedded function-hash, ACL and state preconditions and changed only
`release_policy.worker_enabled` to `true`. The sanitized database read at
`2026-12-11T16:09:11.693417Z` confirmed worker enabled, production/test gates and
approval evidence false, the unchanged catalog seal, zero purchases and zero
test accounts. Both scan cursor and completion time were null.

At `2026-12-11T16:09:52Z`, the Supabase UI updated only
`GOOGLE_PLAY_RECONCILIATION_OIDC_ENABLED` and
`GOOGLE_PLAY_RECONCILIATION_ENABLED` to `true`. Their read-back digest is
`b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b`.
The other 11 configuration digests are unchanged; billing and test-mode
environment flags remain false. The confirmed maintenance configuration is:

| Gate | Maintenance setting |
| --- | --- |
| `GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_EMAIL` | Exact dedicated email above |
| `GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_SUBJECT` | `101589922537196803165` |
| `GOOGLE_PLAY_RECONCILIATION_OIDC_ENABLED` | Exact `true` |
| `GOOGLE_PLAY_RECONCILIATION_ENABLED` | Exact `true` |
| Database `release_policy.worker_enabled` | `true` |

Keep `GOOGLE_PLAY_BILLING_ENABLED=false`, `GOOGLE_PLAY_TEST_MODE=false`, database
production `enabled=false` and `test_enabled=false`. The paused preparation script
does not set any of these values. A later licensed purchase run needs its separate
bounded tester/build approval.

The handler verifies Google's signature, key, issuer, full audience, exact email,
verified-email claim, numeric subject, optional authorized party and time bounds.
The Scheduler email and subject must both differ from RTDN's. Requests containing
an `apikey` use only the existing manual server-key branch; an invalid key never
falls back to OIDC. ID tokens are reusable within their allowed lifetime; receipt
leases and idempotence remain necessary.

At 00:10:52 on 12 December 2026 (Australia/Perth), the attempted `jobs run` while
paused returned `FAILED_PRECONDITION`: `Job.state must be ENABLED for RunJob`.
It dispatched no request, and database readback at `2026-12-11T16:10:58Z` still
showed null cursor and completion. The earlier paused-run instruction was
incorrect and is superseded by this flow: prepare paused, verify and activate
backend maintenance, resume, then observe the first scheduled scan.

After maintenance-gate verification, the owner executed the following resume.
The 00:13:13 screenshot confirms `Job has been resumed.`; the CLI emitted only
that success message. The command was:

```bash
gcloud scheduler jobs resume viralquiz-play-reconcile \
  --project=viralquiz-517414 --location=australia-southeast1
```

The initial read at `2026-12-11T16:13:33Z` preceded the next minute tick and had
null cursor/completion without an error or active lease. The first completed
scheduled scan was then verified by sanitized SQL:

| Evidence | First verified cycle | Second automatic cycle |
| --- | --- | --- |
| Checked at | `2026-12-11T16:14:43.897393Z` | `2026-12-11T16:15:47.089145Z` |
| `cursor_until` | `2026-12-11T16:13:33.585027Z` | `2026-12-11T16:14:35.283144Z` |
| `last_completed_at` | `2026-12-11T16:14:04.597852Z` | `2026-12-11T16:15:05.793786Z` |
| `maintenance_healthy` | `true` | `true` |
| Blocked / active scan / active page / active lease | All false | All false |
| Page count / last error | `0` (no active pagination) / null | `0` / null |
| Orders / purchases / fences / history / test accounts or approvals | All zero | All zero |
| Notification inbox | One completed test notification; no backlog | No backlog |
| Release state | Worker true; production/test and approval flags false; catalog unchanged | Same; release evidence and device/billing/reconciliation approval flags remain false |

Both cursor and completion advanced on the second automatic cycle, establishing
scheduled recurrence. No release-approval flag was set by this verification.
The health requirement remains completion and cursor within five minutes, no
blocked history gap and no queued/processing notification older than five
minutes. If delivery or scanning fails, pause the exact job and diagnose the
failure; do not issue repeated manual runs:

```bash
gcloud scheduler jobs pause viralquiz-play-reconcile \
  --project=viralquiz-517414 --location=australia-southeast1
```

The one-minute interval gives margin within the backend's strict five-minute
freshness window. With retries disabled, subsequent scheduled ticks still occur.
Monitor backlog, scan failures and cursor freshness before any purchase test.
Never log ID tokens, decrypted envelopes, receipts or server keys. Pausing a live
maintenance job later can make native entitlement checks stale after that window.

## Primary references

- [Supabase pg_net grant ownership](https://supabase.com/kb/troubleshooting/revoking-access-to-pg_net-objects-has-no-effect-0bbc16)
- [Project billing status](https://docs.cloud.google.com/sdk/gcloud/reference/billing/projects/describe)
- [Cloud Scheduler HTTP authentication](https://docs.cloud.google.com/scheduler/docs/http-target-auth)
- [Create HTTP job](https://docs.cloud.google.com/sdk/gcloud/reference/scheduler/jobs/create/http)
- [Update HTTP job](https://docs.cloud.google.com/sdk/gcloud/reference/scheduler/jobs/update/http)
- [Run a job](https://docs.cloud.google.com/sdk/gcloud/reference/scheduler/jobs/run)
- [Pause a job](https://docs.cloud.google.com/sdk/gcloud/reference/scheduler/jobs/pause)
- [Editing preserves pause](https://docs.cloud.google.com/scheduler/docs/creating#pause_a_job)
- [Job state and HTTP headers](https://docs.cloud.google.com/scheduler/docs/reference/rest/v1/projects.locations.jobs)
- [Cloud Scheduler pricing](https://cloud.google.com/scheduler/pricing)
- [Owner access-token quota project](https://docs.cloud.google.com/sdk/gcloud/reference/auth/print-access-token)
- [Google structured error contract](https://google.aip.dev/193)
- [Google infrastructure error reasons](https://github.com/googleapis/googleapis/blob/master/google/api/error_reason.proto)
- [Quota-project troubleshooting](https://docs.cloud.google.com/docs/authentication/troubleshoot-adc)
- [Subscription catalog read](https://developers.google.com/android-publisher/api-ref/rest/v3/monetization.subscriptions/get)
- [One-time catalog read](https://developers.google.com/android-publisher/api-ref/rest/v3/monetization.onetimeproducts/get)
- [Voided-purchases read and query fields](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.voidedpurchases/list)
- [Official Python service-account authentication](https://google-auth.readthedocs.io/en/latest/reference/google.oauth2.service_account.html)
