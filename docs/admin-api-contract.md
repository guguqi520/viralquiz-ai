# Admin command center API v1

`POST https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/admin-analytics`.
All requests require the existing Supabase bearer session except `traffic`.
Administrator role is server-managed `analytics_admin === true`; database
authorization is checked independently. Question-editor permissions do not grant
access to financial reports, strategy notes or AI conversations.

## Dashboard

Request: `{action:"dashboard", days:30, platform:"all", environment:"live"}`.
Days are 7, 30, 90; platform all/web/android/ios; environment live/test/all.
All day buckets returned in `series` use UTC, while imported store dates retain
their source timezone and must be charted separately.

Response:

```js
{
  ok: true, schema_version:1, generated_at:"ISO", days:30,
  filters:{platform:"all",environment:"live"}, timezone:"UTC",
  kpis:{accounts:0,new_accounts:0,active_players:0,online_players:0,
    rounds:0,completed_rounds:0,active_seconds:0,average_active_seconds:0,
    page_views:null,traffic_sessions:null,paid_orders:0,active_members:0,
    store_downloads:null,completion_rate:null,correct_rate:null},
  series:[{date:"YYYY-MM-DD",complete:true,new_accounts:0,active_players:0,
    rounds:0,completed_rounds:0,active_seconds:0,page_views:null,
    traffic_sessions:null,paid_orders:0}],
  breakdowns:{ages:[{key:"unknown",value:0}],languages:[],countries:[],
    platforms:[],categories:[{key:"logic",value:0,rounds:0,
      completed_rounds:0,active_seconds:0,correct_rate:null}],pages:[],referrers:[]},
  purchases:{by_provider:[{provider:"google_play",environment:"live",
    paid_orders:0,active_members:0}],by_product:[],states:[],
    revenue:[],amounts_available:false,
    note:"Verified order counts; purchase amounts are not recorded in the operational ledger."},
  stores:{series:[],breakdowns:[],totals:[],imports:[]},
  retention:{d1:{eligible:0,returned:0,rate:null},d7:{eligible:0,returned:0,rate:null}},
  operations:{questions:{premium:0,daily:0,training:0},daily_generation:[],
    ai_spend_usd:0,feedback:[],daily_sessions:0,training_sessions:0},
  sources:[{id:"player_activity",status:"connected",latest_event_at:null,
    latest_report_date:null,updated_at:null,note:"..."}],
  coverage:{activity_since:null,rounds_since:null,traffic_since:null,
    traffic_platforms:["web"],activity_platform:false,
    languages:"daily_and_training_sessions_plus_new_traffic",ages:"self_declared",
    traffic:"session_scoped_observations",test_accounts_excluded:true},
  context_notes:[],strategies:[]
}
```

Historical rounds have no reliable platform. When platform != all, activity KPIs
and series values are `null`, rather than relabeling history. Current traffic
collection covers the hosted website only. Android/iOS traffic KPIs and daily
series are `null`; `coverage.traffic_platforms` explicitly returns `["web"]`.
Store data retains its reported platform. Zero means observed zero; null means
unavailable.

Historical observations from unreleased native QA builds are preserved with a
server-managed `is_internal` flag. The live traffic view excludes both internal
observations and known test users. The test view includes either category; all
includes both. Preserved native QA observations are visible in the test/all
environment when the platform filter is all, without claiming released native
collector coverage. Clients cannot supply or change `is_internal`.

## Store import

Admin action `import_store`:

```js
{action:"import_store", source:"google_play", report_key:"installs-2026-12-country",
 dimension:"country", timezone:"America/Los_Angeles", rows:[
 {date:"2026-12-12",key:"AU",metric:"downloads",value:3,currency:null}
]}
```

