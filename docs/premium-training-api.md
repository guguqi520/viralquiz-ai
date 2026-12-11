# Premium training API

This additive service teaches and records practice against approved ordinary Premium questions. It changes no prices, payments, entitlements or legacy game routes. The versioned course extension adds a separately reviewed private curriculum ledger; it does not change either existing human/daily review branch or daily automation policies. Design SQL requires independent review and a passing disposable PostgreSQL fixture before installation. Installing the unit schema does not publish questions or enable a unit.

## Course extension and verified baseline — 11 December 2026

The prior v2 deployment installed six matched Logic/Numbers units and their independently reviewed 60-exercise private pack. Production reads verified six enabled 5+5 pools, current source/assignment receipts, English/Simplified Chinese availability, and unchanged legacy inventory, review gates and daily policy. The same real pack passed 120 bilingual `get`/`answer` pairs in an isolated database. These checks do not establish a completed real paid-account browser session.

This source extension adds twelve unit definitions for Patterns, Probability, Planning and Word reasoning, bringing the supported catalog to **18 units across six tracks**. `premium-training-all-tracks-v1.sql` is a new additive migration; the previously applied unit migration is preserved. The new twelve rows are installed **disabled**, with no new question, review, assignment, training-history, billing or daily-policy write. Availability requires a separately sealed, independently reviewed 120-question append import. The intended full catalog contains 180 distinct questions, each in English and Simplified Chinese; this is a deployment target until the reviewed import and live verification are recorded.

Each unit keeps five guided questions and five separate checkpoint questions. Mixed-track practice remains available separately and cannot complete a course unit. Public methods/examples make no training API write. All paid payloads, answer keys and actual review evidence stay outside public assets and the public repository. See [the roadmap](premium-learning-roadmap.md) for product scope and [the installation manifest](premium-training-units-installation-review.md) for the exact schema/import boundary.

## Public contract

POST `/functions/v1/premium-training` with a verified account bearer token and JSON. Exact accepted origins are the production website `https://playviralquiz.com`, Android `https://localhost` and the configured iOS WKWebView origin `capacitor://localhost`. The merged iOS preview uses that exact local origin; host, port, scheme and trailing-slash variants remain rejected. Origin is not authentication. Native-origin tests verify preflight handling, verified Auth identity and the unchanged private entitlement gate; they do not establish a completed real paid-account iOS training session. Unknown fields, caller-provided identity and score are rejected. Bodies are limited to 800 bytes. The edge reads the actual user from Auth and injects that ID into the service-only gateway.

| Action | Exact additional fields | Response |
| --- | --- | --- |
| `overview` | `locale` | `tracks`, `units`, `totals`, `active_session`, `measurement`; additive `capabilities` when supported |
| `start` | `track`, `mode`, `locale`, `request_id` (fresh UUID); optional `unit_id` | `session` |
| `get` | `session_id`, `question_id` | `session`, sanitized `question`, `hints_used`, `can_hint`, `first_exposure`, `revealed_hints`, `answer` |
| `hint` | `session_id`, `question_id`, `hint_index` (1–3) | One `hint`, `hint_index`, `hints_used` |
| `answer` | `session_id`, `question_id`, `selected_index` (0–3), `confidence` (`sure` or `unsure`) | `is_correct`, `correct_index`, `explanation`, confidence/hint/exposure flags, `review_due_at`, `session` |
| `reset` | `confirmation: "RESET_MY_TRAINING"` | `reset: true` |

Every successful result has `ok:true`. Every failure has `ok:false,reason`. `session` contains `id`, `track`, `mode`, `locale`, `question_ids`, `answered_count`, `completed_at`, `expires_at`. The returned question count is authoritative: learn, checkpoint and the optional unit-practice extension use five; review uses one to five due items. A session lasts at most 24 hours; a new successful start replaces an unfinished session. A start request UUID is idempotent within the same account and cannot be reused for another selection.

The unit extension adds `unit_id`, `unit_version`, `fresh_count`, and `repeat_count` to `session`. Track-only sessions have null unit fields. Fresh/repeat counts are fixed when the session starts; they do not decrease as the player opens its questions. Old sessions created before this extension have null fresh/repeat counts instead of fabricated historical values. A request UUID cannot be reused to switch between generic practice and a course unit. Only `start` accepts `unit_id`; later requests use the stored session assignment.

