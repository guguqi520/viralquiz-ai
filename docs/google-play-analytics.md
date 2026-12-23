# Google Play official reporting

## Scope and readiness

This connection reads the app's official Google Play installation statistics into
the private administration dashboard. It does not use OpenAI, change purchases,
issue refunds, submit an application release or alter billing gates.

The implementation was prepared on **19 December 2026 (Australia/Perth)**. A
successful code test or deployment is not proof of a successful Google report
read. Production readiness requires a successful authenticated synchronization,
stored report provenance and a verified dashboard response. Missing Google
permissions remain visible as `reports_permission_denied`; unavailable data must
not be described as zero downloads.

Google's official [monthly report documentation](https://support.google.com/googleplay/android-developer/answer/6135870?hl=en)
describes daily observations delivered in monthly CSV files, generally with a
3–7 day delay, and UTF-16 exports. Dashboard refresh frequency cannot remove
that source delay. The reporting bucket and current app report names were
observed in the owner's Play Console. The implementation pins those observed
values in `supabase/functions/google-play-reports/model.ts`; it does not construct
a financial reporting bucket from a generic documentation example.

## Metrics and interpretations

| Google CSV column | API metric | Aggregation |
| --- | --- | --- |
| Daily User Installs | `downloads` | Sum of available daily user-install observations |
| Daily Device Installs | `device_downloads` | Sum of available daily device installs |
| Daily Device Upgrades | `updates` | Sum of daily device upgrades |
| Daily Device Uninstalls | `uninstalls` | Sum of daily device uninstalls |
| Current User Installs | `current_user_installs` | Latest dated snapshot |
| Current Device Installs | `current_device_installs` | Latest dated snapshot |
| Total User Installs | `total_user_installs` | Latest dated cumulative snapshot |
| Installs on active devices / Active Device Installs | `active_device_installs` | Latest installed-base snapshot |
| Install events | `install_events` | Sum of installation events (including repeats), distinct from legacy user installs |
| Update events | `update_events` | Sum of update events, not installations |
| Uninstall events | `uninstall_events` | Sum of uninstall events, distinct from legacy device uninstalls |

**The installs CSV has no gameplay DAU.** Installed base, active-device installs,
daily installs, first app launch and verified game-round players have distinct
meanings. No installed-base column is renamed to daily active players. Native
gameplay measurement is a separate source and must retain its own collection
coverage and platform provenance.

The December 2026 official CSV export uses `Package name` (lowercase n), UTF-16LE BOM and sometimes a blank `Language` field. The parser accepts exactly the two known package header spellings, rejects duplicate aliases, and maps only explicitly blank languages to `__not_reported__`. The private dashboard labels this as Not reported. Actual user CSVs are not committed to source control. No metric is substituted for a different measure. Bounded private media diagnostics record length and encoding classification and checksum equality, not bytes, hashes, raw headers, URLs, or credentials.

The connection reads overview, country, language and app-version reports for
`com.playviralquiz.mobile`. It makes no inference about city, age, precise
location or identifiable players. Official store observations do not expose the
application's internal test-account classification.

For each date and metric the aggregate selects exactly one available dimension:
overview (`total`), then country, then language, then app version. It never adds
these overlapping dimension totals together. Country/language/version breakdowns
remain separate. Unknown or suppressed cells stay `null`; observed zero remains
zero. Missing dates are not added to the curve. If any chosen cell contributing
to a total is unknown, that total remains unknown. Snapshot breakdowns use one
common latest date per metric and dimension rather than carrying each country's
older value forward.

## Source access and authorization

The Edge function reads the existing server-side
`GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`. Only the credential validation helper is
imported from the billing implementation. The reporting provider obtains its
own short-lived token with
`https://www.googleapis.com/auth/devstorage.read_only`. It does not broaden the
billing provider's OAuth scope.

