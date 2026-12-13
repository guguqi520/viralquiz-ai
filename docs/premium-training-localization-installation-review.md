# Private course localization support

This change prepares the existing fixed courses and ongoing practice for approved Spanish, Brazilian Portuguese, Japanese, German and French translations. It imports no production question or translation, changes no publication or payment control, and makes no claim that every language pool already exists. The client uses the server's current per-unit and per-mode availability, rather than assuming that translated public lessons also have translated private practice.

## Exact upgrade scope

The CLI-created migration `supabase/migrations/20261213025449_premium_training_course_localization_v1.sql` depends on the installed ongoing-practice gateway and the subsequent selected-answer response patch. It verifies the source SHA-256 of four current functions before changing them, including gateway source hash `159f439396ffc3f4c221afa04b6ea0bfa99cc0f15fe0397c09b8adc178715c34`. An unexpected implementation or security setting aborts the transaction rather than replacing a later function with an old design.

The two eligibility helpers and unit overview use `CREATE OR REPLACE`; the gateway receives five bounded source replacements. The migration verifies every resulting function source hash, plus unchanged OID, owner, ACL, signature, configuration, volatility and execution mode. It uses a five-second lock timeout and a two-minute statement timeout. The temporary verification table drops at commit. No persistent table, index, source question, review receipt, session, exposure, answer, queue, entitlement, account or budget row is written.

## Translation and assignment checks

Fixed and ongoing eligibility continue to require the exact enabled unit/version, unrevoked assignment review, current source approval, published source and source content hash. For the five additional languages they also require a row in the existing private localization table whose source hash matches and whose current translation review is valid. The returned `locale_sha256` is the approved translation content hash. English and simplified Chinese retain their original bilingual source fields and NULL locale hash.

Starting a round selects only actual eligible content in the requested language and stores both hashes on the existing session item. It retains fixed-pool ordering, five distinct practice bases, same-track/unit selection, due-review filtering, and the current cross-language exposure calculation. An empty additional-language pool returns `unit_locale_unavailable`; an incomplete pool returns the existing fixed/practice content-shortage response. A failed start does not replace an active session. There is no implicit English fallback.

Every get, hint and answer keeps the owned-session, current entitlement, source snapshot, enabled unit/version, review assignment and question-order checks. For an additional language the gateway also locks and rechecks the current localization row: its reviewed hash must equal the held item hash, its source hash must equal the held source hash, and its review must still be valid. Missing, changed, withdrawn or newly re-reviewed text cannot be substituted into an existing session. A new review may become eligible for a new session without rewriting the old session. The internal reader still grades using the original source answer index and returns the requested-language explanation.

The ordinary question index/list excludes dedicated course and practice IDs. Its direct get/answer endpoints continue to reject a caller-supplied dedicated ID. No private helper or table receives a new grant. The gateway remains service-only; the Edge handler still injects the verified Auth identity. Native age handling and provider verification are not changed by this migration.

## Availability response

`overview.capabilities.unit_localization=true` means the backend supports reviewed localized course content. It is not an inventory promise.

| Unit response | Meaning |
| --- | --- |
| `locales` | Languages with at least five eligible guided and five eligible checkpoint items for this enabled version |
| `available_in_locale` | Both fixed pools are complete for the requested language |
| `guided_locales`, `guided_available` | Languages with a complete guided pool, and the requested-language boolean |
| `checkpoint_locales`, `checkpoint_available` | Languages with a complete checkpoint pool, and the requested-language boolean |
| `practice_locales`, existing `practice_available` | Languages with at least five eligible distinct ongoing base problems, and the requested-language boolean |

Counts and availability are computed from current approved content. They remain independent of previous completion, which continues across languages. A translated guided round can start even when that language's checkpoint is not ready; its full-course `available_in_locale` remains false. The existing private counts are not intended as promotional bank-size copy.

