# Premium course units: installation review manifest

## Additive eighteen-unit extension

`supabase/design/premium-training-all-tracks-v1.sql` applies after the original six-unit installation below. It is a separate migration, not an edit to an applied migration. It changes the bounded catalog checks from six to eighteen explicit IDs, accepts exactly two course batches, binds each unit to its intended batch and track, and validates the four explicit content categories. It inserts twelve new version-1 rows with `enabled=false`. The existing six units, sixty reviewed questions, immutable receipts/mappings and all personal history remain untouched.

The added batch is `four_tracks_starter_v1`: three units each in Patterns, Probability, Planning and Words. The category mapping is `patterns → patterns`, `probability → math`, `planning → logic`, `words → words`. These daily-shaped categories describe question structure; the immutable unit track is authoritative for course selection. Generic category mapping is unchanged. All catalog positions, lesson IDs and recommended predecessors are listed in [the API contract](premium-training-api.md).

The existing review function changes only its curriculum batch allowlist to the two bounded batches. Its human and daily branches, collision exclusions, current-source/payload binding, exact checks and one-way revocation remain identical. The gateway function changes only its eighteen-unit input allowlist. A contract test compares both complete function bodies with their predecessors after those exact substitutions. Eligibility, rate limits, entitlement checks, ownership, server grading, hint rules, review scheduling and progress/reset behavior are unchanged. No RLS policy or grant is broadened.

DDL uses a five-second local lock timeout and a 120-second statement timeout. Installation must abort and be retried safely if active transactions prevent the required locks. The migration creates no question/review/mapping row and enables no new unit; a failure rolls back the catalog/check/function changes together.

The append import requires a private sealed `vq_curated_course_v1` pack for exactly these twelve units and 120 distinct questions, retaining the original receipt/mapping column contract below. It must verify actual author, blind and third editorial evidence, each full payload/assignment, all new source seals, the complete old sixty-question course and control snapshots, and all twelve 5+5 pools in one transaction. Only then may it enable the new units. It must never overwrite old content/evidence, republish the old sixty as new approvals, rewrite user history, or alter daily acceptance, entitlements, billing/release controls. Production and fixture baselines must remain explicitly separate artifacts.

Validation now uses `tests/premium_training_all_tracks_db_fixture.sql` in a new disposable database. It includes both previous suites, creates preexisting synthetic course/progress rows, verifies their complete preservation across the additive migration, and completes 48 new-unit bilingual guided/checkpoint rounds. Real private append-import verification remains separate from these synthetic schema tests. The PostgreSQL17 workflow runs this combined entry point.

The merged edge handler preserves the production `https://playviralquiz.com` and Android `https://localhost` origins and the iOS preview's configured `capacitor://localhost` origin. These three exact origins share the same verified Auth and private entitlement checks; origin matching grants no membership. Native-origin and packaged-route checks cover this integration, but do not establish a completed real paid-account iOS training session. The course extension changes no App Store or payment setup.

## Scope and authorization boundary

`supabase/design/premium-training-units-v1.sql` is an additive extension to the installed training foundation and eligibility optimization. It creates six version-1 catalog rows, all disabled, and three private tables. It creates no questions, review evidence, paid grants or training history. It does not enable units, call a provider, modify a release gate, change daily automation, or make any network request.

The unit catalog needs separately authored foundation questions aligned to each lesson. The existing published bank does not supply these six complete guided/checkpoint pairs. The existing daily generation system has its own schedule, quota and acceptance semantics. A manually reviewed curriculum pack is a distinct administrative publication workflow: it must not be represented as a daily acceptance or used to change the daily schedule/quota. The new workflow requires independent author, blind-solver and editorial evidence before any import or activation.

The only change to the existing content review predicate is an additional narrowly scoped branch. The old authenticated-human and daily-machine branches are preserved verbatim. The new branch can approve only `self_contained` general questions with IDs matching `^gq-course-[a-f0-9]{24}$`, fixed batch `logic_numbers_starter_v1`, unit version 1, exact current source and reviewed payload, and a nonrevoked curriculum receipt. It refuses any question that already has a human signoff, daily accepted record, or existing machine approval. No curriculum API can write this ledger.

These are independently reviewed AI curriculum approvals. They are not human editorial signoffs, clinical validation, proof of generalized ability improvement, or exam security.

## Objects changed