`question` contains only `question_id`, `locale`, `question`, `options`. No unopened hint or answer accompanies a fresh question. Previously opened hints may be returned on resume. An answered question can return its already-recorded grade after current authorization and source checks. The selected locale is locked when the session starts.

## Tracks and modes

The six track IDs are `logic`, `numbers`, `patterns`, `probability`, `planning`, `words`. The explicit `track_for_category` SQL mapping uses the current editorial categories and daily category metadata. Science, trivia, unknown and ambiguously mapped editorial categories are excluded. Number theory and combinatorial counting remain in Numbers, rather than being mislabeled as visual pattern skills. Exact optimization, scheduling, ordered tasks and route constraints map to Planning. Probability mechanisms map to Probability.

The eligible pool requires current approved publication and a current signed human review, daily independent machine review, or narrowly scoped independent curriculum review. Translated generic pools additionally require a current reviewed translation bound to the source snapshot. Current source/localization seals are captured with each selected item. No training request publishes questions. The course import procedure is an independently reviewed administrative operation, described in [the installation review manifest](premium-training-units-installation-review.md).

- **Learn:** prefer questions not previously opened in recorded training, diverse normalized templates, lower editorial difficulty and then daily source. This is a transparent selection heuristic, not calibrated adaptive difficulty. Existing content may be advanced; display mixed difficulty.
- **Checkpoint:** select only questions never previously opened in this account's recorded training. Hints are disabled. If fewer than five are available, return `track_content_unavailable` and the count; do not mix categories or silently repeat old items.
- **Review:** select one to five currently due items in the selected track and locale. Fewer than one gives `track_content_unavailable`. No fallback to unrelated questions.

These rules describe requests without `unit_id`. All dedicated course assignments are reserved from generic learn/checkpoint selections, including when a course is disabled or one of its reviews is revoked. Generic review may include a due course item if its unit, assignment, source and review are still current.

## Versioned course units

Version 1 defines the following metadata. The order is a recommendation; the service does not lock a unit behind prior completion or a score.

| Unit ID | Track | Position | Lesson ID | Recommended after |
| --- | --- | --- | --- | --- |
| `logic-ordering` | `logic` | 1 | `logic-order` | — |
| `logic-exclusion` | `logic` | 2 | `logic-exclusion` | `logic-ordering` |
| `logic-case-table` | `logic` | 3 | `logic-case-table` | `logic-exclusion` |
| `numbers-decomposition` | `numbers` | 1 | `numbers-split` | — |
| `numbers-compensation` | `numbers` | 2 | `numbers-compensation` | `numbers-decomposition` |
| `numbers-cycles` | `numbers` | 3 | `numbers-cycle` | `numbers-compensation` |
| `patterns-differences` | `patterns` | 1 | `patterns-gaps` | — |
| `patterns-interleaving` | `patterns` | 2 | `patterns-alternate` | `patterns-differences` |
| `patterns-rule-check` | `patterns` | 3 | `patterns-rules` | `patterns-interleaving` |
| `probability-counting` | `probability` | 1 | `probability-outcomes` | — |
| `probability-complement` | `probability` | 2 | `probability-complement` | `probability-counting` |
| `probability-two-draws` | `probability` | 3 | `probability-without-replacement` | `probability-complement` |
| `planning-routes` | `planning` | 1 | `planning-routes` | — |
| `planning-states` | `planning` | 2 | `planning-states` | `planning-routes` |
| `planning-scheduling` | `planning` | 3 | `planning-scheduling` | `planning-states` |
| `words-relations` | `words` | 1 | `words-analogy` | — |
| `words-quantifiers` | `words` | 2 | `words-qualifiers` | `words-relations` |
| `words-conditionals` | `words` | 3 | `words-conditionals` | `words-quantifiers` |

The first six units belong to immutable batch `logic_numbers_starter_v1`; the added twelve belong to `four_tracks_starter_v1`. A database constraint plus the receipt's unit/version/batch foreign key prevents moving a question between these batches. Metadata stays version 1; adding course definitions does not reset or reinterpret earlier progress.

