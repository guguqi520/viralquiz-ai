# Android billing disabled deployment — 11 December 2026

> **Continuation update — 11 December 2026:** the live catalog was already sealed
> at `2026-12-11T13:55:12.424444Z` with hash
> `e598c4b71c3b2cfeacb0f50e30d3a69f23cdcc96d1521cba4ccf5dce51dc073e`.
> Do not reapply the catalog initialization. The guarded pg_cron/pg_net
> prerequisite was attempted later and rolled back because the managed
> platform does not let the project owner revoke pg_net's owner-granted PUBLIC
> access. An additional diagnostic attempt also rolled back. Read-only checks
> confirm both extensions, schemas and the enqueue helper remain absent, and
> existing native/Stripe/content function definitions and ACLs are unchanged.
> The old scheduler installation sequence below is historical and must not be
> executed on this project. Use the prepared
> [Cloud Scheduler OIDC connection](google-play-cloud-scheduler-20261211.md).
> Production, test and worker switches remain OFF; no payment evidence exists.

## Recorded installation

| Item | Installed or verified state |
| --- | --- |
| Supabase project | `trfnodkchvztuomvvtkm` |
| Fixed Android package | `com.playviralquiz.mobile` |
| Migration version | `20261211032547` |
| Migration name | `google_play_billing_disabled_foundation_v1` |
| Edge function | `google-play-billing`, version 1 |
| Native release policy | `enabled=false`, `test_enabled=false`, `worker_enabled=false`, `catalog=null` |
| Google credentials | None created or configured during this installation |
| Payments and access | No real charges or production membership grants |

This is a deployed, inactive foundation. Play purchases, test purchases, RTDN
processing and scheduled reconciliation have not been activated. Existing
`general_billing.release_control` and `general_content.release_control` were not
changed; disabling those shared controls would affect existing Stripe behavior.

The installer applied an exact live Stripe-body hash guard before the migration.
The reviewed [SQL design](../supabase/design/google-play-native-billing-v1.sql)
had SHA-256:

```text
8300f929700c1ebc19533fec4af8a359150802ae89dd76c94372a9a78f2c3ed5
```

This identifies the reviewed design source, not a separately hashed migration
payload containing the additional live precondition guard.

## Post-installation evidence

Database checks confirmed:

- All 13 private native tables have enabled and forced RLS.
- `anon`, `authenticated` and `service_role` have no direct native table access.
- The three public native RPCs are executable only by the owner and
  `service_role`; players cannot invoke them directly.
- The 11 data tables are empty. Only the disabled release-policy and initial
  reconciliation-control rows were seeded.
- The preserved Stripe body and the name-normalized full function definition
  match the pre-installation hashes below.
- Native production, test and worker gates are false and the catalog is null.

Observed live HTTP checks against the new function:

| Request | Result |
| --- | --- |
| `OPTIONS` with exact origin `https://localhost` | `204`, exact-origin CORS response |
| Context request without authentication | `401` |
| Request from an unapproved origin | `403` |
| Unknown function subpath | `404` |
| Unconfigured RTDN route | `503`, not configured |
| Reconcile route without the server credential | `401` |

The function uses mandatory route-specific authentication. The custom RTDN
Google-OIDC check requires this function's gateway JWT verification to be disabled;
this does not authorize unauthenticated user or worker access.

Before installation, backend CI on source `228858e` passed Node's 47 focused
tests, Deno 2.9.9 entry-point typechecking with `--no-remote`, and the extended
fixture in an isolated PostgreSQL 16 database. CI run: `48705205080`; job:
`149714504077`. These checks and the live negative checks are not real Play
purchase, refund or repeat-pass acceptance evidence.

## Stripe preservation baseline

Original entry point:
`general_billing.live_general_entitlement_check_v1(uuid)`.

Preserved private function:
`general_billing.live_stripe_general_entitlement_check_v1(uuid)`.

| Baseline | SHA-256 |
| --- | --- |
| Original `pg_proc.prosrc` | `6dbbf1ce185f2903a69fef7e570c3cd28c93e25ba799de1a837f6f50ff52b93f` |
| Original `pg_get_functiondef` | `e8e7c792379799bd49743498d3bcebed33185beacf5905dec5fcdeaa7b228490` |

