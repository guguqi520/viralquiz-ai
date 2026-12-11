# Premium training API

This additive service teaches and records practice against existing approved ordinary Premium questions. It changes no prices, payments, grants, source approvals or legacy game routes. The design SQL requires review and a passing disposable PostgreSQL fixture before installation.

## Public contract

POST `/functions/v1/premium-training` with a verified account bearer token and JSON. Exact accepted origins are the production website and the existing Android `https://localhost` origin. Origin is not authentication. Unknown fields, caller-provided identity and score are rejected. Bodies are limited to 800 bytes. The edge reads the actual user from Auth and injects that ID into the service-only gateway.

| Action | Exact additional fields | Response |
| --- | --- | --- |
| `overview` | `locale` | `tracks`, `totals`, `active_session`, `measurement` |
| `start` | `track`, `mode`, `locale`, `request_id` (fresh UUID) | `session` |
| `get` | `session_id`, `question_id` | `session`, sanitized `question`, `hints_used`, `can_hint`, `first_exposure`, `revealed_hints`, `answer` |
| `hint` | `session_id`, `question_id`, `hint_index` (1–3) | One `hint`, `hint_index`, `hints_used` |
| `answer` | `session_id`, `question_id`, `selected_index` (0–3), `confidence` (`sure` or `unsure`) | `is_correct`, `correct_index`, `explanation`, confidence/hint/exposure flags, `review_due_at`, `session` |
| `reset` | `confirmation: "RESET_MY_TRAINING"` | `reset: true` |

Every successful result has `ok:true`. Every failure has `ok:false,reason`. `session` contains `id`, `track`, `mode`, `locale`, `question_ids`, `answered_count`, `completed_at`, `expires_at`. The returned question count is authoritative: learn and checkpoint use five, review uses one to five due items. A session lasts at most 24 hours; a new successful start replaces an unfinished session. A start request UUID is idempotent within the same account and cannot be reused for another selection.

`question` contains only `question_id`, `locale`, `question`, `options`. No unopened hint or answer accompanies a fresh question. Previously opened hints may be returned on resume. An answered question can return its already-recorded grade after current authorization and source checks. The selected locale is locked when the session starts.

## Tracks and modes

The six track IDs are `logic`, `numbers`, `patterns`, `probability`, `planning`, `words`. The explicit `track_for_category` SQL mapping uses the current editorial categories and daily category metadata. Science, trivia, unknown and ambiguously mapped editorial categories are excluded. Number theory and combinatorial counting remain in Numbers, rather than being mislabeled as visual pattern skills. Exact optimization, scheduling, ordered tasks and route constraints map to Planning. Probability mechanisms map to Probability.

The eligible pool requires current approved publication and its signed human or independent machine review predicate. Translated pools additionally require a current reviewed translation bound to the source snapshot. Current source/localization seals are captured with each selected item. No new question publication occurs.

- **Learn:** prefer questions not previously opened in recorded training, diverse normalized templates, lower editorial difficulty and then daily source. This is a transparent selection heuristic, not calibrated adaptive difficulty. Existing content may be advanced; display mixed difficulty.
- **Checkpoint:** select only questions never previously opened in this account's recorded training. Hints are disabled. If fewer than five are available, return `track_content_unavailable` and the count; do not mix categories or silently repeat old items.
- **Review:** select one to five currently due items in the selected track and locale. Fewer than one gives `track_content_unavailable`. No fallback to unrelated questions.

The initial support interval is one day. Successful, unhinted, confident answers at or after the scheduled review advance the product schedule through 3, 7 and 14 days. Wrong, hinted or uncertain answers return to one day. Correct early repeated practice does not push the existing due date further away. These intervals are a **product heuristic**, not an individually validated memory model. No immediate answer is labeled mastery.

## Honest progress

`tracks` is an array with `id`, `available_count`, `fresh_count`, `due_count`, `independent_attempts`, `independent_correct`, `practice_attempts`, `completed_sessions`. Availability and due counts use the requested locale. Historical attempts span training sessions/locales and count recorded server grades.

