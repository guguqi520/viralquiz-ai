# Administrator command center operations

## Entry and access

The administrator page is `/admin.html`. Sign in through
`/member-login.html?next=admin.html` using an existing, verified ViralQuiz account.
The account must have the server-managed `analytics_admin` boolean set to `true`.
Question-editor permission (`premium_editor`) alone does not grant this access.
Grant or revoke the dedicated role only through an authorized server-side account
administration operation; never put role claims in editable user metadata or a
browser payload. Preserve unrelated account metadata when changing a role.

The static HTML/CSS/JavaScript shell is public and contains no business records.
Every private request verifies the current Auth user, and the database gateway
independently checks the current account role. Private records are not stored in
localStorage, service-worker caches or public build artifacts. Sign-out clears
the private page, and session replacement prevents late responses or retries
from appearing under a different account.

## Architecture

| Component | Responsibility |
| --- | --- |
| `admin.html`, `admin.css`, `admin.js` | Chinese administrator UI, filters, charts, CSV import/export, forecast, private notes and conversations |
| `traffic.js` | Non-blocking first-party observations on an explicit page allowlist, hosted website only |
| `traffic-privacy.js` | Exposes the measurement explanation on the existing privacy page |
| `supabase/functions/admin-analytics/` | Authenticated aggregation and owner workspace; the bounded `traffic` action is public |
| `supabase/functions/admin-ai/` | Separate OpenAI API conversation endpoint, with redacted aggregate context and no execution tools |
| `public.vq_admin_analytics_gateway_v1` | Service-role-only gateway with independent role, ownership, validation and quota checks |
| `admin_analytics` schema | Traffic, imported reports, conversations, context, action items, rate limits and AI reservations |
| Existing private business schemas | Read-only sources for accounts, play, verified billing, question production and support |

All ten tables in the new schema enable and force RLS. Public, anonymous,
authenticated and service roles have no direct table or helper-function access.
The Edge runtime alone holds the server credential. The public gateway exposes
only its explicit operations. No command-center operation changes a price,
advertising campaign, payment, player entitlement or production release gate.

The dashboard can refresh every 60 seconds while its tab is visible. The displayed
refresh time records when the aggregate was read, not when an external provider
last produced a report. A failed refresh preserves the last successful snapshot
with a visible stale-data message.

## Definitions and coverage

| Metric | Meaning and limitations |
| --- | --- |
| Accounts / new accounts | Verified accounts; internal staff, known test accounts and review accounts are excluded in the default live view |
| Active players | Distinct verified accounts observed in measured rounds, daily challenge sessions or training sessions during the chosen window |
| Recently active players | Accounts with a measured round update received in the last five minutes; not a live socket count |
| Rounds / completion / answer rates | Existing client-reported aggregate play records, not independently assessed scores |
| Active duration | Existing foreground/recent-interaction estimate; gaps and interruptions can undercount actual play |
| Page views | Accepted hosted-website observations from the allowed pages; DNT and Global Privacy Control opt-outs are respected; automated browsers and native builds skip collection |
| Traffic sessions | Tab-session UUID observations stored only in sessionStorage; not unique people, installations or first app opens |
| Verified order records | Successfully verified historical payment-order records, including orders whose current membership has expired or been revoked |
| Active members | Existing canonical Stripe/Google entitlement checks, including release controls, expiry, refund/suppression and reconciliation rules |
| Age | Existing self-declared `13_17`, `18_or_over`, or unknown bands; not a verified birth date or granular demographic estimate |
| Language | Separately labeled daily-session, training-session and page-view language counts; these bases must not be added as a count of people |
| Country / region | Official imported store-report dimensions; this implementation does not infer a player's location from IP or browser language |
| D1 / D7 retention | Return activity on the corresponding day after registration among eligible, completed cohorts after reliable observation began |
| Question inventory | Current published Premium inventory, daily question records and training associations; a training association need not be a unique question |
| Recorded generation cost | Cost entries in the existing daily generation ledger for the selected period; not the provider's remaining balance, complete invoice or all-project spend |

`null` means unavailable; zero means an observed zero. Missing store connections,
privacy-suppressed cells and pre-instrumentation history must remain unavailable.
Daily activity is null before its coverage date, and the first partial collection
day is not a complete training day. Round coverage has its own `rounds_since`
date, separate from the daily/training union's `activity_since`.

Historical accounts and rounds cannot reliably be attributed to web, Android or
iOS. A platform filter returns null for those metrics rather than labeling them
as web. Current traffic collection covers only the hosted website; Android/iOS
traffic KPIs and daily series remain null, with `traffic_platforms:["web"]` in
coverage. Store reports retain their reported platform. Content/support
operations retain their stated global scope.

Earlier observations from unreleased native QA builds are preserved and marked
internal. Live traffic excludes these observations and known test users. The
test environment includes either category; all includes both. With the all
platform filter, operators can inspect retained native QA observations in the
test/all environment without treating them as released app measurement. The
browser cannot change the internal flag. Only the two hosted origins
`https://playviralquiz.com` and `https://guguqi520.github.io` may send traffic;
localhost/native origins and non-web traffic payloads are rejected. A future
native collector needs its own reviewed release and coverage update.