Sources google_play/apple; dimensions total/country/language/app_version/product.
Metrics downloads/redownloads/updates/uninstalls/store_visitors/purchases/
gross_sales/refunds/net_proceeds. Currency required for money metrics (amounts
are decimal currency units, never guessed); net_proceeds can be negative after
refunds/adjustments. Download reports retain Google Pacific or Apple UTC dates.
Financial imports declare their own UTC or Pacific source timezone (Google sales
and Apple Sales & Trends use different timezones from their download reports).
Do not combine incompatible timezone cells in the same metric/day/dimension.
At most 1000 rows, bounded numeric
values, one natural key date/key/metric/currency per row. Null values represent
suppressed/missing metrics. Imports are transactional and idempotent. A new
revision with the same source/report_key removes cells still owned by the old
revision, then inserts the full replacement. A different report key can correct
individual natural-key cells without summing versions. Replaying an older
revision returns `stale_report_revision`; retrying an identical file whose cells
were changed by a different report returns `report_cells_changed`. Neither error
silently overwrites a later correction. Independent dimensions are never added.
Returns `{ok:true,imported_rows:n,report_key,import_id}`.

`stores.series`: `{source,date,metric,value,currency,dimension,timezone}`.
Totals choose total dimension if present, else country, else language, else
app_version, for each source/metric/currency; they never add dimension totals.
`stores.breakdowns`: `{source,dimension,key,metric,value,currency}`.

## Private notes, conversations and strategy tasks

All stored records belong to the authenticated administrator. Actions may be
called on admin-analytics except `chat`, which goes to `/functions/v1/admin-ai`.

- `threads` -> `{ok:true,threads:[{id,title,created_at,updated_at}]}`.
- `thread_create` `{title}` -> `{ok:true,thread:{id,title,...}}`.
- `thread_read` `{thread_id}` -> `{ok:true,thread,messages:[{id,role,content,created_at}],context_notes:[...]}`.
- `context_save` `{title,content}` -> `{ok:true,note:{id,title,content,updated_at}}`.
- `strategy_save` `{title,description}` -> `{ok:true,strategy:{id,title,description,status:"planned",...}}`.
- `strategy_update` `{strategy_id,status}` with planned/in_progress/done/archived.
- AI chat contract is owned by `admin-ai`; see that endpoint's companion document.

No strategy task mutates live prices, advertisements, payments, releases or players.
This is a persistent decision/action log. Existing ChatGPT conversations are not
automatically synchronized; selected project notes can be imported as context.

### AI connection, limits and data scope

`admin-ai` status accepts `{action:"status"}` and returns configuration readiness,
global daily usage, `limits:{message_bytes:4000,output_tokens:2048,max_requests:20,
daily_tokens:250000,reset_at:"ISO"}`, and owner-scoped
`last_success:{completed_at:"ISO",model:"gpt-6-luna"}|null`.
Its `connection_verified:false` is deliberate: an earlier call cannot prove a
subsequently rotated key. A successful new provider call returns true, while
an idempotent stored replay returns false.

Chat payload: `{action:"chat",request_id:"UUID",thread_id:null,message:"...",
days:30,platform:"all",environment:"live",locale:"zh-CN"}`. Optional platform
and environment default to all/live and use the dashboard's exact enums. The
gateway binds new request IDs to the question and report scope as well as the
existing owner/model/thread checks. Changing scope while retrying returns
`request_conflict`; it does not make another paid request.

Success includes `truncated`, `limits` and optional `provider_limits`. A provider
response stopped by `max_output_tokens` can retain nonempty answer text with a
persisted length notice. Invalid/unsafe incomplete outcomes are still rejected.
`ai_output_limit` means no readable answer fit within the cap. `ai_provider_quota`
means insufficient provider quota and has no timed-retry header; temporary
throttling remains `ai_provider_rate_limited`. Only allowlisted numeric limits and
bounded reset durations may be returned, never raw headers or provider errors.

## Traffic ingestion

`{action:"traffic",event_id:"UUID",session_id:"UUID",page:"index.html",
platform:"web",language:"en",device:"desktop",referrer:"direct"}`.
Optional verified bearer associates an account; no bearer records a session only.
Only `platform:"web"` is accepted in this release. Allowed browser origins are
`https://playviralquiz.com` and `https://guguqi520.github.io`; localhost and native
Capacitor origins are rejected. The client also skips automated browser sessions
and native platforms. Future native measurement requires a separate collector
release and explicit changes to the ingestion and coverage contracts.
One page-view event per call; repeated event_id is idempotent. No precise location,
raw IP, email, query string, full referral URL, or hardware fingerprint is stored.
Country remains unknown until an actual authorized source provides it.
Front-end session UUID is stored only in sessionStorage. `traffic_sessions`
therefore means observed browser sessions, not unique people or installations.
