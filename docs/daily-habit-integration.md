# Daily habit integration candidate

## Status and scope

This is a source audit and an integration design, prepared against source commit
`448ecd0af1ad608f491116d8cd63e1c8cfb87e49`. The accompanying
[`daily-habit-v1.sql`](../supabase/design/daily-habit-v1.sql) is a private schema
candidate outside the migration directory and intentionally ends in `ROLLBACK`.
It has not been applied to PostgreSQL. It creates no callable API and is not a
working daily challenge backend.

The deliverable can demonstrate the separately implemented rules and interaction
preview. A claim that account history, five-question completion, streaks or
rewards are live requires an actual authenticated question service, reviewed
content import, transactional answer submission and persistent state. A local
preview must label its state as a simulation and must not award an account badge.

The recommended service is a free, account-owned five-question journey. Its day
comes from an account's saved, validated IANA timezone. The existing shared daily
publication date remains a content-release label; it must not become this
feature's user calendar. Do not infer a timezone from language, IP or country or
display a city/location as part of a public streak.

This work reuses the existing daily content pipeline. It introduces no producer,
OpenAI request, scheduler, notification job, generation budget, membership grant,
course system or payment change. The existing daily producer's configured targets
are **50 Free and 100 Premium**; targets are not evidence that a particular day's
content has been accepted, published or translated.

## What can be reused

| Existing surface | Existing evidence and limit | Integration decision |
| --- | --- | --- |
| `daily.js` / `index.html` | Five-question rounds and client result UI. Shared publication/fallback selection can repeat. | Keep the old game separate; reuse presentation patterns after introducing real server sessions. |
| `free-library-player.js` | Browser-local seen IDs and a pool wraparound when unseen rows run out. Extended locales use the local template bank. | Do not treat this as account history or reuse its repeat fallback for the new journey. |
| `player-client.js` / `player-analytics` | Verified-account aggregate usage, counters and a client `completed` flag; no assigned question IDs or per-question grading. | Reuse Auth/refresh/account fencing patterns. Do not turn analytics finish events into completion proof. |
| `premium_learning.sessions/items` | Owned sessions, per-user transaction lock, source/locale hash binding and reviewed-content checks. | Reuse the implementation pattern, retaining all Premium entitlement and age checks in the existing service. |
| `daily_question_pipeline.py` / `daily_free_publication.py` | Existing reviewed Free producer, immutable accepted records, publication materialization and deployment verification. | Add a bounded idempotent Free projection after successful publication verification. No additional generation job. |

The ordinary result flow calls `VQPlayer.end(true)` from the local UI. In
`free-library-player.js`, `advance()` does so after local answers reach the end of
the round. `player-client.js` sends `round_id`, `sequence`, counts and a boolean,
not canonical question assignments. The existing analytics SQL accepts the
client's finish boolean and does not prove five assigned questions were answered.
Those events are useful usage measurements, not an authority for streak credit.
The analytics retention helper also prunes old rounds; a lifetime canonical
reservation ledger must not inherit that retention rule.

The existing Premium design serializes changes with `pg_advisory_xact_lock`,
checks session ownership, and binds items to source and locale hashes. The latest
course localization migration adds further assignment/approval checks. A new
Free service should follow those safety patterns without calling a Premium
gateway with relaxed authorization or importing private `gq-*` questions.

## Content supply and canonical identity

### Continuing supply: the existing reviewed daily Free pipeline

The authoritative generated identity already exists:

1. `general_content.daily_accepted_questions_v1` records `question_id`, `tier`,
   full `payload_sha256`, immutable `question_data` and review evidence.
2. The acceptance gateway computes the digest from the UTF-8 bytes of PostgreSQL
   `(question_data - 'id')::text`. The Free ID is `fq-auto-` followed by the first
   32 hexadecimal characters of that digest. Premium uses a different `gq-auto-`
   namespace and remains in the existing private system.
3. `prevent_daily_content_rewrite_v1` protects accepted question/review content
   from rewriting. `daily_free_publication.archive_record()` retains the actual
   `fq-auto-*` IDs in `free-daily-archive/YYYY-MM-DD.json`, together with the
   reviewed bilingual question, explanation, category and difficulty.
4. `daily_free_publication.verify_deployment()` matches the expected archive,
   deployed commit, catalog manifest and shard digests, and confirms that all
   accepted Free rows are present. Only then does the existing worker invoke
   `mark_free_published` with the accepted IDs and verified release reference.

