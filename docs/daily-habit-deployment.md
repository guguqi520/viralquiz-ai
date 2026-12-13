# Daily habit service: release and content projection

This implementation is a Free account-owned five-question journey. It adds no
generator, cron, paid entitlement, notification sender or payment switch. The
API contract and synthetic response examples are in [daily-habit-api.md](daily-habit-api.md).
Local verification is evidence for this candidate, not proof of a hosted release.

## Installation order

1. Review and apply the complete additive migration
   `20261213051739_daily_habit_service_v1.sql`.
2. Deploy `supabase/functions/daily-habit/index.ts` with the explicit function
   configuration in `supabase/config.toml`. The platform JWT precheck is disabled
   because the handler performs fresh Auth verification itself. It then binds
   the verified subject and signed Auth session ID to a still-live database
   session. Anonymous habit operations are rejected.
3. Import the exact reviewed public projection, if expanding beyond the existing
   accepted and published Free daily sources. This is an operator-owned SQL
   operation; the player Edge cannot approve or import any question.
4. Connect the account frontend only after the actual endpoint and locale
   availability have been verified. Missing content remains an explicit state.

The Edge uses existing server credentials supplied by Supabase. It requires no
new secret. Never put server credentials in the website or native package.
The only public RPC has EXECUTE for `service_role`; client roles have no direct
table, helper, import or gateway access. All private tables use FORCE RLS.
New account state, sessions, history, limits and rewards cascade on the existing
Auth user deletion. Shared reviewed question sources remain independent.

## Public source projection

Run from a checkout whose source inputs match its committed Git bytes:

    python tools/build_daily_habit_pool.py \
      --output /absolute/new-directory \
      --review-reference public-free-review-commit

The output contains an exact canonical manifest, SHA-256-bound chunks and
separate SQL files for registration and each chunk. The directory must be new
and outside the public checkout. Generating the files performs no database
operation and does not approve the content. Review the source commit, source
file hashes, source IDs, options, answer indexes, explanations and real locale
coverage before executing `00-register.sql`, followed by `import-*.sql` in order.
Use a meaningful review reference. Each import is atomic, repeatable and
idempotent; a changed byte fails its approved chunk hash even on a retry.

The tool reads only the published normal-audience question assets, existing
Free archives and the localized public bank. It never reads private Premium
questions. Unscored personality questions remain excluded. Legacy visual
odd-one-out grids legitimately repeat wrong symbols; their one correct symbol
must be unique and its original positional index is preserved. The server
permutes display options and translates the submitted index back to that
original index. No answer or explanation is returned before a choice.

Canonical IDs have three separate provenances:

| Source | Canonical identity | Import owner |
| --- | --- | --- |
| Existing public catalog | `free-catalog-v1:` plus the full existing catalog fingerprint | Exact reviewed static manifest |
| Localized public bank | `free-local-v1:<category>:<mechanism>:<index>` | Exact reviewed static manifest; all locales share one identity |
| Published Free daily source | Original `fq-auto-…` accepted source ID | Existing accepted and published table |

The tool maps dated Free archive fingerprints back to their original
`fq-auto-…` IDs and excludes those rows from static imports. This prevents the
same daily source from being imported twice under different identities.
The server independently verifies the existing accepted payload hash, original
ID, independent-review fields and published release reference, then projects
the already-published Free rows in bounded batches. It makes no model request,
does not approve unpublished candidates and does not inspect Premium bodies.
Future accepted Free publications use this same projection automatically.

At the original reviewed source snapshot there are 735 scored bilingual
catalog canonicals, including 50 existing daily sources. The static candidate
therefore contains 685 remaining catalog canonicals plus 158 localized
canonicals: 843 total, not 843 newly authored questions. The original five
additional locales cover those 158 shared identities. A new locale is ready
only after its actual approved payloads have been imported; a schema whitelist
does not imply translated content exists. Re-run the tool after newly reviewed
public sources are committed. New locales add translations to existing
canonicals rather than inflating the unique source count.