The byte comparison applies to the preserved Stripe function. The original entry
point is now a wrapper evaluating the preserved Stripe predicate OR the native
predicate. With native policy disabled, that result equals the prior Stripe
result. Its wrapper source therefore intentionally has a different hash.

Read-only preserved-body check:

```sql
SELECT encode(
  extensions.digest(convert_to(prosrc, 'UTF8'), 'sha256'),
  'hex'
)
FROM pg_proc
WHERE oid =
  'general_billing.live_stripe_general_entitlement_check_v1(uuid)'::regprocedure;
```

For the full-definition comparison, replace only the preserved function's name
in its `CREATE OR REPLACE FUNCTION` declaration with the original entry-point
name before hashing. The preserved definition retains the original empty
`search_path`, SQL/STABLE/SECURITY DEFINER attributes and body.

## Reviewed rollback procedure

No rollback was performed. The following procedure is for this recorded inactive
installation. Review any later Stripe or billing migrations before using it.
Keep the native Edge configuration disabled and suspend any subsequently added
scheduler before a future rollback.

Restore the original function in one reviewed transaction, while retaining
private native tables and audit records:

```sql
BEGIN;

UPDATE google_play_billing.release_policy
SET enabled = false, test_enabled = false, worker_enabled = false
WHERE singleton;

DO $rollback$
DECLARE
  saved_body text;
  saved_definition text;
  restored_definition text;
BEGIN
  SELECT prosrc, pg_get_functiondef(oid)
  INTO saved_body, saved_definition
  FROM pg_proc
  WHERE oid =
    'general_billing.live_stripe_general_entitlement_check_v1(uuid)'::regprocedure;

  IF encode(extensions.digest(convert_to(saved_body, 'UTF8'), 'sha256'), 'hex')
     IS DISTINCT FROM
     '6dbbf1ce185f2903a69fef7e570c3cd28c93e25ba799de1a837f6f50ff52b93f'
  THEN
    RAISE EXCEPTION 'Preserved Stripe body changed; review before rollback';
  END IF;

  restored_definition := replace(
    saved_definition,
    'CREATE OR REPLACE FUNCTION general_billing.live_stripe_general_entitlement_check_v1(',
    'CREATE OR REPLACE FUNCTION general_billing.live_general_entitlement_check_v1('
  );

  IF encode(extensions.digest(convert_to(restored_definition, 'UTF8'), 'sha256'), 'hex')
     IS DISTINCT FROM
     'e8e7c792379799bd49743498d3bcebed33185beacf5905dec5fcdeaa7b228490'
  THEN
    RAISE EXCEPTION 'Preserved Stripe definition changed; review before rollback';
  END IF;

  EXECUTE restored_definition;
END $rollback$;

REVOKE ALL ON FUNCTION
  general_billing.live_general_entitlement_check_v1(uuid)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  general_billing.live_general_entitlement_check_v1(uuid)
TO service_role;

COMMIT;
```

After restoration, verify the original entry point's body and full-definition
hashes against the two baselines, its empty `search_path`, owner `postgres`, and
the original owner/service-role execution ACL. `CREATE OR REPLACE` preserves its
OID and callers. Disable or remove only the newly added Edge function if needed.
No `DROP ... CASCADE` is required; preserve any native evidence that may exist by
the time a rollback is considered.

## Activation still blocked

Merchant association, real catalog/offer IDs, Google API authorization, approved
secret storage, RTDN identity/subscription, scheduler operation, actual signed-app
payment/refund/restore/consumption acceptance and store/reviewer readiness remain
separate activation requirements. License-test receipts remain excluded from
production access. The separate approved test-account reading delta was later
installed as migration `20261211045824`; its policy remains OFF with no approved
run/account. The complimentary reviewer delta was installed as
`20261211050002`, independently of payment evidence. See the backend README for
their later state; the original foundation observations above are historical.
Native notification and refund/replacement audit retention also
requires an approved operating policy.

The [backend README](../supabase/functions/google-play-billing/README.md) records
the configuration contracts and implementation boundaries. Do not turn release
gates on merely because the foundation is deployed or CI is green.

## Follow-up inspection and inactive scheduler candidate

