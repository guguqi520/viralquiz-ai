# Verified player insights

## What is measured

The account flow creates a private profile only after Auth confirms the player's
email. The normal game UI requires that verified account before a round starts.
The free question assets remain public static files. Premium content and payment
entitlements continue to use their existing independent server authorization.

Each measured round stores a random round UUID, the server-verified account UUID,
canonical category, game surface, server timestamps, cumulative active seconds,
aggregate question counts and completion state. There are no question identifiers,
question text, individual answers, IP fields, device fingerprints or location
fields in this schema. Category and aggregate outcomes are client reports, useful
for product research rather than assessment or payment decisions.

The active clock counts foreground, focused time while the player has interacted
within the preceding 60 seconds. A heartbeat is sent about every 15 seconds.
The database clips an increment to the new reported amount, elapsed server time
and at most 90 seconds between accepted updates. Total accepted time cannot
exceed the server-observed round lifetime or 7,200 seconds. Gaps or interrupted
connections may undercount activity. A second round closes the account's previous
open round, preventing simultaneous tabs from double counting active sessions.

Round UUID plus monotonic sequence and cumulative counters make retries
idempotent. Decreasing counters, changed category/surface, updates to closed
rounds, unknown rounds and other players' rounds do not alter recorded usage.
The gateway permits at most 60 requests per account in five minutes and 120 new
rounds per hour. These controls limit accidental/replayed telemetry; they do not
make a browser-reported game result independently trustworthy.

## Preferences and consent

Marketing starts as `false`. Registering an email does not grant marketing
permission. Only a supplied boolean plus the current consent version
(`2026-12-10`) changes marketing state. A preference-only patch leaves marketing
unchanged. Current grant/withdrawal timestamps, wording version and source
(`player-preferences`) are recorded, with a private consent history. Identical
consent retries do not append duplicate entries. Players use the account page
to read/update their own preferences or withdraw consent.

The optional survey permits a fixed category list, difficulty (`any`, `easy`,
`medium`, `hard`) and preferred session duration (`null`, 5, 10 or 20 minutes).
It does not collect free text or require a marketing subscription.

No marketing email, CRM export or campaign trigger is implemented here. Any
later campaign must use current consent and its own functioning unsubscribe flow.

## Private dashboard

`player-insights.html` is a public, noindex shell containing no player data.
It links to `member-login.html?next=player-insights.html` for account access.
The private API requires a fresh Auth user and `app_metadata.premium_editor ===
true`, and the database independently checks the current server-managed
`auth.users.raw_app_meta_data` role. Editable user metadata confers no permission.

The dashboard shows accounts, new accounts, active players, estimated total and
average active duration, rounds, marketing consent and voluntary survey results.
Filters cover 7/30/90 days, played category, current consent and a partial email
search. Player rows include the top three categories by active time, aggregate
usage and voluntarily chosen preferences. The category filter can find any
played category. All overview statistics apply the same cohort filters. One
player may appear in more than one category. Email is joined from Auth only for
the authorized dashboard result and is not duplicated in the analytics tables.

Pagination is 50 players, sorted by active seconds then latest use. API responses
and fetches are `private, no-store`; the page retains no result in browser
storage. All values render with DOM `textContent`. Navigation clears the private
DOM before a back/forward-cache snapshot; restoration rechecks authorization.
Dashboard dates display UTC+8 without a location label.

## API contract

`POST /functions/v1/player-analytics`, JSON, same account bearer session.

| Action | Payload beyond `action` | Result |
| --- | --- | --- |
| `profile_get` | None | Own `profile` and measurement description |
| `profile_update` | Only supplied consent/survey fields | Updated own profile |
| `event_batch` | 1–5 cumulative events | Per-event accepted/duplicate/stale/closed result |
| `admin_dashboard` | `days`, `category`, `consent`, `search`, `limit`, `offset` | Authorized aggregate and paginated player rows |

Every event has `type` (`start`, `progress`, `finish`), `round_id`, `sequence`,
`category`, `surface`, `active_seconds`, `answered_count`, `correct_count`, and
`timeouts_count`. Start has sequence/counters zero and may include
`question_count` (1–1,000). Finish also requires boolean `completed`. Counters
are cumulative; `answered_count` includes timed-out questions. Subjective
personality/couple/fortune rounds have zero correct/time-out counts. No email or
user UUID may be supplied in a browser payload. The Edge verifies identity
through `/auth/v1/user` and injects it into the service-only database RPC.

## Data access and retention

All three `player_insights` tables have enabled and forced RLS. `PUBLIC`, `anon`,
`authenticated` and `service_role` have no direct schema, table, sequence or
helper-function privileges. Only `service_role` may execute the public gateway;
its narrow, fixed-search-path definer functions validate identity and role.
The gateway's service secret exists only in the Edge runtime. No billing or
question tables are modified or used to authorize analytics.

Dashboards never read usage older than 90 days. Each authorized gateway call
cleans at most 500 expired round rows using an indexed, skip-locked selection.
This is activity-triggered cleanup: if there is no traffic, expired rows may
remain until subsequent requests. There is no installed cron job or promise of
nightly deletion. Profiles, preferences and consent evidence remain with the
account; deleting the Auth account cascades to all its analytics data.

## Validation and release

`supabase/design/player-analytics-reviewed.sql` is the reviewed database source.
The dedicated `Private player analytics fixtures` workflow runs it in disposable
PostgreSQL 16 with synthetic `example.invalid` accounts and deliberately broad
default grants. Assertions cover removal of inherited grants, role boundaries,
fresh admin revocation, consent defaults/withdrawal, atomic updates, replay,
ownership, active-time caps, concurrency prevention, rate limits, category/email
filters, bounded retention and account-deletion cascade.

The same workflow performs Deno type checking and nine dependency-injected Edge
tests with all network/filesystem/environment permissions denied. A Node 24 job
also verifies the six-digit account UI, foreground/idle clock and private
dashboard behavior, including missing login, denied admin, safe text rendering,
filters, pagination, session renewal and private-data removal from cached pages.

Local commands:

```sh
node tests/run_player_edge_tests.mjs
node tests/member_login_otp_test.cjs
node tests/player_client_test.cjs
node tests/player_insights_ui_test.cjs
```

Production database changes and Edge deployment belong to the release owner
after successful CI. The public site shell must be published with the account
continuation allowlist and build whitelist. Auth email templates, OTP length,
sender authentication and deliverability settings are separate configuration
work; this endpoint never sends a verification or marketing email.