The new projection should consume **only** these already accepted and published
Free records. A candidate next step in the existing worker, after successful
publication marking, can invoke a new narrowly authorized import operation with
the publication day and verified receipt. The operation must join the existing
accepted records server-side, recheck `tier='free'`, ID/hash agreement, exact
review evidence, non-null publication and matching release reference, and compare
the deployed Free representation to the expected transformation. It must not
accept question bodies or arbitrary approval flags from a player request.

An import failure leaves that batch unavailable to the habit service. An
idempotent retry of this projection reuses the same accepted IDs and source
hashes; it does not regenerate questions, spend more OpenAI budget, or reverse a
successful existing website publication. The projection can be backfilled from
previously verified published batches through the same reviewed path. Do not
blindly replay historical production jobs.

The public archive is a useful mapping artifact, but it omits fields needed to
recreate the entire accepted payload hash. Use the existing private accepted
record to verify the full digest, and the public archive/deployment receipt to
verify the released representation. Do not assume a JavaScript serialization or
a hash of the flattened public question equals the accepted PostgreSQL digest.
Generate en/zh locale payloads from the structured paired options, retaining the
accepted original answer index; avoid reparsing display strings separated by `|`.

The other five currently supported locales require separately reviewed
translations, bound to the same `fq-auto-*` canonical and current source hash.
Fifty Free or one hundred Premium generations do not imply seven-language or
ten-language readiness. Availability is counted for the requested locale only.
The existing 100 Premium outputs also do not automatically become curriculum
assignments; curriculum mapping remains in the existing course system.

### Current public source snapshot

The following counts describe the audited repository bytes, not live production
delivery status or the eventual size of a continuously replenished pool.

| Public source | Available source rows in this snapshot | Canonical treatment |
| --- | --- | --- |
| `localized-questions.js` | 158 slots in each of seven locales, 1,106 locale rows, 62 category/mechanism combinations. Categories: logic 35, math 48, patterns 35, science 20, words 20. | Persist `free-local-v1:<category>:<mechanism>:<index>` from the explicit source slot. These are practice variations, not 158 independently authored concepts. |
| Legacy public shard inputs | 735 deduplicated bilingual rows: logic 307, trivia 128, visual 126, featured 85, AI 89. 93 exact duplicate source rows and 10 non-scored rows are excluded by the builder. | A later importer must preserve a reviewed identity mapping. This is not a seven-language 735-question pool. |
| Existing immutable daily Free archive | The snapshot includes one 50-row archive with unique `fq-auto-*` IDs. Its content is already represented in the deduplicated public catalog, so do not add 50 to the 735 count again. | Prefer the retained accepted source ID over a new shard/display ID. Future accepted published batches replenish this namespace. |

`localized-questions.js` has SHA-256
`01ed0ed54538e63691c0dc810462a38eb00d5e872d0d4d5887bfc6a869e7151b`
at the audited commit. It can seed a seven-language pilot, after a distinct import
approval tied to exact source bytes and every locale payload. It is not the
long-term supply plan. With only these static slots and no replenishment, five
previously unallocated slots per round would permit at most 31 complete rounds;
requiring one from each category would reduce that bound to 20. Reservations,
withdrawals and prior exposure can reduce those numbers. Existing and future
published Free imports extend supply in the locales actually reviewed.

Do not use these values as canonical IDs:

- `daily-status.json.general_ids`: the publisher hashes publication ID and row
  position, and `dailyValidateGeneralOnly()` drops the IDs before play. They are
  publication references, not permanent question identities.
- The outer `getRows()` ID: it includes a page/category alias. Use the underlying
  source slot or accepted `fq-auto-*` ID instead.
- Shard-only `category-<20-hex-fingerprint>` IDs for already generated records:
  `free_catalog_shards.py` derives them from wording/options/index and discards
  the archive ID while flattening rows. Map them back to their accepted Free ID
  if other surfaces later participate in the same history.
- Translated text, display order, publication date or a new Git commit: none
  should create a fresh question identity.

Locale rows may have different original option order and answer index. The local
template factory deterministically shuffles using its locale-specific ID, and
word questions can adapt the underlying words by language. Review each locale's
own answer, then store a server-held display-to-original permutation per session.
Never copy an English answer index into a separately shuffled translation.

Editorial corrections need an explicit existing-canonical mapping. A new
content hash or a newly accepted replacement ID must not silently clear exposure
to the same underlying question. The candidate keeps canonical identity separate
from `source_question_id` and revision hash for this reason. Semantic similarity
across two independently generated IDs requires editorial deduplication; a
unique database key alone cannot establish semantic novelty.

## Private storage candidate

