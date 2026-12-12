# Cumulative credit campaign guard

The daily question gateway can impose one cumulative budget and a paid-reservation
deadline in addition to its existing daily and calendar-month budgets. All three
limits must allow a new reservation. This guard applies only to calls recorded by
this pipeline; it is not an organization-wide OpenAI billing limit.

## Configuration and cutover

The schema migration adds three nullable fields to the existing private policy
table: `campaign_started_at`, `campaign_ends_at`, and `campaign_budget_usd`.
They are either all unset or form a finite, positive, ordered window. An unset
campaign refuses new paid reservations with `campaign_not_configured`.

Actual amounts and deadlines belong in a separately reviewed private configuration
transaction, not in public source control. That transaction should lock the policy
table before taking the gateway advisory lock, verify the existing policy, and
set the accounting start to `clock_timestamp()`. Retrying configuration must retain
the original start rather than reset accumulated spend. Do not widen permissions
or change daily/monthly limits, the scheduled start, or release switches to configure
this window.

Only calls whose `reserved_at` is at or after the configured start contribute to
the campaign. Old costs remain in the ledger and continue to count towards their
original daily/monthly budgets; they are not charged again to a new campaign.
New reservations explicitly record the server wall-clock time after obtaining the
existing advisory lock, rather than relying on the transaction-start default.

## Reservation behavior

- The existing transaction advisory lock serializes budget checks and inserts.
- `reserve_call` requires PostgreSQL Read Committed isolation so a waiting caller
  sees reservations committed by the previous lock holder. Unsupported isolation
  refuses a new reservation; it never silently uses a stale cumulative snapshot.
- Reusing a request key cannot authorize another provider request, including after
  the deadline. A different payload with the same key remains an error.
- Costs use `COALESCE(actual_cost_usd, max_cost_usd)`. Uncertain requests retain their
  full reservation; known lower costs release unused headroom. Amounts retain the
  existing conservative six-decimal rounding.
- The campaign sum spans calendar months. A new month does not reset it.
- The deadline is checked against `clock_timestamp()` after waiting for the lock
  and computing the budgets, immediately before inserting a new reservation.
  Caller-supplied quota dates cannot extend the paid-reservation window.
- `status.budget` exposes the configuration and cumulative used/reserved amount.
  Existing `ready`/`waiting` semantics remain unchanged so recovery of already
  accepted free content can continue.
- The command-line `status` summary omits the entire `budget` object before
  printing to public workflow logs. The original gateway result remains available
  to server-side logic, including the unchanged completion check.

`settle_call`, `accept`, `pending_free`, and `mark_free_published` are not gated by
campaign expiry or exhaustion. Existing authentication, review, scheduled-start,
release and quota checks still apply. A provider response already paid for can be
settled and its reviewed content persisted/published after the deadline. An honest
settlement exceeding its reservation is still recorded and reported through the
existing `budget_overrun` flag; subsequent reservations see the higher cost. The
guard is therefore a cap on authorized reservations using the ledger's cost model,
not a guarantee that provider invoices can never exceed estimates.

## Offline verification

The regression fixture executes the actual gateway SQL in a disposable PostgreSQL
database using only synthetic questions and costs. The accompanying Python runner
adds independent-connection races at the cumulative boundary and a lock wait that
crosses the cutoff. It makes no OpenAI or Supabase HTTP requests.

Use the test runner's documented disposable local database setup. Never point a
fixture at a linked project or a database containing user content. No workflow,
publisher, or deployment command is required for these tests.

With an existing local PostgreSQL service, run:

```sh
PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres python tests/daily_question_campaign_postgres.py
```

Supply `PGPASSWORD` through the fixture environment if the local service requires
it. The test role needs permission to create and drop a disposable database. The
runner rejects nonlocal hosts and never uses an inherited service definition or
database URL. The workflow quality job supplies its own disposable PostgreSQL
service and runs the same command; the generation job and its guards are unchanged.

## Reference

- [Supabase database functions](https://supabase.com/docs/guides/database/functions)
- [Supabase migration creation](https://supabase.com/docs/reference/cli/supabase-migration-new)
- [PostgreSQL transaction isolation](https://www.postgresql.org/docs/17/transaction-iso.html)
- [PostgreSQL advisory locks](https://www.postgresql.org/docs/17/explicit-locking.html#ADVISORY-LOCKS)
- [PostgreSQL current-time functions](https://www.postgresql.org/docs/17/functions-datetime.html#FUNCTIONS-DATETIME-CURRENT)