A unit start selects the latest enabled version on the server and stores it on the session. Clients cannot provide `unit_version`. The supplied track must match the unit. A unit learn session uses exactly five ordered questions from its `guided` pool; a unit checkpoint uses exactly five ordered questions from its separate `checkpoint` pool. Each question ID belongs to only one pool and position across this catalog. Checkpoints disable hints, but can be repeated deliberately after all five items have been seen. A repeated question remains practice under the existing first-exposure rules. Unit review uses one to five currently due questions from either pool of that unit.

The separate checkpoint pool is reserved from other training starts. It is not an examination security boundary: legacy Premium games, outside solutions, and a history reset are outside this service's recorded exposure. UI language must say first **recorded training** exposure or repeat, never globally unseen or cheat-proof.

Unit practice initially supports only `en` and `zh-CN`. Other supported app locales return HTTP 409 `unit_locale_unavailable` for a unit start; the UI can offer an explicit language switch. An incomplete, disabled or currently unreviewed unit pool returns HTTP 409 `unit_content_unavailable`, with `available_count` when selecting a pool. The service never borrows another unit's questions, changes locale, or substitutes a generic track. These errors do not mean the membership has expired.

`overview.units` is an array of:

```json
{
  "id": "logic-ordering",
  "version": 1,
  "track": "logic",
  "position": 1,
  "lesson_id": "logic-order",
  "locales": ["en", "zh-CN"],
  "available_in_locale": true,
  "guided_count": 5,
  "checkpoint_count": 5,
  "guided_fresh_count": 5,
  "checkpoint_fresh_count": 5,
  "due_count": 0,
  "recommended_after": null,
  "guided_completed": false,
  "checkpoint_completed": false,
  "completed": false,
  "completed_at": null,
  "last_guided": null,
  "last_checkpoint": null,
  "first_checkpoint": null
}
```

This example is a response shape, not a claim about live inventory. `available_in_locale` means the locale is supported for the course; the count fields still determine whether a currently enabled and reviewed pool is usable. Inventory counts use the requested locale. `*_fresh_count` means not yet opened in recorded training **at the time of this overview**. Session fresh/repeat counts instead preserve that session's initial selection. An item's `first_exposure` is persisted on its first `get`, so resuming the same question does not change its classification. Replacing the session after opening an item does consume that exposure for the next session.

Each nonnull result summary has `session_id`, `completed_at`, `correct`, `total`, `fresh_count`, `repeat_count`, `independent_correct`, and `independent_attempts`. Results use actual persisted item grades and exposure flags. `first_checkpoint` is the first completed checkpoint for that unit version; a partially opened and replaced session does not become a completed result. `last_checkpoint` can show a later repeated round without overwriting the first result. Historical results are retained across locales.

The five-item checkpoint pool is finite. Once opened, those items remain repeat practice on later starts; no retake is presented as newly unseen. The UI refreshes `overview` after completion before presenting saved unit results. If that read fails, it offers a read-only refresh instead of showing an older result as the just-finished round. Recovering a saved answer or result does not replay `start`, `hint` or `answer` writes.

`guided_completed` and `checkpoint_completed` mean a corresponding five-question session finished. `completed` requires both, in either order and regardless of score. `completed_at` is when both first became complete. These fields are derived from durable sessions and item records, so a reset/account deletion cannot leave a separate progress record behind. Completion is a learning activity milestone, not mastery, a pass mark, or a calibrated improvement measurement.

The initial support interval is one day. Successful, unhinted, confident answers at or after the scheduled review advance the product schedule through 3, 7 and 14 days. Wrong, hinted or uncertain answers return to one day. Correct early repeated practice does not push the existing due date further away. These intervals are a **product heuristic**, not an individually validated memory model. No immediate answer is labeled mastery.

## Honest progress

`tracks` is an array with `id`, `available_count`, `fresh_count`, `due_count`, `independent_attempts`, `independent_correct`, `practice_attempts`, `completed_sessions`. Availability/fresh counts describe the generic start pool; due counts may include eligible course items. Availability and due counts use the requested locale. Historical attempts span generic/course training sessions and locales and count recorded server grades.