The design contains an import ledger, canonical questions, approved source
revisions, reviewed locale revisions, account state, sessions, five-position
items, canonical reservations, completed days and cosmetic rewards. Every table
has RLS enabled and forced, with no direct grants or policies for `anon`,
`authenticated` or `service_role`. There is no callable writer yet.

The concrete schema constraints cover:

- `(user_id, canonical_id)` uniqueness across locales and content revisions;
- `(user_id, request_id)` start idempotency and one open session per account;
- composite owner/session/locale foreign keys, bounded positions and distinct
  questions within a session;
- exact source and locale payload digest bindings, disabled imports by default,
  and one enabled source/locale revision at a time;
- a valid four-option permutation and matching recorded display/original index;
- one completion per account day, referencing a completed session with the same
  owner and day;
- one grant per account/reward key, independent of rule-version changes.

Several essential invariants span rows or depend on current time. They are
explicitly **not** proved by this DDL: exactly five inserted items, complete
content shape/approval, five submitted answers, current account day, fresh Auth,
correct grading, rate limiting and streak arithmetic. PostgreSQL `CHECK`
constraints cannot safely query other rows. These require the reviewed
transactional gateway and real concurrency fixtures before installation.

The design reserves all five canonicals when a session is created. Reservation
does not claim the user viewed them. Resuming the same session is permitted;
every repeated start for its compatible open journey must return that session,
not consume five more slots. Creating a new session cannot reassign reserved
canonicals. Abandoned/withdrawn sessions do not silently clear the ledger, so a
reservation can consume even the four questions that were never shown. This is
a conservative candidate boundary, not proof of actual viewing. Any later
policy for releasing an unissued reservation
needs separate concurrency proof. The candidate deliberately prevents pruning a
session/item that still anchors a reservation. Account deletion cascades personal
habit records. A later retention design may compact detail while keeping the
minimal canonical ledger; it must not reuse analytics' pruning behavior.

## Proposed service and client contract

The future `daily-habit` Edge function should reuse the existing verified Auth,
CORS, limited-body and fixed-error patterns. It verifies `GET /auth/v1/user` and
passes the verified UID to a single private SQL gateway. Client-supplied owners,
scores, completion dates, streak totals and reward keys are never authority.
Keep the existing account/age declaration policy; do not infer adulthood or
entitlements from this feature. Use no email, IP, raw token or location in the
habit tables or logs.

| Proposed action | Player-supplied fields | Authoritative behavior |
| --- | --- | --- |
| `overview` | None | Current account-day state, best, earned cosmetic rewards, owned pending session and actual locale availability. Apply the reviewed lazy reset rule under the same account lock. |
| `configure_timezone` | IANA identifier and expected state version | Validate a saved account preference; enforce a reviewed change policy. Never trust a timezone submitted with an answer. |
| `start` | UUID request ID and supported locale | Lock the account; resume a compatible pending journey or atomically reserve exactly five reviewed unseen canonicals. Return `content_unavailable` if fewer than five qualify. |
| `resume` / `get` | Owned session UUID and bounded position where applicable | Revalidate content and ownership; return only the assigned item in the session locale. Never substitute English into a missing translation. |
| `answer` | Owned session UUID, position, selected display index, UUID request ID | Require the current issued item, map to its original locale index, grade on the server and preserve the first answer. Identical retry returns the same result; a conflicting retry fails. |

There is no player `finish` action accepting `completed=true`. The fifth accepted
answer atomically closes the session, inserts the unique daily completion, runs
the reviewed rules and records new unique rewards. A session already credited
must return its existing result. Wrong answers can still count as participation;
the final timeout/skip rule must be decided explicitly before the backend is
implemented. The current schema candidate models a submitted selection per item.

`sessions.started_day` is a loading/audit field. The completion transaction takes
one trusted server completion instant after acquiring the account lock, converts
it to the account's saved IANA day and writes `sessions.completed_day` and the
daily completion key from that value. A round started at 23:59 and finished
after midnight belongs to the completion day. Never backdate it to `started_day`
or accept a client finish timestamp. This follows the rules engine's
`applyCompletion`/`completedAt` contract. If that completion day is already
credited, retain the answer/session result and existing daily credit without
another streak increment or reward. Use the same saved timezone/version policy
for this conversion and the rules evaluation; a timezone preference changed
during an open session requires the explicit effective-time policy below.