The browser requires a matching overview locale, a current mode availability flag, the requested language in that mode's locale list, and at least five eligible items before it enables a localized round. Review uses its own due count. Missing fields from a server that advertises `unit_localization` fail closed. Older servers retain their existing English/Chinese compatibility. Responses arriving after a language change are ignored. Language-switch links use actual available pools, and the copy no longer claims that all units are limited to English/Chinese. The UI fixture exercises all five added languages through all three modes, partial pools, missing/revoked metadata and stale-language replies.

The overview materializes eligible fixed sources and practice sources once, then joins their exact source hashes to current approved translations. It does not call the source-review helpers separately for all seven languages. This avoids seven repeated source review scans while preserving the same per-language eligibility conditions; the optimization returns inventory metadata only, never English question text as a substitute for another language.

### Local performance check

A separate rolled-back benchmark used 180 synthetic fixed sources, 60 synthetic ongoing sources and all 1,200 additional-language translation rows in PostgreSQL 17.12. `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` measured the unit-overview helper directly, three times for English and Spanish. These are local execution timings, not hosted API response times or production capacity estimates.

| Implementation | English median | Spanish median |
| --- | ---: | ---: |
| Existing single-language overview, using the same eligible sources | 182.679 ms | 208.367 ms |
| Rejected first draft, seven repeated source scans | 1,432.914 ms | 1,445.608 ms |
| Final overview, source validation materialized once | 214.938 ms | 224.769 ms |

The final measured executions ranged from 206.626–246.011 ms for English and 223.209–228.795 ms for Spanish. The measured helper excludes the gateway's ordinary-track overview and HTTP/authentication/provider time. Timing evidence and exact query scope are recorded in `docs/evidence/private-course-localization-benchmark-20261213.json`. No timing assertion is used as a flaky CI gate.

## Verification and limits

`tests/premium_training_localization_db_fixture.sql` first runs the complete earlier SQL fixture chain, including selected-answer compatibility, then applies this exact migration to a disposable database with existing synthetic sessions. It checks unchanged data/security metadata, English session resume, all five added languages through guided/checkpoint/practice rounds, localized progressive hints, original answer indexing, saved-answer resume, retries, cross-language exposure and queue identity, unit-specific fixed review and track-wide ongoing review. Negative checks cover missing/revoked/tampered/re-reviewed/source-mismatched translations, changed source, revoked assignment, disabled unit, current membership, other accounts, dedicated-ID isolation, partial pools, and failed-start preservation.

The repository CI runs this file with PostgreSQL 17 and `psql -v ON_ERROR_STOP=1`. The local verification used PostgreSQL 17.12, the real SQL statements with relative includes expanded, and node-postgres because `psql` was unavailable in the task runtime. All content and entitlement fixtures are explicitly synthetic. They do not verify actual player sessions, native age signals, Google Play purchases, Restore, Apple purchases, or production deployment.

The final optimized local run passed all 301 executed SQL statements, including the complete earlier fixture chain and 389 new localization assertions. The assertion sequence counts the negative tests inside deliberately rolled-back subtransactions as well. The 18 existing training Edge/course/practice contract tests also passed. These counts describe different validation layers and are not added together as a claim about independent end-to-end cases.

The local Supabase CLI 3.6.0 `db advisors --type security --level warn` command was attempted. Its default local Supabase stack at port 54322 was absent, so it could not complete. The fixture independently checked function ACLs/owners/search paths/execution modes and forced RLS on the relevant existing tables; this is not an automated Supabase Advisor pass. Do not run the fixture against a hosted project.

## Release follow-up

Before an authorized database deployment, compare the live four source hashes and security metadata to this migration's preconditions, and inspect any intervening migration. Translation imports remain a separate reviewed operation using the existing private source and localization hash contract. Recheck the actual 18-unit by seven-language coverage after import. Keep the front-end content promise tied to those observed pools.

Reference guidance reviewed for this change: [Supabase database function security](https://supabase.com/docs/guides/database/functions#secure-a-database-function) and [CLI v3 target behavior](https://supabase.com/changelog/supabase-cli-v3). Existing project authorization remains unchanged.
