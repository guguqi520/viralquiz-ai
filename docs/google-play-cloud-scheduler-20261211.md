# Google Play reconciliation through Cloud Scheduler OIDC

## Status and reason for this connection

This is the prepared replacement for the database HTTP scheduler. The owner
created project `viralquiz-517414` (number `638354274936`) in their browser on
11 December 2026. The dedicated scheduler account is verified as
`viralquiz-reconcile@viralquiz-517414.iam.gserviceaccount.com`, numeric subject
`101589922537196803165`. No Scheduler job is yet verified. The agent
browser returned HTTP 403 on project creation. Source tests are not delivery or
payment evidence.

The earlier pg_cron/pg_net prerequisite could not close its effective ACLs on
the managed Supabase database. Its transaction guard aborted installation.
Subsequent read-only checks confirmed `pg_cron`, `pg_net`, their schemas and the
enqueue helper are absent; native, Stripe and content function definitions and
ACLs retain the same fingerprint. Do not retry that candidate or remove its
privacy checks. Supabase documents that pg_net's grants belong to
`supabase_admin` and cannot be revoked by the project's `postgres` role.

The replacement uses a Google-signed, short-lived OIDC ID token from a dedicated
Scheduler identity. It sends no Supabase server key and requires no database
HTTP queue or new database migration. RTDN remains a separate Pub/Sub path.

## Three separate Google identities

| Identity | Scope |
| --- | --- |
| `viralquiz-play-api` | Server receipt verification; the existing app-scoped Play billing permissions |
| `viralquiz-rtdn-push` | Authenticated Pub/Sub delivery to `/rtdn` |
| `viralquiz-reconcile` | Authenticated Scheduler delivery only to `/reconcile` |

Use the actual project ID and immutable `uniqueId` values. The scheduler's
email and subject must both differ from the RTDN identity. The scheduler
identity needs no Play order-management permission and no downloaded key.
It is not the Google-managed Cloud Scheduler service agent.

## Prepare the identity after creating the dedicated project

First complete the project/API/RTDN resources in
[the Cloud setup runbook](google-play-cloud-setup-20261211.md). In the same Cloud
Shell, inspect the selected project and billing account before enabling another
service. A new billing-account association or paid-service commitment is a
separate owner decision; none was performed here.

Cloud Scheduler's published price is USD 0.10 per job per 31 days, with three
free jobs per billing account. Free usage is shared across projects, and paused
jobs still count. The account's remaining allowance has not been verified.
Other Cloud API/transport usage follows its own pricing.

The following commands prepare the approved project only; they do not create
or execute a schedule:

```bash
set -euo pipefail
: "${VQ_PROJECT_ID:?Use the already-created ViralQuiz project ID}"
gcloud projects describe "$VQ_PROJECT_ID" \
  --format='yaml(projectId,projectNumber,name,lifecycleState)'

gcloud services enable cloudscheduler.googleapis.com --project="$VQ_PROJECT_ID"
# The main bootstrap prepares viralquiz-reconcile. Inspect that identity;
# do not create a duplicate or silently replace it.

VQ_SCHEDULER_SA="viralquiz-reconcile@${VQ_PROJECT_ID}.iam.gserviceaccount.com"
VQ_RECONCILE_URL='https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/reconcile'
export VQ_SCHEDULER_SA VQ_RECONCILE_URL
gcloud iam service-accounts describe "$VQ_SCHEDULER_SA" \
  --project="$VQ_PROJECT_ID" --format='yaml(email,uniqueId,disabled)'
```

An already-existing account requires inspection before reuse. The job creator
needs `iam.serviceAccounts.actAs` for this identity. Preserve the normal Cloud
Scheduler Service Agent role on Google's service agent; do not grant project
Owner/Editor or reuse a broad human identity to resolve an IAM error.

## Configure the server using the actual identity

Use the existing secure Edge configuration interface. These values are
metadata/switches, not private keys:

| Variable | Value |
| --- | --- |
| `GOOGLE_PLAY_RECONCILIATION_OIDC_ENABLED` | Exact `true`, only after the actual identity is reviewed |
| `GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_EMAIL` | Actual `viralquiz-reconcile@PROJECT.iam.gserviceaccount.com` |
| `GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_SUBJECT` | Actual numeric service-account `uniqueId` |