Google's ledger uses `production`; the dashboard maps it to the UI's `live`
environment. Test purchases remain separate. Actual paid currency amounts are
not present in the current operational live ledgers. Never multiply catalog
prices by order counts to invent revenue. Gross sales, refunds, net proceeds,
fees, tax and payout are different financial concepts; display only supplied
report metrics and keep currencies separate.

## Store reports and data freshness

Google Play and Apple download-report automation is not connected by this
release. The working import route accepts supported official CSV/tab-separated
reports or the normalized format documented in [admin-api-contract.md](admin-api-contract.md).
AdMob revenue is also not connected. An absent connection is not evidence of
zero downloads or zero advertising revenue.

Google's bulk reports can be delayed by 3–7 days and require reporting access
separate from the existing purchase-verification integration. Do not expand a
service account's scope merely because billing access already works. See the
[official Google report formats and permissions](https://support.google.com/googleplay/android-developer/answer/6135870?hl=en-en).
Apple Analytics reports have their own generation delay, thresholds and API
setup; see [Analytics Reports API](https://developer.apple.com/help/app-store-connect-analytics/overview/analytics-reports-api/).

For an import:

1. Select the source, inspect the detected dimension and preview the cells.
2. Verify the application identity. Google raw exports must name the expected
   package. Apple identity comes from the file and is displayed for review; it
   is not automatically verified against App Store Connect in this release.
3. Use a stable report key for the same logical report and its later revisions.
   The default key is derived from the filename. Use different keys for distinct
   reports, periods or dimensions.
4. Confirm the source timezone. Import the whole corrected report when reusing
   its key; a partial file is not a full revision of that report.
5. Keep unavailable cells empty/null. Do not turn suppressed data into zero.

Imports allow up to 1,000 normalized cells; the UI file limit is 1 MB. UTF-8 and
BOM-marked UTF-16 exports are supported. The Google raw parser's `Daily User
Installs` metric means user installations, not device installations or first
opens. Apple first-time downloads, redownloads and updates remain distinct.
Unsupported formats should be converted into the explicit normalized schema,
not guessed from column positions.

Natural cell identity is source + dimension + date + dimension key + metric +
currency. The same report key replaces cells still owned by the previous
revision, then writes the new revision in one transaction. A different report
key can correct a natural cell without adding a duplicate. Overlapping country,
language and app-version totals are never added together.

| Import response | Operator action |
| --- | --- |
| Successful duplicate | The latest identical revision is already stored; no new count was added |
| `stale_report_revision` | An older version was selected after a newer revision; locate the intended current report |
| `report_cells_changed` | Another report has corrected one or more cells; review that correction before issuing an intentional new revision |
| `report_timezone_mismatch` | Check the report's real date basis and conflicting cells; do not relabel dates to make the upload pass |
| `duplicate_report_rows` | Consolidate duplicate normalized natural-key cells before import |

Internal daily series use UTC. Imported Google download dates use Pacific time;
Apple download dates use UTC. Financial formats differ: Google estimated sales
use UTC, while downloaded Apple Sales & Trends reports use Pacific time. The
normalized import therefore declares UTC or Pacific explicitly. Source dates
and timezone travel with store CSV exports. Currency values are decimal units;
negative net proceeds are supported for refunds/adjustments.

## Forecasts and scenarios

The active-player forecast requires 28 consecutive, fully observed days after
the partial first day. It estimates the next seven days from the preceding four
same-weekday observations. The shaded range uses 1.96 historical standard
deviations; it is a descriptive range, not a calibrated confidence interval or
a guaranteed growth outcome. Disconnected metrics and padded zero history are
not forecast. The scenario calculator uses the administrator's stated growth
and conversion assumptions and is labeled separately from actual data.

## ChatGPT development entry and new-topic handoff

The sidebar and overview link directly to `https://chatgpt.com/` in a new tab.
The owner chose the ChatGPT home/new-topic entry instead of binding the dashboard
to one conversation. `noopener noreferrer` keeps the admin page separate and
does not send its referrer. No private conversation URL, ChatGPT password or
ChatGPT session credential is stored by ViralQuiz.

In the same browser profile, ChatGPT can reuse its existing sign-in session.
ChatGPT controls expiry and reauthentication; the dashboard cannot guarantee
permanent sign-in or keep a ChatGPT session alive. This is a direct link to the
ChatGPT website, not an embedded conversation, proxy or automatic instruction
relay. ChatGPT usage is governed by the owner's ChatGPT account and plan.

The `新话题交接` page provides a user-clicked copy button for a project brief with
the website, repository, key documentation and current operating requirements.
It includes no account credentials or business records and makes no network or
model request. If the clipboard is blocked, the text is selected for manual
copying. The owner pastes it into ChatGPT and adds their instruction. New chats
must inspect current repository/deployment evidence; the brief does not claim
to carry full prior conversation history or a live project status snapshot.

Dashboard refresh, charts, export, statistical forecasts, the ChatGPT links and
the handoff-copy action do not invoke OpenAI. The existing independent API chat
is labeled optional; only an explicit submission there requests an API answer.

## Optional API configuration and private working context

This is a separate OpenAI API conversation, not an embedded copy of the owner's
ChatGPT account or automatic history synchronization. Administrators can save
selected project notes as context. Thread and context access is owner-scoped,
even between separately authorized administrators. Strategy tasks are records
of planned work; changing their status does not execute business changes.

The owner saved the OpenAI API key in the correct Edge runtime on 2026-12-13.
An authenticated owner conversation completed at 12:17 UTC using `gpt-6-luna`:
1,321 input tokens, 74 output tokens and a conservative US$0.00036725 estimate.
The status endpoint reads configuration and stored usage without making a
provider request. Historical success is displayed separately from configuration:
replacing a key requires a new successful call to verify that replacement.
A GitHub Actions secret does not automatically exist in Supabase Edge secrets.

| Server environment variable | Meaning |
| --- | --- |
| `OPENAI_API_KEY` | Server-only OpenAI API credential; never store it in frontend code, Git, notes or an uploaded report |
| `ADMIN_AI_MODEL` | Model identifier; default `gpt-6-luna` |
| `ADMIN_AI_DAILY_BUDGET_USD` | May lower the administrator-chat budget; the database ceiling remains US$0.10 per UTC day |
| `ADMIN_AI_INPUT_UPPER_USD_PER_MILLION` | Conservative input cost rate; required when changing to a non-default model |
| `ADMIN_AI_OUTPUT_USD_PER_MILLION` | Output cost rate; required when changing to a non-default model |

Verify current official model availability/pricing before changing the model or
rates. API billing is separate from ChatGPT subscriptions. The global database
limits are US$0.10, 20 requests and 250,000 reserved/used tokens per UTC day,
across all administrators. Requests reserve budget before a provider call.
Ambiguous failures keep their conservative charge rather than freeing budget
that may already have been spent. The UI retries the same request ID to avoid
duplicate generation. Recorded request costs are conservative token estimates,
not a provider invoice or account-balance reading.

The UI displays daily usage, UTC reset time, recent successful calls, and the
4,000-byte question limit (about 1,300 Chinese characters). Each answer is capped
at 2,048 output tokens including reasoning. A response stopped at that limit is
saved with an explicit incompleteness notice when it has readable text; a request
with no readable output reports a specific length-limit error. Continuing is a
new counted request. Insufficient provider quota is reported separately from
temporary rate limiting. Validated rate-limit response headers are shown only
when the provider supplies them; they are not an account balance.

AI snapshots now use the selected days, platform and environment. New request
hashes include that scope, so retries cannot relabel an earlier response with a
different range. Budget checks and reservations use one UTC day captured after
the global budget lock, including calls waiting across midnight. The compact
prompt still selects a limited amount of recent context; it is not unlimited
conversation memory.

## Release, verification and recovery

Apply `20261213105947_admin_command_center_v1.sql`, followed by
`20261213113115_admin_web_traffic_scope_v1.sql` and
`20261213122500_admin_ai_limits_v1.sql`, once through the existing
Supabase migration process. The second migration preserves native QA rows,
marks them internal, and limits current traffic coverage to the website; it
does not rewrite the applied first migration. Deploy matching `admin-analytics`
and `admin-ai` source. Both functions use `verify_jwt=false`
because their handlers perform their own current Auth verification; this does
not make private actions anonymous. Publish the static assets through the
existing GitHub Pages workflow after the backend is ready.

Before publishing a revision, run the dedicated CI workflow. Its disposable
PostgreSQL fixture is self-contained and includes all three migrations; never run that
fixture against production. It checks private grants, role boundaries, report
corrections, quota enforcement, native QA preservation/isolation and owner-scoped
chat state. Endpoint tests avoid
real OpenAI calls. Client tests cover imports, forecasts, export sanitization,
telemetry privacy and session-change races.

After deployment, verify the ten private tables force RLS; only the service role
can execute the public gateway; a normal/unknown account cannot read the
dashboard; and the intended owner can read it. Inspect only bounded aggregate
results in verification logs. A database dashboard probe increments a private
rate counter; wrap a diagnostic probe in a transaction and roll it back if no
persistent side effect is desired. Confirm business billing/release settings
are unchanged.

For a frontend fault, roll back the static GitHub Pages release to a known-good
revision that retains the hosted-only collector guard. For an Edge regression,
redeploy a known-good matching source that retains the production-origin and
web-platform restrictions. Do not re-enable the initial native QA ingestion path.
Removing the AI key disables provider generation while preserving notes and
conversations. Revoking the dedicated role disables that account's private
access. Do not drop `admin_analytics` or delete imported reports/conversations
as a rollback. Retain the additive schema and write a reviewed forward migration
for schema repairs. Existing payment and content systems are independent of the
new command-center schema.

The dashboard reads at most 90 days of traffic observations. Bounded cleanup
removes older observations as later events arrive; there is no continuous purge
job in this release. Import revision history and private workspace records
remain available. Account-owned private records have account-deletion foreign-key
cascades. No raw IP, precise location, personal answer text or payment tokens are
added to these tables.
