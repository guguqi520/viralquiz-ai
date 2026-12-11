# Ongoing unit practice: additive installation contract

This release adds method-specific ongoing practice to the existing 18 course units. It does not add new course IDs, advanced stages, a protected follow-up mode, automatic generation, billing changes, or an inventory promise.

## Dependencies and order

The SQL design `supabase/design/premium-training-practice-v1.sql` requires the existing `premium-training-all-tracks-v1.sql` installation. Install the additive schema and gateway before the updated edge handler and client. The new table is empty after schema installation, so the UI receives capability support but no unit advertises practice until an independently reviewed bank has been imported.

The SQL runs in one transaction with bounded lock and statement timeouts. It does not modify existing course assignments, source content, completion rows, release switches, daily-generation policies, or entitlements. The existing `learn`, `checkpoint`, and `review` requests retain their meaning. Practice requires a recognised unit ID and uses the latest enabled version of that same unit.

## Private import contract

One immutable `premium_learning.practice_reviews` row is both the review receipt and the unit assignment. It references `general_content.questions` and `(unit_id, unit_version)` in the existing course catalog. Required assignment fields are:

```text
unit_id, unit_version=1, pool=practice, family_id,
base_problem_id, stage=foundation, question
```

The canonical assignment JSON must contain exactly these keys and agree with the separately canonicalised complete bilingual candidate. The batch is `foundation_practice_v1`; the approval source is `ai_independent_practice_review_v1`. Question IDs use `gq-practice-` followed by 24 hexadecimal content-identity characters; the offline validator must bind that ID to the exact candidate content. The SQL receipt also requires the existing full SHA-256 source, payload, and assignment hashes; distinct author, independent blind-solver, and editorial evidence IDs/agent IDs/hashes; the matching independent answer; and all required review checks.

`family_id` and `base_problem_id` allow lowercase letters, digits, `.`, `_`, `:`, and `-`, with lengths of 3–160 characters and an initial alphanumeric character. Base IDs represent the same underlying problem across translations or parameter variants. A family identifies related reasoning structure and supports varied selection; it does not represent a validated cognitive ability score.

The source row must be published through the existing review gate with `reviewed_at` equal to the receipt's `approved_at`. No ordinary human or daily-machine approval can act as an alternative approval path for a practice ID. Receipt mutation or deletion is rejected; only one-way revocation is allowed. The current candidate shape and foundation difficulty are enforced. None of these database structural checks substitutes for actual independent question/content review.

Private payloads and evidence must remain outside the public Git repository, static website, and native app assets. The SQL design and synthetic test fixtures contain no production questions.

## Selection, records, and API contract

`overview.capabilities.unit_practice` is true. Each unit exposes `practice_available` (at least five eligible distinct base problems), `practice_fresh_available`, internal count fields, and `last_practice` using the existing unit result-summary shape. Public UI should use the booleans and result summary, not present bank totals.

`start` accepts mode `practice` only with an existing `unit_id`. It selects five items from that exact reviewed method pool, preferring previously unseen base problems and family diversity. A round never contains two variants of the same base problem. Freshness is tracked across languages by a private item snapshot of the base identity and reviewed assignment hash. The existing session `fresh_count` and `repeat_count`, and question `first_exposure`, remain available. Exhausted fresh inventory may be replayed with honest repeat counts. Fewer than five eligible bases returns `practice_content_unavailable` (HTTP 409 at the edge), and does not supersede an existing active session.

Practice supports the existing progressive hints, server grading, owned-session resume, idempotency, and due-review queue. It does not mark the guided lesson or checkpoint complete. Session actions recheck the current entitlement, enabled unit, exact content hash, and current immutable review assignment. Existing course completion and first-checkpoint records remain unchanged.

The original measurement scope remains `recorded_training_only` / `confident_first_training_exposure_without_hints`. Exposure records are not evidence about everything a person has seen elsewhere, and no general intelligence or calibrated mastery claim is added.

## Dedicated bank separation

The ordinary question index and localized list/count exclude both fixed course assignments and the ongoing-practice bank. The public service-only ordinary read, answer, and localized endpoints reject known `gq-course-` and `gq-practice-` IDs. This prevents obtaining dedicated-bank hints/solutions through ordinary quiz endpoints without the training session recording the action.

The training gateway uses private `SECURITY INVOKER` reader, grader, and localization helpers after its owned-session and assignment checks. These helpers enforce the content release gate, server-only context, and a positively confirmed entitlement; a NULL entitlement result fails closed. The helpers are not granted to `anon`, `authenticated`, or `service_role`; direct schema/table access is also revoked, and the new table forces RLS. Only the existing service-only public gateway can run the recorded training flow. Ordinary approved questions retain their existing bilingual get/answer behavior.

## Verification

`tests/premium_training_practice_db_fixture.sql` runs the prior training suites in a disposable database, preserves existing row snapshots across the migration, and then uses clearly synthetic practice receipts to verify:

- private grants and forced RLS;
- empty-bank capability handling and exact unit/language boundaries;
- discovery exclusion and denial of known dedicated IDs through ordinary endpoints;
- continued ordinary read/grading and original course roundtrips;
- unseen-first base selection, family diversity, cross-language exposure, repeat counts, and existing review scheduling;
- current entitlement, cross-account denial, answer/hint privacy, idempotency, and failed-start preservation;
- closed content gates, NULL entitlement results, and authenticated-context denial on ordinary entry points;
- unchanged old completion plus absence of false course completion from practice;
- approved-source rewrite rejection, changed-source denial, immutable assignments, and receipt revocation.

`tests/premium_training_practice_edge_test.mjs` verifies exact new request validation, rejection of caller-selected question/family/score fields, verified identity forwarding, the HTTP 409 shortage response, and pre-RPC authentication boundaries. The existing edge and course contract suites also run unchanged.

The fixture is for an isolated empty database only. It must never be run against production. Production release requires executing the reviewed additive design, importing actual independently reviewed content, and checking the live schema/functions and content counts. These installation notes do not claim deployment has already occurred.