An independent attempt means **a confident first recorded training exposure without a hint**. The player must choose `sure`; an `unsure` answer remains practice even when correct. Confidence never rewrites whether the selected answer was correct. It affects the evidence category and next review date. Repeated, assisted or uncertain attempts count as practice. `totals` has `completed_sessions` and `answered_questions`. There is no IQ, brain age, medical outcome, population percentile or broad cognitive score. Question difficulty is mixed, so raw percentages cannot establish improvement across different pools. The first-exposure claim applies only to this service's recorded exposure; legacy games, external solutions and resets are outside its observation. This is not exam anti-cheat.

## Ownership, concurrency and deletion

All new tables live in `premium_learning`, with RLS and FORCE RLS and all direct browser/service-role table grants revoked. Only the public service gateway is granted to `service_role`; it also rejects an end-user JWT context. Both Auth and the database require a confirmed user. Every data operation is serialized by an account-specific transaction advisory lock.

Each get/hint/answer requires the same account/session/question and the next question in the session order (or an already answered item). Source and selected translation rows are locked for a stable read while the existing localized game RPC independently checks current entitlement, publication, review and grading. Hint indices are sequential and replay-safe. A repeated identical answer returns its existing result; a changed selection/confidence is rejected. Answer retries must never create a second attempt. Current entitlement/source checks also apply to retries.

The UI must display a concrete confirmation before `reset`. Reset deletes only that user's training sessions, item records and review queue; it preserves billing, approved content, account preferences and other users. Confirmed users can reset after membership expiry. The single request-limit record is retained to prevent reset-based rate bypass, and is deleted with the Auth account. All learning history cascades when the Auth account is deleted. This initial version retains learning records until reset/account deletion; no time-based deletion promise is made.

Rate limits are 300 gateway calls in five minutes and 120 session starts in 24 hours. Counters belong to the verified account, not a caller ID. Retrying start/hint/answer with the same fields is safe. Reads return private/no-store headers. No training payloads or tokens are logged.

## Validation

Run `node --test tests/premium_training_edge_test.mjs` for strict request shapes, verified Auth injection, origins, byte limits, clean error handling and transport failures.

Run `psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/premium_training_db_fixture.sql` against a **new disposable empty PostgreSQL database**. The fixture applies the real dependency SQL, then the real training design. It tests approved track selection, per-locale availability, ownership, order, hint leakage/replay, source-authoritative grades, answer idempotence, honest first-exposure counts, checkpoint shortages, one-item review, 1/3/7/14-day scheduling, entitlement/source revocation, account-only reset, cascade deletion and database privileges. It contains synthetic data and never contacts payment providers or production.

## Eligibility lookup performance

Read-only production profiling on 11 December 2026 found the original correlated editorial-candidate lookup scanned the same 1,068 candidate rows once for each of 1,154 approved questions. The original English SELECT took 7,353.734 ms and 3,618,406 shared block hits in that observation. The candidate replacement groups editorial metadata once, then joins using the same exact English and Chinese stems. Its corresponding SELECT took 720.279 ms and 23,397 shared block hits. These are individual database observations, not a client latency guarantee.

Bidirectional `EXCEPT ALL` comparisons over every returned column showed identical old/new results: English 1,069 rows, Spanish 15 rows, zero differences in either direction. Source review, translation approval, source/localization hashes, daily-source precedence, ambiguous-category exclusion and minimum editorial difficulty remain unchanged. No materialized view, persistent cache, index or privilege expansion is introduced. `MATERIALIZED` here lasts for one query, so each request still evaluates current data.

`supabase/design/premium-training-eligibility-optimization-v1.sql` is the additive replacement for an existing installation. The foundation SQL includes the same helper body for fresh installations. The disposable fixture also applies the replacement and checks same-track aliases, conflicting mappings and nonmatching Chinese stems. See PostgreSQL's [CTE materialization documentation](https://www.postgresql.org/docs/current/queries-with.html#QUERIES-WITH-CTE-MATERIALIZATION) for the query-level behavior.