| Object | Purpose / boundary |
| --- | --- |
| `premium_learning.units` | Immutable unit/version metadata; only `enabled` can change. Six version-1 rows are inserted disabled. |
| `premium_learning.curated_reviews` | Private exact-payload and exact-assignment review receipts. Only one-way `revoked_at` updates are allowed after insertion. |
| `premium_learning.unit_questions` | Fixed five-position guided/checkpoint mappings. A globally unique question ID prevents reuse between these pools or units. Updates/deletes are prohibited. |
| `premium_learning.sessions` | Nullable `unit_id`, `unit_version`, and initial `fresh_count`; old sessions remain readable without invented counts. |
| Private helpers | Current course eligibility, unit overview, completed result summaries, immutable-row triggers and payload-to-source matching. No client/service-role execute grants. |
| `general_content.is_current_review_approved_v1` | Preserves prior branches and adds only the bounded curriculum branch described above. |
| `premium_learning.eligible` | Keeps the grouped editorial lookup; excludes reserved course rows from its legacy branch and adds currently eligible course rows for explicit unit selection or due review. |
| `public.vq_premium_training_gateway_v1` | Retains service-only verified-user access and adds optional unit selection. Live entitlement, release gate, owner, source and grade checks remain authoritative. |
| Premium training edge | Validates the six explicit optional unit IDs on `start` only and returns precise unit availability errors. |

All three new tables enable and force RLS. Schema/table/function grants remain revoked from `PUBLIC`, `anon`, `authenticated`, and `service_role`; the existing public gateway alone retains its service-role execution grant. The account-specific lock and all existing request/start limits remain in place.

## Private import data contract

The source pack is private and must not be included in the public site, service worker, Android assets, fixture or repository. The public repository contains schema and synthetic tests, not real paid answers. The importer consumes a reviewed `vq_curated_course_v1` pack with batch `logic_numbers_starter_v1`, locales `en` and `zh-CN`, six units, and 60 assignments: five guided and five checkpoint questions for each unit.

The daily-shaped `question` contains exactly `id`, `tier`, bilingual `question`, four bilingual `options`, zero-based `correct`, bilingual `explanation`, `category`, `difficulty`, `reasoning_key`, and three bilingual `hints`. `tier` is `premium`, category is `logic` for Logic units and `math` for Numbers units. The existing daily shape validator is used as a pure structural validator; neither its acceptance gateway nor daily records are involved.

For each question, the importer must supply these columns to `premium_learning.curated_reviews`:

| Columns | Required binding |
| --- | --- |
| `question_id`, `batch_id`, `unit_id`, `unit_version`, `pool`, `position` | Strict course namespace; fixed batch/version; `guided` or `checkpoint`; position 1–5. Unit/version/batch foreign key must exist. |
| `source_sha256` | Compute with the existing PostgreSQL `general_content.question_content_sha256_v1` on the newly inserted pending source row. It includes source mode and every player-visible question/answer/hint field. |
| `payload_canonical`, `payload_sha256` | Exact UTF-8 canonical full daily question **including `id`**, plus its SHA-256 hex digest. SQL recomputes the digest and validates the payload shape, category, question ID and blind answer index. |
| `assignment_canonical`, `assignment_sha256` | Exact canonical `{unit_id,pool,position,question}` and SHA-256. SQL recomputes the digest and requires parsed JSON equality with the typed assignment and full payload. Version 1 is separately bound by immutable metadata and the review/mapping foreign keys. |
| `author_agent_id`, `author_evidence_id`, `author_evidence_sha256` | Actual author provenance and the hash of retained evidence. |
| `blind_agent_id`, `blind_evidence_id`, `blind_evidence_sha256` | Actual independent blind solver provenance and evidence hash. The blind input contains only question ID, bilingual stem and options; it does not contain the proposed answer, hints or explanation. |
| `editorial_agent_id`, `editorial_evidence_id`, `editorial_evidence_sha256` | Actual third editorial reviewer provenance and evidence hash covering full content, bilingual quality, unit alignment and pool separation. |
| `blind_selected_index` | Zero-based independent prediction; must equal the payload and current source answer. |
| `checks` | Exact approved checks object below. |
| `approved_at`, `revoked_at`, `approval_source` | Approval timestamp must equal the source's `reviewed_at`; `revoked_at` begins null; source is `ai_independent_curriculum_review_v1`. |