A read-only inspection on 11 December 2026 compared all 12 deployed
`google-play-billing` Edge files with main commit
`e51f37ec3cb78d5cac8f2b4c1406b73af3fda581`: their contents match. The deployed
function remains version 1, ACTIVE, with `verify_jwt=false`; no redeployment is
needed for the scheduler candidate. At this inspection the 15 native tables all
forced RLS; production/test/worker policy switches were false, catalog was null,
and receipts, notifications, test accounts and test-access accounts were empty.
Supabase Vault was installed, while `pg_cron`, `pg_net` and `cron.job` were absent.
That database inspection did not read Edge secret values. A subsequent complete
Dashboard Custom secrets listing and `GOOGLE_PLAY_` search returned no matching
names. The Google Play custom secret/configuration entries are therefore absent;
no secret value was viewed or changed.

The operator subsequently verified and activated the actual Play catalog for
internal license testing on the same day. Monthly
`general_premium_monthly_google` / `monthly` is ACTIVE at AU A$9.99 (10% GST,
175 existing regions); annual `general_premium_annual_google` / `annual` is
ACTIVE at AU A$79.99 (10% GST, 175 existing regions); one-time
`general_pass_3d_google` / `three-day` is ACTIVE at AU A$2.99 (10% GST,
174 existing regions). The Console reported saved changes. The existing
subscription pause setting stayed Enabled. This store catalog activation does
not seal the database catalog, open native release gates or publish production.
At the subsequent Console check RTDN was OFF with an empty Topic field and the
default subscriptions/voided-only selection; no RTDN setting was saved. The
three-day product also needs one-time notifications when RTDN is configured.

After the initial inspection, the separate reviewer-QA work authorized one
complimentary account for 24 hours. The native production, license-test and
worker switches stayed OFF. None of the following billing candidates requires
the reviewer policy to be OFF or changes its approval/account data.

### Configuration still to verify or supply

The required Edge secret names are `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`,
`GOOGLE_PLAY_ACCOUNT_BINDING_SECRET` and `GOOGLE_PLAY_TOKEN_KEYRING_JSON`.
The latter two must be independent: one stable 32-byte HMAC key and a separate
AES-256 keyring. The later Dashboard metadata check confirmed these Google Play
entries are absent without viewing any values. RTDN needs configuration
names `GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL`,
`GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_SUBJECT` and
`GOOGLE_PLAY_RTDN_SUBSCRIPTION`. Their values identify the actual push service
account and complete subscription resource. The existing server credential used
for the scheduler is separate from these Google credentials.

The minimal Google Cloud setup to establish and verify is:

| Resource | Required configuration |
| --- | --- |
| Authorized Google Cloud project | Enable Android Publisher API and Pub/Sub API; obtain the real project ID and number. A separate Google Cloud Scheduler resource is unnecessary for this pg_cron candidate. |
| API service account | Authorize the account in Play Console Users and permissions for `com.playviralquiz.mobile`, with the financial/order read and order/subscription management permissions required by the Billing APIs. Store its JSON only in the secure Edge environment. |
| RTDN topic | A real `projects/PROJECT/topics/TOPIC` resource. Grant Pub/Sub Publisher on this topic to `google-play-developer-notifications@system.gserviceaccount.com`. |
| Push identity | A separate user-managed service account in the subscription project. Record its email and immutable numeric unique ID/subject. Grant the Pub/Sub service agent the token-creation permission on this identity; the operator attaching it also needs `iam.serviceAccounts.actAs`. |
| Authenticated push subscription | Retain the JSON wrapper; configure endpoint and audience both as `https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/rtdn`. Record the exact `projects/PROJECT/subscriptions/SUBSCRIPTION` name. |
| Play RTDN configuration | Select all subscription and one-time notifications, set the real topic, and use Send test message only after the authenticated listener is configured. Verify durable inbox acceptance; a test message is not payment acceptance. |

Google's current setup documentation does not require the old developer-account
to Cloud-project linking step. Play Users and permissions authorizes the API
identity. This does not remove the requirement for access to the Cloud project
where APIs, service accounts and Pub/Sub resources are managed.

The user then confirmed there is no existing Cloud project and requested a
dedicated ViralQuiz project. The project-create browser page returned HTTP 403 /
Site Unavailable, and no Cloud resource was created. The staged
[Cloud Shell runbook](google-play-cloud-setup-20261211.md) prepares project/API,
two service accounts and authenticated Pub/Sub setup. It contains no billing
account association, key-generation/output, final Play authorization or release
activation command.

