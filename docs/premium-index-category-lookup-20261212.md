# Premium index category lookup — 2026-12-12

## Failure and verified cause

Android authenticated acceptance run `48982225890`, attempt 1, tested source `a152b92a4d9d10c5223c09115e3946d5009815b8` and failed with `VQ_QA_COLD_MEMBER_UNAVAILABLE`. The strict state/body assertion remained unchanged.

The same-window server logs showed successful Auth reads, HTTP 500 from `vq_general_premium_localized_action_v1`, HTTP 503 from `general-premium-game`, and PostgreSQL SQLSTATE `57014` with a confirmed statement timeout. The function stack identifies `vq_general_premium_question_index_v1` beneath the localized wrapper. The live Edge v9 source was separately checked against this application source.

A live read-only query plan isolated the category fallback: 1,054 repeated sequential scans of 1,068 editorial candidate rows. Native account restoration can issue two concurrent list probes, amplifying that expensive operation. This migration fixes the shared real question-list query; it does not change client acceptance criteria.

## Exact scope

The migration only changes the category source relation inside `public.vq_general_premium_question_index_v1(uuid,integer)`. A single statement-local materialized aggregate groups candidates by the exact English and Chinese stems and computes the existing minimum trimmed, nonempty category. Left joins then preserve daily-category precedence and the existing fallback.

The unchanged prefix and suffix retain the server-only guard, input validation, release and entitlement gates, publication/current-review checks, training/practice pool exclusions, template normalization, random diversity ranking, limit and JSON response fields. There is no new endpoint, cache across requests, table, index, grant, account mutation or timeout increase.

The migration was created with the CLI, then its filename was aligned to the version recorded by the remote migration tool. The deployed file is `supabase/migrations/20261212141349_premium_index_category_lookup_v1.sql`. Preflight requires the exact observed prior function-definition MD5 and an immediate one-column unique constraint on daily question identity. Both checks run in the same transaction as replacement. A mismatch stops the migration for review.

## Evidence before deployment

| Read-only measurement | Original | Proposed |
| --- | ---: | ---: |
| Inner eligibility/category query execution | 7,446.678 ms | 539.449 ms |
| Shared buffer hits | 3,304,836 | 19,223 |
| Candidate sequential-scan loops | 1,054 | 1 |
| Eligible rows | 1,154 | 1,154 |
| Category/template multiset differences | — | 0 |

The multiset comparison used both directions of `EXCEPT ALL` on `(question_id, category_key, template_key)` before random ranking. These measurements cover the inner query, not the complete localized RPC or Edge latency.

Exact prior definition MD5: `5ba2f7324c455894bfe3d517e836b162`.

Expected optimized definition MD5: `34e06c97338119aea05a990d85cc370f`.

Observed existing attributes: owner `postgres`, `SECURITY DEFINER`, `search_path=pg_catalog`, volatile/parallel-unsafe, and execute ACL limited to `postgres` and `service_role`. `CREATE OR REPLACE` preserves owner and ACL; the offline fixture and deployment post-check compare all of these attributes.

## Offline regression fixture

Run `supabase/tests/premium_index_category_lookup_fixture.sql` in a disposable PostgreSQL database, or with the existing local PGlite fixture runner. The fixture contains artificial question text and fake UUIDs only. It imports the exact prior function, exercises the drift guard and actual new migration, and extracts its real eligibility SQL for boundary assertions.

Coverage includes duplicate candidates and minimum category, different audiences, matching both languages, null stems, null/empty/whitespace categories, missing candidates, daily category precedence including empty and null values, template normalization, signed-content changes, publication and entitlement gates, pool separation, server-only identity, invalid limits and preserved execution privileges.

The local PGlite run passed on PostgreSQL 19.0 (PGlite 0.6.3); production is PostgreSQL 17.12. Live read-only equivalence and query plans used the production database. The root operator remains responsible for the deployment and post-deployment verification.

## Deployment and verification

Status in this implementation commit: **not yet applied by this agent**. The root operator reviews and applies the guarded migration.

1. Keep the exact prior function definition and security snapshot as the rollback baseline.
2. Apply the migration transaction through the established migration workflow.
3. Run `supabase/tests/premium_index_category_lookup_postcheck.sql`; every returned boolean must be true.
4. Use `supabase/tests/premium_index_category_lookup_benchmark.sql` with an operator-only binding to the existing controlled, entitled test account. Measure the full localized RPC once and with two independent concurrent reads, using the existing timeout.
5. Rerun the same Android acceptance workflow and retain attempt 1 evidence separately. Use a new artifact ID and attempt-specific directory for the retry.

The rollback is the exact prior `CREATE OR REPLACE FUNCTION` definition. It restores the previous query without changing owner or grants, but also restores the known slow lookup. Preserve or reverse deployment history through the established migration process; do not silently reapply this guarded migration.

No result in this document certifies Play installation, a Play purchase or receipt restoration, a saved live age declaration, training-data erasure or fulfilled account deletion.

## Deployment readback

Applied to the existing Sydney project on 2026-12-12 as migration `20261212141349`, name `premium_index_category_lookup_v1`. SQL SHA-256: `0582ab5df72ca34c51eab3c564efa3becac8f1cf7c0394137ca99029fb3680a5`.

All ten deployed-definition, owner, security, search-path, execution-attribute, ACL and unique-identity checks passed. A controlled authorized list read returned `ok=true` and five question IDs; the evidence records only counts, not IDs. Two independent concurrent full localized RPC calls executed in **1042.839 ms** and **1066.062 ms**. These are database execution measurements, not end-to-end HTTP or device timings.

All release-policy snapshot fields and the existing test-window binding were unchanged. Production remains disabled. Existing Security Advisor findings were unchanged. Android source and signed 10013 AAB remain the same; authenticated Android workflow `48982225890` was re-run as attempt 2 after deployment. Its result is recorded separately and is not assumed here.
