# Admin AI conversation endpoint

`POST /functions/v1/admin-ai`, with a verified Supabase session and an approved
origin. Auth is refreshed through `/auth/v1/user` on every request. The owner must
have server-managed `analytics_admin: true`. Content-only `premium_editor` access
does not authorize this financial and strategy workspace. The private
database gateway checks the role again and owns thread/message/request identity.
Only the hosted web origins `https://playviralquiz.com` and
`https://guguqi520.github.io` are accepted. Native-app, localhost, preview and
automation-test origins cannot invoke the private AI endpoint.

## Browser contract

```js
{action:"status"}
// -> {ok:true,configured:false,connection_verified:false,model:"gpt-6-luna",
//     daily_limit_usd:0.10,usage:{requests:0,reserved_usd:0,
//       estimated_used_usd:0,reserved_tokens:0,used_tokens:0},
//     limits:{message_bytes:4000,output_tokens:2048,max_requests:20,
//       daily_tokens:250000,reset_at:"ISO UTC"},last_success:null,
//     advice_only:true,billing_separate:true}

{action:"chat",request_id:"UUID",thread_id:"UUID or omitted",
 message:"Question (at most 4000 UTF-8 bytes)",days:30,locale:"zh-CN",
 platform:"all",environment:"live"}
// -> {ok:true,thread_id,request_id,replayed:false,truncated:false,
//     message:{role:"assistant",content:"Answer"},model,
//     usage:{input_tokens,output_tokens,estimated_cost_usd,
//       cost_basis:"conservative_token_estimate",billing_amount_confirmed:false},
//     advice_only:true,connection_verified:true,provider_limits:null,limits:{...}}
```

`days`: 7, 30 or 90. `locale`: `en` or `zh-CN`. Missing server key returns HTTP
503 `ai_not_configured`; it never returns a fabricated answer. Status only reports
configuration readiness, not a successful live provider connection. Historical
`last_success:{completed_at,model}` is owner-scoped and cannot verify a rotated key.
Platform is all/web/android/ios; environment is live/test/all. Omitted values
default to all/live. Both filters and the date range follow the dashboard and
are bound to new request IDs for idempotent replay. Thread,
project-context and strategy-task CRUD live in `admin-analytics`.

After a network error, retry the same `request_id`. The gateway replays a completed
answer without another provider call. `request_in_progress` and `ai_result_pending`
must not trigger an automatic new request ID. Unknown provider outcomes retain a
conservative charge, avoiding free retries that could bypass budget controls.

A provider answer stopped specifically at `max_output_tokens` retains readable
text and a persisted incomplete-answer notice; its real token usage is settled.
If no readable answer was produced, `ai_output_limit` explains the failure.
`ai_provider_quota` identifies insufficient quota separately from temporary
rate limiting and does not claim a timed retry will replenish it. Only validated
numeric rate headers and bounded reset durations appear in `provider_limits`;
these are short-term request limits, not billing balance.

## Runtime configuration

The OpenAI key belongs only in Supabase Edge Function secrets as `OPENAI_API_KEY`.
Do not put it in HTML, mobile assets, localStorage, source control or browser API
calls. No key is read from a user request.

Optional server settings:

| Variable | Default / rule |
| --- | --- |
| `ADMIN_AI_MODEL` | `gpt-6-luna` |
| `ADMIN_AI_DAILY_BUDGET_USD` | `0.10`; may lower, cannot exceed SQL $0.10 ceiling |
| `ADMIN_AI_INPUT_UPPER_USD_PER_MILLION` | `0.25` for default model; required for a different model |
| `ADMIN_AI_OUTPUT_USD_PER_MILLION` | `0.50` for default model; required for a different model |

Rates are estimates, not invoice amounts. The default input rate deliberately
uses the highest listed Luna cache-write price, so input estimates can exceed
actual standard uncached or cached charges. Output uses standard token pricing.
Both the ordinary input ($0.10/M), output ($0.50/M), and cache-write rates were
checked against official OpenAI pricing on 2026-12-13:

- https://developers.openai.com/api/docs/models/gpt-6-luna
- https://developers.openai.com/api/docs/pricing

Every request reserves 12,000 tokens and approximately $0.004 before provider
work. The private SQL gateway limits admin AI globally to $0.10, 20 requests and
250,000 tokens per UTC day. This is an admin-chat limit, not enforcement of the
separate question-generation project's overall budget. API use is separate from
ChatGPT subscription billing.

The request sends at most 8,700 UTF-8 bytes of input and permits at most 2,048
output tokens. A 1,024-token allowance covers message formatting overhead in the
conservative reservation. There are no web, code, database or business-operation
tools attached to the model. A configured alternate model also requires rates
that fit the per-request and daily cap; missing rates fail closed.

## Data and authorization boundaries

The endpoint uses the OpenAI Responses API with `store:false`. Conversation
history is bounded and managed by this project's private database. Only explicit
aggregate metric fields enter the snapshot. Personal records, emails, transaction
identifiers, access tokens and arbitrary unexpected database fields are omitted.
Selected project notes are redacted, bounded, and labeled untrusted background.

Existing ChatGPT conversation history does not sync automatically. The owner can
import selected context through the private project-notes UI. Advice cannot
change production settings; strategy tasks are a separate persistent action log.

## Verification

No paid provider call is required:

```text
node --test tests/admin_ai_edge_test.mjs
deno check supabase/functions/admin-ai/index.ts
```

The tests inject network calls and exercise fresh authorization, private RPC
identity, missing configuration, streamed body bounds, aggregate projection,
context redaction, token reservation, idempotent replay, vendor failure handling,
and ambiguous persistence. Root deployment must supply only `index.ts` and
`handler.ts`; the tests and this document are repository evidence.