The reviewable `supabase/design/google-play-reconciliation-scheduler-v1.sql`
adds one private enqueue helper and one `* * * * *` cron job. It does not install
extensions, create a credential or change an existing policy/function. In a
single transaction it creates the job and sets `active=false`, so installation
does not issue requests. It refuses a duplicate job name or drift in the worker
and catalog-validator bodies. The runtime helper also returns without reading
Vault or issuing HTTP unless the worker switch and sealed catalog are ready.
Before a Vault read it also rejects API-role access to the request queue
(including column-only grants) or to the private enqueue helper. This detects
later privilege drift and prevents another credential-bearing request.

The separate `supabase/design/google-play-reconciliation-extensions-v1.sql`
is the reviewable prerequisite for this currently extension-free project. It
pins `pg_cron` 1.6.4 and `pg_net` 0.20.4, installs both and removes PUBLIC and
`anon`/`authenticated`/`service_role` access to their schemas, tables, sequences
and functions **in the same transaction**. It restores the necessary postgres
interfaces, preserves the platform restriction against direct writes to
`cron.job`, verifies actual effective privileges, and requires empty job/request
queues. Any failed assertion rolls back that entire installation. It refuses to
change already-installed extensions or existing cron/net schemas; it does not
rewrite existing Vault or application privileges.

This hardening follows the actual released extension SQL, not the mock fixture:
pg_net's 0.11-to-0.12 upgrade grants PUBLIC access to all net tables/sequences and
sets HTTP functions to invoker mode. The remaining upgrade files through the
v0.20.4 tag (`698fb055f666366a78c112b0578b0a5652ddbcfa`) do not revoke those
grants. The live platform hook additionally grants net schema usage to the three
API roles. The request queue holds headers, so those defaults cannot be retained
for a credential-bearing scheduler. pg_cron defaults to PUBLIC SELECT on
`cron.job` with a username row policy; the candidate removes the PUBLIC/API-role
access and retains that policy. Future extension upgrades must re-review and
close their grants in the same transaction before maintenance resumes.

Existing Vault metadata was checked separately without selecting secrets:
`anon`/`authenticated` have no Vault usage/read access, while the existing trusted
`service_role` can use Vault and read its secret/decrypted-secret relations. The
candidate leaves that existing boundary unchanged and does not claim Vault is
postgres-only. Review this boundary before provisioning the scheduler credential.

**The candidate has not been applied to the live database.** Its isolated
PostgreSQL fixture uses simulated cron/net/Vault interfaces, executes this actual
SQL, checks the inactive job and private ACL, verifies both server credential
formats, and verifies that error messages cannot include request headers. The
existing native/Stripe/test/reviewer function definitions and ACLs are compared
before and after. Runtime queue/helper ACL drift is exercised before any
credential read. This verifies the scheduler SQL contract, not the real extension
installation, actual live ACLs, Google API calls or network delivery. Those need
the installer's assertions and post-installation inspection.

The independent `supabase/design/google-play-reviewed-catalog-v1.sql` candidate
can register the three actual Console-reviewed IDs while all native gates remain
OFF. The existing catalog validator accepts an explicit human catalog review;
it does not require provider API or payment evidence. This one-time transaction
locks the policy row, requires its prior catalog fields to be null and all
release evidence/test approvals/receipt records to be empty, updates only the
catalog, its seal and review timestamp, and verifies the remaining policy fields
are unchanged. It leaves reviewer access untouched. The PostgreSQL-derived seal
was checked through a read-only digest query:
`e598c4b71c3b2cfeacb0f50e30d3a69f23cdcc96d1521cba4ccf5dce51dc073e`.
This is manual catalog identification, not Google API validation, payment
acceptance, billing/device approval or a membership grant. Its isolated fixture
checks closed native access, unchanged reviewer policy, empty account/receipt
state and no job activation/HTTP. The candidate has not been applied live.

### Reviewed operator sequence

1. Check the current project and release policy again before applying. Both
   candidates require `postgres` and all three native switches OFF. Apply the
   reviewed extension prerequisite first through the migration tool. It checks
   the available versions and database settings, installs and hardens atomically,
   and verifies actual permissions. Both extensions are already preloaded for
   the project's `postgres` database; no restart or existing schedule change is
   included. Inspect the resulting extension versions and effective API-role
   privileges before installing the job; never inspect queued headers.