All mutating actions use one transaction and a domain-separated per-account
advisory transaction lock, followed by an account row lock. Read server time
after waiting for locks. Check Auth/account policy, rate limits and session
owner/state inside that transaction. Acquire consistent share locks on imported
source and locale rows and check approval/hash/revocation again on start,
get/resume and answer. An import withdrawal or stale translation must fail
closed. An assignment interrupted by withdrawal needs a visible recovery path,
not a success message or hidden replay of old questions.

The streak rules module owns the exact interpretation of consecutive account
days, the two-missed-day reset and milestone thresholds. Store the rule version
and make server state the authority. A reset changes `current`; it preserves
`best` and already earned rewards. Lazy evaluation on the next overview/start/
answer can enforce this without a background scheduler. Timezone changes,
sessions crossing midnight, timezone-database updates and DST must be reviewed
against the rule tests before implementing calendar transitions. The old shared
publication timezone is not an answer to these account-calendar questions.

The 3–5 minute duration is a question-selection and UX target, not a forced wait
or a condition that invalidates quick completion. Public question answers are
already downloadable. The service can prove valid assignments and accepted
submissions, not human effort, attention or secrecy of public answers. Rewards
in this proposal are cosmetic recognition only.

Client integration should be a separate controller attached to the new daily
entry, with existing verified-session/refresh and account-generation fencing.
After logout/account switch, late requests cannot display a previous account's
progress or commit a queued answer under another account. A network failure
keeps the same request ID for retry and cannot locally grant a reward. Existing
free games can continue to use their existing analytics without becoming streak
sources. Native integration must preserve its current session bridge; no new
OAuth/deep-link or membership path is implied.

Account-wide history is honest only for surfaces connected to the canonical
ledger. Old browser seen keys and aggregate analytics cannot reconstruct all
questions an account played before this service. Initial copy must scope the
promise to recorded daily-journey assignments from activation. Other ordinary
and Premium surfaces require their own explicit mapping/recording integration
before a promise of no repeats across the whole product.

## Next implementation gates

1. Agree on the rules contract, saved-timezone change/midnight behavior, timeout
   semantics, reward keys and the scope of the no-repeat promise. Keep reminder
   consent/transport in its separate configuration contract.
2. Implement a deterministic Free-only import/projection and locale review
   manifest using the existing accepted/published pipeline. Test idempotent
   backfill, mismatched release/hash, withdrawn review, alias mapping, Premium
   exclusion and non-English original answer indexes with synthetic records.
3. CLI-generate a new additive migration only when the real private gateway is
   ready. Exercise exact-five reservation, cross-account denial, two parallel
   starts/answers, retry, midnight/DST, source/locale changes, pool exhaustion,
   repeated completion and reward preservation in isolated PostgreSQL.
4. Implement the Edge and UI controller and test account switch/logout, retries,
   partial locale pools and no local success fallback. Verify that gameplay and
   membership/payment paths retain their current behavior.
5. Independently review the exact source/import candidates and only then choose
   deployment and activation scope. This design, its preview and the rules tests
   alone are insufficient evidence of a live feature.

No production query, content generation, notification, remote mutation or actual
PostgreSQL application was performed for this document. Public source metadata
and generation-code structure were inspected locally. Production operating
dates, budgets and private operational reports are intentionally outside this
public design document.

## Source references

- [`daily.js`](../daily.js), [`daily_free_publication.py`](../daily_free_publication.py),
  [`daily_question_pipeline.py`](../daily_question_pipeline.py),
  [`free_catalog_shards.py`](../free_catalog_shards.py),
  [`localized-questions.js`](../localized-questions.js).
- [`player-client.js`](../player-client.js),
  [`player-analytics` Edge](../supabase/functions/player-analytics/index.ts),
  [`analytics SQL`](../supabase/migrations/20261210154249_player_analytics_verified_accounts_v1.sql).
- [`daily storage`](../supabase/migrations/20261210200500_daily_question_automation_storage_v1.sql),
  [`immutable candidate guard`](../supabase/migrations/20261210214201_daily_question_automation_candidate_guards_v1.sql),
  [`acceptance/publication gateway`](../supabase/migrations/20261210214407_daily_question_automation_gateway_prepared_v1.sql),
  [`existing daily workflow`](../.github/workflows/daily-question-generation.yml).
- [`training session pattern`](../supabase/design/premium-training-v1.sql),
  [`current course localization checks`](../supabase/migrations/20261213025449_premium_training_course_localization_v1.sql).
- PostgreSQL primary documentation: [row security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html),
  [constraints](https://www.postgresql.org/docs/17/ddl-constraints.html),
  [transaction advisory locks](https://www.postgresql.org/docs/17/explicit-locking.html#ADVISORY-LOCKS).