An independent attempt means **a confident first recorded training exposure without a hint**. The player must choose `sure`; an `unsure` answer remains practice even when correct. Confidence never rewrites whether the selected answer was correct. It affects the evidence category and next review date. Repeated, assisted or uncertain attempts count as practice. `totals` has `completed_sessions` and `answered_questions`. There is no IQ, brain age, medical outcome, population percentile or broad cognitive score. Question difficulty is mixed, so raw percentages cannot establish improvement across different pools. The first-exposure claim applies only to this service's recorded exposure; legacy games, external solutions and resets are outside its observation. This is not exam anti-cheat.

## Ongoing unit practice — additive extension

The `premium-training-practice-v1.sql` extension adds a private ongoing-practice bank for the existing eighteen unit IDs. Its installation and the separate reviewed content import are independent release steps; a client with the new code does not imply that either step has happened. This extension does not introduce new course units, a protected follow-up mode, a daily generation promise, or a daily practice limit.

An upgraded `overview` advertises `capabilities: {"unit_practice": true}`. Each unit adds `practice_available` (at least five eligible questions for the selected locale), `practice_fresh_available` (at least one eligible base problem is unexposed in recorded training), and `last_practice` (a completed-result summary with the same fields as `last_guided`). Missing capability is normal for an older backend: the new client keeps the original course flow and omits the ongoing-practice entry. It does not probe `start` to discover support.

The new request is:

```json
{
  "action": "start",
  "track": "logic",
  "mode": "practice",
  "locale": "en",
  "request_id": "00000000-0000-4000-8000-000000000001",
  "unit_id": "logic-ordering"
}
```

The UUID above is an illustrative request identity; callers generate a fresh UUID for a new round. `practice` requires a matching `unit_id`. It cannot run as a generic track mode or fall back to a fixed guided/checkpoint pool. The current unit languages remain English and Simplified Chinese. Fewer than five eligible practice items returns HTTP 409 `practice_content_unavailable`; the client explains availability without treating it as an expired membership. The UI removes a stale practice button until the next successful overview refresh. If the same content error occurs during a practice `get`, `hint` or `answer`, the client clears the private question and returns to that unit instead of offering a connection-error reload loop. Transient connection failures retain read-only recovery. Fixed guided/checkpoint controls remain separate.

Selection prioritises unexposed base problems and diverse families within the requested unit. Previously exposed variants can be included after fresh choices; exhaustion of fresh items is not a paid access lock. The UI clearly offers repeat practice when no fresh base remains and displays the actual session `fresh_count`/`repeat_count` after selection. On each `get`, the persisted `first_exposure` distinguishes an item counted as new in recorded training from review or a familiar variant. No raw practice-bank total is shown in the new entry. Recorded exposure does not establish that a user has never seen equivalent material outside this service.

Practice permits the existing hint ladder and uses the existing `get`, `answer` and due-review operations. It can be resumed from `active_session` with no new start. A completed practice round appears as `last_practice`; it cannot mark `guided_completed` or `checkpoint_completed`, reset original completion, or replace `first_checkpoint`. Completed results are read back from overview before display, including after answer-response recovery. A practice start, hint or answer is never automatically replayed by the transport.

The unit's fixed checkpoint bank remains separate from ongoing practice. This first extension does not implement the future protected-follow-up forms described in the content expansion plan. Client copy must describe only actually available practice, not the planned 1,500-item capacity or unpublished future units.

## Ownership, concurrency and deletion

All new tables live in `premium_learning`, with RLS and FORCE RLS and all direct browser/service-role table grants revoked. Only the public service gateway is granted to `service_role`; it also rejects an end-user JWT context. Both Auth and the database require a confirmed user. Every data operation is serialized by an account-specific transaction advisory lock.

Each get/hint/answer requires the same account/session/question and the next question in the session order (or an already answered item). Source and selected translation rows are locked for a stable read while the existing localized game RPC independently checks current entitlement, publication, review and grading. Hint indices are sequential and replay-safe. A repeated identical answer returns its existing result; a changed selection/confidence is rejected. Answer retries must never create a second attempt. Current entitlement/source checks also apply to retries.

Course actions additionally recheck and share-lock the enabled unit, immutable mapping and nonrevoked curriculum receipt. The mapping must match the session's unit/version, expected pool and source hash. This also applies when generic review serves a course question. A revoked review or changed source cannot be used by a previously selected session. Unit metadata is immutable within its version, except for operational enable/disable. Review receipts allow only one-way revocation; changing content or assignment requires separately reviewed new content/version.