2. If the operator accepts the recorded Console review, apply the guarded
   catalog initialization separately and verify its seal plus unchanged native
   switches, release evidence, tester lists and reviewer state. No Google key or
   API call is needed for this catalog-only step.
3. Apply the reviewed scheduler delta through the migration tool and record the
   actual returned server migration ID. Neither candidate invents a migration
   timestamp; the local CLI is unavailable. Confirm exactly one
   `viralquiz-google-play-reconcile` job, minute
   schedule, user `postgres`, `active=false`, and command
   `SELECT google_play_billing.enqueue_reconciliation_v1();`. Recheck unchanged
   native switches, catalogs and existing function definitions.
4. In the secure dashboard, store the **existing server credential selected by
   the deployed Edge runtime** in Vault under
   `viralquiz_google_play_reconcile_service_key`. The runtime prefers the
   `SUPABASE_SECRET_KEYS.default` secret key and otherwise accepts the existing
   legacy `SUPABASE_SERVICE_ROLE_KEY`. Match that selection; do not rotate or
   invent a separate key. Do not put the value in SQL source, cron text, issue
   comments, CI logs or chat. No credential is needed merely to install the
   inactive job, and none is created by this candidate. Review the existing
   trusted `service_role` Vault access described above before storage.
5. Complete the actual Google API/service-account and authenticated RTDN setup,
   store the separate binding/encryption secrets, and verify the catalog still
   matches the actual store. Keep `GOOGLE_PLAY_BILLING_ENABLED` and database production `enabled`
   false. Do not approve testers or open any purchase build as a side effect of
   scheduler installation.
6. When maintenance operation is approved, enable the Edge reconciliation
   switch and database `worker_enabled`, then activate only this cron job.
   Observe successful server responses and the advancing reconciliation cursor
   before any test-purchase authorization. RTDN transport evidence alone does
   not prove payment/refund behavior. For a licensed test run, use the separate
   expiring test-account approvals; keep the complimentary reviewer account
   distinct so it cannot mask payment failures.

The helper posts only to
`https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/reconcile`
with the same existing server credential in `apikey` and Bearer headers, exact
`{"action":"run"}` JSON, no browser origin/query parameters and a 120-second
network timeout. The timeout accommodates the worker's bounded batches; receipt
leases protect overlapping invocations. The worker retains its one-page/four
notification/four receipt limits and 45-second budget checks between jobs. This
schedule never calls OpenAI or changes question-generation spending controls.

After activation, inspect job outcome, request ID/status, queue age and cursor
freshness without selecting secret values or queued request headers. Cron
success means the HTTP request was enqueued; it does not prove the Edge handler
or Google verification succeeded. Existing native entitlement checks close on
stale maintenance or receipts after five minutes. Monitor backlog and manual
review before increasing traffic. Job history and the response queue have their
own retention behavior; this candidate adds no global cleanup or monitoring job.

To pause this job, use `cron.alter_job` for its exact `jobid` with `active=false`.
If it has been enabled, closing the database worker gate also stops future
enqueues but may make native membership checks stale; review that operational
effect. Do not remove other schedules, disable global extensions, or delete
payment/audit evidence. The inactive helper/job can remain installed safely.

Primary references checked for this candidate:
[Supabase scheduled Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions),
[Cron quickstart](https://supabase.com/docs/guides/cron/quickstart),
[Cron installation](https://supabase.com/docs/guides/cron/install),
[pg_net](https://supabase.com/docs/guides/database/extensions/pg_net), and
[Google Play billing setup](https://developer.android.com/google/play/billing/getting-ready),
[Play Developer API setup](https://developers.google.com/android-publisher/getting_started),
and [authenticated Pub/Sub push](https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions).

Extension ACL source references:
[pg_net v0.20.4 privilege change](https://github.com/supabase/pg_net/blob/v0.20.4/sql/pg_net--0.11.0--0.12.0.sql),
[pg_net v0.20.4 SQL directory](https://github.com/supabase/pg_net/tree/v0.20.4/sql),
[pg_cron v1.6.4 base grants and row policy](https://github.com/citusdata/pg_cron/blob/v1.6.4/pg_cron.sql),
and [pg_cron administrative function grants](https://github.com/citusdata/pg_cron/blob/v1.6.4/pg_cron--1.3--1.4.sql).
