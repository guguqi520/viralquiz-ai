# Android billing disabled deployment — 11 December 2026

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
production access; the separate approved test-account reading route has not been
implemented. Native notification and refund/replacement audit retention also
requires an approved operating policy.

The [backend README](../supabase/functions/google-play-billing/README.md) records
the configuration contracts and implementation boundaries. Do not turn release
gates on merely because the foundation is deployed or CI is green.