The UI must display a concrete confirmation before `reset`. Reset deletes only that user's training sessions, item records and review queue; it preserves billing, approved content, account preferences and other users. Confirmed users can reset after membership expiry. The single request-limit record is retained to prevent reset-based rate bypass, and is deleted with the Auth account. All learning history cascades when the Auth account is deleted. This initial version retains learning records until reset/account deletion; no time-based deletion promise is made.

Rate limits are 300 gateway calls in five minutes and 120 session starts in 24 hours. Counters belong to the verified account, not a caller ID. Retrying start/hint/answer with the same fields is safe. Reads return private/no-store headers. No training payloads or tokens are logged.

## Validation

Run `node --test tests/premium_training_edge_test.mjs tests/premium_training_course_contract_test.mjs` for strict request shapes, verified Auth injection, origins, byte limits, clean error handling and transport failures.

Run `psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/premium_training_all_tracks_db_fixture.sql` against a **new disposable empty PostgreSQL database**. This combined fixture includes both original training and six-unit suites, seeds an existing synthetic 60-question course plus completed progress, and then applies the real additive eighteen-unit extension. It asserts every prior row in the catalog, reviews, mappings, source bank, learning history, daily records, gates and fixture entitlements remains identical. It then tests all twelve added units in both five-question modes and both supported languages (48 completed rounds), with unavailable languages, fixed pools, cross-locale repeat counts, checkpoint hints, saved first/latest results and revocation. Do not run these fixture entry points sequentially in the same database; the combined entry point already includes its predecessors.

The original suite covers approved track selection, per-locale availability, ownership, order, hint leakage/replay, source-authoritative grades, answer idempotence, honest first-exposure counts, checkpoint shortages, one-item review, 1/3/7/14-day scheduling, entitlement/source revocation, account-only reset, cascade deletion and database privileges. The unit suite adds disabled-by-default installation, immutable catalog/review/mapping behavior, unit/pool/version/source binding, EN/ZH availability, generic pool exclusion, same-session resume, partially exposed checkpoint restarts, fully repeated checkpoints, first/latest saved results, completion, generic/unit due review, review revocation and derived-progress deletion. Both suites contain only explicitly synthetic data and evidence; they never contact payment providers or production.

Separately from those public synthetic fixtures, the actual reviewed 60-exercise private pack was imported into a disposable database and exercised through 120 bilingual `get`/`answer` pairs. The real payloads, answer keys and review proofs remain private. Following production installation/import, read-only checks confirmed the six enabled 5+5 units, EN/ZH-only inventory, matching current receipts and unchanged prior locale-eligibility hashes, review gates and daily policy. These are distinct checks; they do not document a completed real paid-account end-to-end session.

## Eligibility lookup performance

Read-only production profiling on 11 December 2026 found the original correlated editorial-candidate lookup scanned the same 1,068 candidate rows once for each of 1,154 approved questions. The original English SELECT took 7,353.734 ms and 3,618,406 shared block hits in that observation. The candidate replacement groups editorial metadata once, then joins using the same exact English and Chinese stems. Its corresponding SELECT took 720.279 ms and 23,397 shared block hits. These are individual database observations, not a client latency guarantee.

Bidirectional `EXCEPT ALL` comparisons over every returned column showed identical old/new results: English 1,069 rows, Spanish 15 rows, zero differences in either direction. Source review, translation approval, source/localization hashes, daily-source precedence, ambiguous-category exclusion and minimum editorial difficulty remain unchanged. No materialized view, persistent cache, index or privilege expansion is introduced. `MATERIALIZED` here lasts for one query, so each request still evaluates current data.

`supabase/design/premium-training-eligibility-optimization-v1.sql` is the additive replacement for an existing installation. The foundation SQL includes the same helper body for fresh installations. The disposable fixture also applies the replacement and checks same-track aliases, conflicting mappings and nonmatching Chinese stems. See PostgreSQL's [CTE materialization documentation](https://www.postgresql.org/docs/current/queries-with.html#QUERIES-WITH-CTE-MATERIALIZATION) for the query-level behavior.