The existing `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, independent HMAC binding key
and AES token keyring must also be configured. The OIDC identity is not a
replacement for the Google Play API credential. No secret belongs in this
document, a job body, source control, CI output or chat.

The handler verifies Google's signature and key, issuer, full audience, email,
verified-email claim, subject, optional authorized party and time bounds. Its
audience is fixed to the complete URL above; it accepts no query string or
browser `Origin`. Cloud Scheduler metadata headers are not trusted as identity.
Requests containing an `apikey` use only the existing server-key branch; an
invalid supplied key never falls back to OIDC.

The OIDC branch defaults to disabled. Enabling it only authorizes the caller;
the existing Edge `GOOGLE_PLAY_RECONCILIATION_ENABLED` and database
`worker_enabled` gates must independently permit work. Keep production billing
and license-test approval gates closed throughout connection setup.

## Create the schedule only when maintenance is ready

This is an **activation step**, not an inactive-install command. `gcloud
scheduler jobs create http` creates an enabled job. Do not execute it until the
Cloud cost/account decision, service identity, provider credentials, deployed
handler, sealed catalog and worker operation are ready for review. This work
has not executed it.

Use the supported project region chosen by the owner. The example selects
`australia-southeast1` for the service already based in Australia; that setting
is infrastructure metadata and is not shown to players.

```bash
: "${VQ_PROJECT_ID:?}"
: "${VQ_SCHEDULER_SA:?}"
: "${VQ_RECONCILE_URL:?}"
VQ_SCHEDULER_REGION='australia-southeast1'
export VQ_SCHEDULER_REGION

gcloud scheduler jobs create http viralquiz-play-reconcile \
  --project="$VQ_PROJECT_ID" \
  --location="$VQ_SCHEDULER_REGION" \
  --schedule='* * * * *' \
  --time-zone='Etc/UTC' \
  --uri="$VQ_RECONCILE_URL" \
  --http-method=POST \
  --headers='Content-Type=application/json' \
  --message-body='{"action":"run"}' \
  --oidc-service-account-email="$VQ_SCHEDULER_SA" \
  --oidc-token-audience="$VQ_RECONCILE_URL" \
  --attempt-deadline=120s \
  --max-retry-attempts=0

gcloud scheduler jobs describe viralquiz-play-reconcile \
  --project="$VQ_PROJECT_ID" --location="$VQ_SCHEDULER_REGION" \
  --format='yaml(name,state,schedule,timeZone,attemptDeadline,httpTarget.uri,httpTarget.httpMethod,httpTarget.oidcToken)'
```

Do not add `apikey` or a copied Bearer credential. Google mints the token.
The fixed request body only asks for one bounded reconciliation tick. The
existing worker limits, receipt leases and idempotence still apply. Google ID
tokens may be reused until expiry; this implementation does not claim one-time
token replay prevention. With retries set to zero, the next scheduled tick
still occurs, so monitor the backlog and cursor before increasing traffic.

## Acceptance and pause

Confirm the actual Scheduler execution, the handler's `ok` result and the
advancing `google_play_billing.reconciliation_state` cursor. HTTP 200 alone is
insufficient: the existing handler can return a disabled/blocked outcome in a
successful HTTP response. Inspect only sanitized outcomes and timestamps.
Do not log ID tokens, Google receipts, decrypted envelopes or server keys.

Then verify one authenticated RTDN test notification separately. Transport
success is not proof of purchase, renewal, refund, restore, or membership access.
The licensed payment run must use Google's test payment method and the separate
expiring tester/build approval. An ordinary complimentary reviewer grant cannot
serve as payment evidence.

To pause the exact created job:

```bash
gcloud scheduler jobs pause viralquiz-play-reconcile \
  --project="$VQ_PROJECT_ID" --location="$VQ_SCHEDULER_REGION"
```

Pausing maintenance can make native entitlement checks stale after their existing
freshness window. Review that operational effect before pausing a live service.
No job, credential or purchase was activated by this preparation.

## Primary references

- [Supabase pg_net grant ownership](https://supabase.com/kb/troubleshooting/revoking-access-to-pg_net-objects-has-no-effect-0bbc16)
- [Cloud Scheduler HTTP target authentication](https://docs.cloud.google.com/scheduler/docs/http-target-auth)
- [Cloud Scheduler create command](https://docs.cloud.google.com/sdk/gcloud/reference/scheduler/jobs/create/http)
- [Cloud Scheduler pricing](https://cloud.google.com/scheduler/pricing)
- [Cloud Scheduler retry behavior](https://docs.cloud.google.com/scheduler/docs/configuring/retry-jobs)