Reviewed source and locale bytes are immutable. Withdrawals use the controlled
enabled/revoked fields. A changed currently-enabled payload is deliberately not
silently replaced by an import: explicit replacement review is needed. Its
canonical exposure history must remain, including across translations.

## Persistent behavior and honest limits

- The saved account IANA zone controls completion days. The fifth accepted
  answer's server instant is authoritative, including a round crossing midnight.
  The existing publisher's shared release timezone only describes content
  supply; it does not determine the player's streak.
- One credited completion per account day; five answers may be right or wrong.
  Another start after today's completion returns that result and reserves no
  additional questions. Other free games remain separate.
- One missed full day preserves the current run. Two missed full days project
  the current run as zero, while best, lifetime days and cosmetic awards remain.
  The 3/7/14/30 awards are unique database rows and are never paid benefits.
- An open round is resumed for up to 24 hours; changing its locale is blocked.
  All five canonical IDs are reserved atomically at start. Reservations are
  conservative and are not released on abandonment, expiry or withdrawal.
  Users should resume the same session rather than repeatedly begin new ones.
- History is `daily_habit_since_enrollment`. Earlier anonymous/local gameplay,
  ordinary website games and Premium history cannot be reconstructed. This
  implementation does not claim account-wide deduplication across those older
  systems.
- Calendar changes are not exposed in v1. Enrollment retries with the same zone
  are harmless; changing an enrolled account's zone needs a separately reviewed
  transition rule so it cannot create extra credited days.
- Supply is read from the existing publication policy. A future configured
  start is only an earliest generation start, not a guaranteed next question
  delivery. After activation the API does not invent a next batch timestamp.
  `premium_availability` is null because the Free service does not inspect or
  promise a private membership pool.
- A per-account transactional limit of 120 requests in five minutes controls
  repeats. It does not rely on a client-supplied identity, IP address or clock.

## Reproducible local and CI checks

The GitHub workflow runs the actual Edge handler, fresh Auth and RPC adapters,
TypeScript checks, and the formal migration in a dedicated PostgreSQL 17
service. All Auth accounts and accepted daily rows are synthetic. The public
projection portion uses exact already-public source files; nothing is sent to
the hosted project.

    node --test tests/daily_habit_edge_test.mjs
    deno check --no-config --no-remote supabase/functions/daily-habit/index.ts

The real SQL runner requires Node `pg` 8.16.3 and either a deliberately named
localhost `vq_daily_habit_test` database or an isolated embedded PostgreSQL:

    VQ_HABIT_PG_MODULE=/absolute/pg-module \
    VQ_PG_BIN=/absolute/postgres-bin \
      node tests/daily_habit_postgres_test.cjs --embedded

It refuses remote hosts. Tests cover client privilege denial, expired/cross-user
Auth sessions, live service-wrapper identity/clock, original answer indexes,
five-answer completion, replay conflicts, parallel starts and concurrent
milestone completion, unique rewards, missing/withdrawn content, DST/date-line
calendars, reset rules, rate limits, deletion cascades and full public projection
hashes/import races/locale counts. These fixtures do not constitute physical
device acceptance, hosted production authorization, human re-review of every
legacy question or a notification-delivery test.

## Existing producer category handoff

Generator content labels and public gameplay categories are different axes.
The existing generator emits `logic`, `math`, `patterns`, `science`, `words`;
the legacy public catalog displays `logic`, `trivia`, `visual`, `featured`, `ai`.
Preserve the original generator label and accepted source ID. Routing must be
explicit and reviewed; relabeling text does not create memory or reflex games.
Balancing future output should use actual public destination inventory and
fill lower inventories after a minimum daily allocation. Equal daily additions
alone retain old imbalances. Historical accepted IDs and canonical reservations
must remain stable through any routing change.

## Primary implementation references

- [Supabase database functions](https://supabase.com/docs/guides/database/functions):
  explicit function privileges and a fixed search path for the definer wrapper.
- [Supabase Edge authentication](https://supabase.com/docs/guides/functions/auth-legacy-jwt):
  explicit user verification in an Edge handler.
- Existing repository contracts: `daily-habit-rules.js`, the accepted daily
  source validator migration, and the existing Auth deletion lifecycle.