The [Cloud Storage objects.get API](https://cloud.google.com/storage/docs/json_api/v1/objects/get)
supports object metadata and generation-specific media reads. This implementation
uses fixed Google hosts, a fixed bucket, exact app/report prefixes, GET requests,
bounded streaming reads, timeouts and rejected redirects. Object generation and
a SHA-256 of downloaded bytes provide provenance. No arbitrary URL, package,
bucket, report date or credential is accepted from the browser.

Play Console's **View app information and download bulk reports (read only)**
account permission is a separate prerequisite from app-scoped billing API
permissions. Enabling it expands account-wide reporting visibility and must be
reviewed explicitly by the owner. Existing purchase/order permissions are not
changed by this code. A browser download error alone does not establish whether
the server service account can read the report.

Browser calls freshly verify the Supabase bearer against Auth and require
server-managed `app_metadata.analytics_admin=true`. The service-only SQL gateway
independently checks the current `auth.users` row, confirmed email, normal user
role and nonanonymous state. Role revocation before report publication blocks
the commit. Client-supplied administrator IDs or `user_metadata` cannot grant
access. Private responses use `Cache-Control: private, no-store`.

Scheduled calls have no browser origin and accept only the signed GitHub Actions
identity for:

- Repository `guguqi520/viralquiz-ai`, immutable repository ID `1484589437` and
  owner ID `365155721`.
- Workflow `.github/workflows/google-play-reports-sync.yml` on `refs/heads/main`.
- Audience `viralquiz-google-play-reports`.
- GitHub-hosted `schedule`, `workflow_dispatch` or main `push` events.

Pull-request identities, other workflows, audiences, branches, issuers,
self-hosted runners and embedded signing keys are rejected. The scheduler uses
short-lived OIDC and does not receive a Supabase service key or Google private
key. It may synchronize, but cannot read the dashboard endpoint.

## Request and response contract

Endpoint:
`POST https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-reports`

Administrator requests accept only these envelopes:

```json
{"action":"dashboard","days":30}
```

```json
{"action":"sync"}
```

Allowed day windows are 7, 30 and 90; the default is 30. The dashboard includes:

- `ok`, `schema_version: 1`, `generated_at`, `days`.
- `source`: status, fixed package, `America/Los_Angeles` timezone, last attempt,
  last successful synchronization, latest report date, report lag and sanitized
  error code.
- `coverage`: requested start/end/days, reported download days, known download
  days, `dau_available:false`, `official_test_split:false`.
- `totals`: additive metrics only, each with `metric`, `value`, `reported_days`,
  `known_days` and `aggregation:"sum"`.
- `snapshots`: latest values with `metric`, `value`, `date` and
  `aggregation:"latest"`.
- `series`: exactly one cell per date/metric, with `date`, `metric`, `value`,
  selected `dimension` and `timezone`. `dimension` is provenance and need not
  always equal `total` when overview is absent.
- `breakdowns`: `dimension`, `key`, `metric`, `value`, `aggregation`, `date` and
  `reported_days`. Sum rows have a null date; snapshots have the actual date.
- `reports`: report month, dimension, provider update time and CSV row count.
  Raw object hashes, credentials and scheduler identity are not returned.

Synchronization succeeds with `status`, `objects_synced`, `objects_missing`,
`rows_synced`, `latest_report_date` and `last_success_at`. The scheduler logs
operational counts only. It must not print report contents or an access token.

Provider errors return HTTP 503 with a sanitized code. In particular, Google
HTTP 403 becomes `reports_permission_denied` rather than an admin-session HTTP
403. Authentication and revoked admin privileges remain 401/403. Concurrent
syncs return 409 `sync_in_progress`; a repeated attempt within 60 seconds returns
429 `rate_limited`.

## Corrections, atomicity and data storage

Each sync rechecks the current and previous month in the Google report timezone,
bounded by this app's verified first reporting month, **December 2026**. On
19 December 2026 the owner's Play Console Installs tree showed only
2026 → December, and the actual overview/country/language/version links contained
`202612`. The private SQL month planner therefore returns only December during
launch month, December plus January in January, and no months before launch.
This is an app-specific availability boundary, not an inference from HTTP 403.
Every requested 403 still fails synchronization. Current-month requests run
first while the atomic database manifest remains in ascending month order.

The overlapping available months capture corrections. A 90-day dashboard
does not imply a 90-day historical backfill: unavailable older dates stay empty.

The private `admin_analytics.play_report_*` tables hold runs, lease/status,
object provenance and daily aggregate rows. All force RLS and have no direct
PUBLIC, anon, authenticated or service-role table grants. The public RPC
`vq_admin_google_play_reports_v1(uuid,text,jsonb)` grants execution only to the
service role and rejects end-user JWT claims.

A sync acquires a 10-minute database lease before reading Google. Metadata with
an unchanged generation avoids redownloading the CSV. All planned month/dimension
outcomes must be present in the final manifest: four in December's launch window,
eight when two available months are included. Changed reports are fully
validated, then published in one transaction. A newer object replaces all its
old rows, including rows removed by Google's correction. An older generation
cannot roll back a newer one. Identical generations are idempotent. A provider
404 is missing coverage and preserves any last successful stored version; a
permission, network or parse error fails the batch and preserves prior reports.

Reports are limited to 16 MiB and 50,000 CSV rows per object, and the complete
batch to 100,000 rows and 24 MiB of normalized JSON. Over-limit batches fail
explicitly. They are not silently truncated or sent as destructive partial
replacements. The existing manual store imports remain independent; the UI
must prefer the automated Google source when available rather than add both.

## Validation

Offline TypeScript tests use synthetic CSV files, generated RSA signatures,
injected HTTP responses and no actual provider credentials:

```bash
deno check --no-config supabase/functions/google-play-reports/index.ts
deno test --no-config tests/google_play_reports_test.ts tests/google_play_reports_oidc_test.ts tests/google_play_reports_diagnostics_test.ts
```

Run the SQL fixture in an **empty disposable database**. It refuses to run if
an application `auth` or `admin_analytics` schema already exists:

```bash
createdb google_play_reports_fixture
PGDATABASE=google_play_reports_fixture psql -v ON_ERROR_STOP=1 -f supabase/tests/google_play_reports_fixture.sql
```

The fixture checks authorization, forced RLS/ACLs, dimension double counting,
null and zero semantics, latest snapshots, correction deletion, same-generation
idempotency, atomic rejection, stale-generation rejection, lease concurrency,
permission-error retention and immediate role revocation. The local PostgreSQL
WASM fixture and focused Deno tests passed during implementation; PostgreSQL 17
CI and a real authorized Google read remain separate deployment checks.

Official references checked on 19 December 2026:
[Google monthly reports](https://support.google.com/googleplay/android-developer/answer/6135870?hl=en),
[Cloud Storage object reads](https://cloud.google.com/storage/docs/json_api/v1/objects/get),
[Cloud Storage authentication](https://cloud.google.com/storage/docs/authentication),
[Supabase Edge authentication](https://supabase.com/docs/guides/functions/auth),
[Supabase changelog](https://supabase.com/changelog.md).

For the verified decompressive-transcoding case only (gzip metadata and matching stored-length/encoding headers, CSV BOM, response encoding absent, and failed stored-byte validation), try the official Cloud Storage XML endpoint with the exact same fixed object and generation. Both requests ask for gzip and no-transform. The second response must still match the original stored length, CRC32C and gzip signature before bounded decompression/CSV parsing. Never accept a decoded proxy response as though its stored checksum matched; if the alternative is also transformed, fail closed. No bucket mutations or permissions are needed.