Both the three agent IDs and the three evidence IDs must be pairwise distinct. All evidence hashes are lowercase SHA-256. The database validates structural and hash binding; it cannot establish that an agent actually ran from arbitrary strings alone. The independently reviewed importer must verify the retained receipts, exact reviewed input hashes, blind prediction/proofs, full editorial review, assignment hashes and source seals before opening an import transaction. Placeholder evidence, reusing the author's review as independence, or changing a failed check to PASS is not a valid import.

The exact checks object is:

```json
{
  "structure": "PASS",
  "answer": "PASS",
  "translation": "PASS",
  "source": "SELF_CONTAINED",
  "safety": "PASS",
  "play_value": "PASS",
  "novelty": "PASS",
  "unit_alignment": "PASS",
  "pool_separation": "PASS"
}
```

`unit_questions` takes `unit_id`, `unit_version`, `pool`, `position`, `question_id`, and `source_sha256`. Its composite foreign key includes **all six values**, so a review cannot be reused for a different assignment or snapshot. The mapping cannot be overwritten after import. Every guided/checkpoint question has a distinct question ID. The fixed namespace is derived in the private pack as `gq-course-` plus the first 24 hex characters of SHA-256 of canonical daily question content excluding `id`; the importer verifies that derivation. The database independently verifies both supplied full-payload and assignment seals and their match to the actual source.

Canonical strings are stored because the Python/import canonical JSON serialization and PostgreSQL `jsonb::text` are not byte-identical. The importer hashes the exact UTF-8 text it inserts; SQL compares JSON meaning for the assignment/source binding without pretending the serializers use identical whitespace or key ordering.

## Transactional import and activation sequence

1. Pass the combined disposable PostgreSQL fixture, edge tests and edge type check. Independently review the schema diff and its installation manifest. Apply the schema separately; the six units remain disabled.
2. Complete and retain actual author, blind and third editorial reviews of every private assignment. Fix any failed question and repeat the affected review against the new exact hash. Validate the entire 60-question pack and every receipt before database writes.
3. In one administrative database transaction, insert each new source as `pending_review`, unpublished, `self_contained`, with no external source URLs. Compute its PostgreSQL source seal. Insert the exact sealed curriculum receipt and immutable unit mapping. Publish the question through the existing source table review trigger using the identical `approved_at`/`reviewed_at` timestamp. Do not insert daily accepted, machine approval, or authenticated human signoff rows.
4. Verify exactly five valid guided and five valid checkpoint assignments for each of the six units, correct categories, no duplicate question IDs/stems, and the intended source/payload/assignment hashes. Only then enable the units within the same transaction and commit. A failed row/check must roll back the complete batch, leaving activation unchanged.
5. Confirm actual live content counts, current review predicates, published source seals and unchanged daily policy/release/billing state using bounded read-only checks. Exercise authenticated user gameplay only using an already authorized eligible account. A schema fixture, anonymous-edge rejection, or skipped account check is not evidence of a real paid browser flow.

The imported questions remain private backend content but can be served through authorized legacy Premium routes. Course checkpoint separation therefore applies to training selection, not every historical route through the product.

## Disable, revoke, and retain history

Disabling a unit stops new unit sessions and subsequent course actions that require the unit; it also removes its questions from eligible due review. Revoking an individual receipt immediately removes that question's current curriculum approval. Existing session actions recheck current review/source and the unit assignment. A pool with fewer than five current items gives a precise unavailable response and never borrows unrelated questions.

There is no public or service-role write RPC for creating, editing, revoking or enabling course content. These are reviewed administrative database operations. Revocation is one-way in this version. A corrected or reassigned question needs new content and a new independently reviewed receipt; expanding/changing the immutable version-1 catalog requires another reviewed schema/content version.

Completed activity history remains truthful about what was recorded, even if content later becomes unavailable. It does not imply that the user can replay revoked content. `reset` deletes only the requesting account's sessions/items/review queue, and unit completion is derived from those records. Deleting an Auth account cascades its learning history. Neither action deletes the shared curriculum ledger, catalog or question source.

## Validation entry points

- `node --test tests/premium_training_edge_test.mjs`
- `deno check --no-config --no-remote supabase/functions/premium-training/index.ts`
- `psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/premium_training_units_db_fixture.sql` against a new disposable PostgreSQL database. This includes the entire previous training fixture; do not run the two entry points in the same database sequentially.

The fixture's question content, agents, receipts and hashes are explicitly synthetic test records. Passing tests validates implementation behavior; it does not approve the real course pack or prove the provenance of production review evidence.
