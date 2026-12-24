# Private player feedback

This endpoint stores a real private inbox ticket and returns its random reference. It does not send email, create a payment/refund, grant membership, retrieve a reported question, or change any publication controls. A receipt means the feedback reached this inbox; it does not promise a reply or a resolution time.

## Deployment boundary

The implementation targets the existing Sydney project `trfnodkchvztuomvvtkm`. The additive migration is `supabase/migrations/20261213031546_player_feedback_inbox_v1.sql`, generated with Supabase CLI 3.6.0. It creates only `player_support`, its private tables/helper, and `public.vq_player_feedback_gateway_v1`. It has no dependency on course hashes or other feature migrations.

Apply the existing v1 and locale migrations followed by `20261216020000_private_question_evidence.sql` before deploying the v2 `player-feedback` handler. See [deployment and verification guidance](../../../docs/private-question-evidence-deployment.md). The function configuration deliberately sets `verify_jwt = false` because guests may submit. The handler independently verifies any supplied Bearer with `/auth/v1/user`; inbox management always requires verified server-managed `app_metadata.premium_editor === true`, which the database checks again against the current Auth row.

The Edge-provided `SUPABASE_SECRET_KEYS.default` or legacy `SUPABASE_SERVICE_ROLE_KEY` supplies the server credential. No new secret, captcha account or mail provider is required. A modern secret key is sent only in `apikey`; a legacy service JWT is also used as its own Bearer. A player's token is never forwarded to the service-only RPC.

After review and deployment, run Security Advisor and the production metadata checks described in `docs/player-feedback-installation-review.md`. The local implementation and fixture are not evidence of a production deployment.

## Submit contract

`POST https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/player-feedback`

Headers are `Content-Type: application/json`, the existing public key in `apikey`, and optionally `Authorization: Bearer <user JWT>`. Omit Authorization for guest feedback. Supplying an expired or malformed Authorization returns `401 invalid_session`; the handler does not silently change its identity to guest. Web and native origins use the same existing exact allowlist: `https://playviralquiz.com`, `https://guguqi520.github.io`, `https://localhost`, and `capacitor://localhost`.

```json
{
  "action": "submit",
  "request_id": "20000000-0000-4000-8000-000000000001",
  "topic": "translation_issue",
  "question_id": "gq-example-reference",
  "locale": "de",
  "mode": "premium-training",
  "platform": "web",
  "version": "3.6",
  "message": "The wording is unclear.",
  "reply_email": "player@example.invalid"
}
```

`request_id` is a UUID generated in component memory. Keep it and the exact submission unchanged on a retry after a network error. Create a fresh UUID for a new feedback item or after the user edits a previously attempted item. Do not persist the message, email or token to local/session storage, analytics, a service-worker cache or a retry log.

| Field | Accepted value |
| --- | --- |
| `topic` | `wrong_answer`, `unclear_question`, `broken_question`, `translation_issue`, `technical_issue`, `suggestion`, `complaint`, `contact`, `general-game` |
| `question_id` | Optional opaque ASCII reference, max 160 characters, `^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$`. Required for the first four question topics. |
| `locale` | `en`, `zh-CN`, `es`, `pt-BR`, `ja`, `de`, `fr`, `zh-TW`, `id`, `ko` |
| `mode` | Bounded context slug, `^[a-z][a-z0-9_-]{0,39}$` |
| `platform` | `web`, `android`, `ios` |
| `version` | `^[A-Za-z0-9][A-Za-z0-9._+-]{0,31}$` |
| `message` | Optional plain text, at most 1,500 Unicode code points after trimming ASCII spaces/tabs/newlines. Newlines and tabs are allowed. Other control characters and malformed Unicode are rejected. |
| `reply_email` | Optional ASCII address, at most 254 characters after the same trimming. The server does not verify ownership. The website and packaged app may prefill it from a verified active sign-in via the Auth user endpoint; the player may change or clear it before submitting. No session token is attached to the feedback request. |
| `question_snapshot` | Omit for opt-out, unsupported modes, Premium and general support. For eligible public reports only, send a bounded object with a prompt, ordered options, optional selected/revealed indices and an optional time limit. Maximum 12,000 bytes as PostgreSQL JSONB text. |

Empty optional text fields and JSON null normalize to null. The streamed v2 JSON body is limited to 24,576 bytes. The v1 gateway still caps the remaining fields at 8,192 bytes. Unknown fields are rejected, including top-level question text, options, answer, scores, user IDs, IP, device IDs, card details, passwords and tokens. Do not automatically send any question or answer text in `message`; it is the player's optional short explanation.

Opaque references such as `visual-arcade:v1:odd-1`, `puzzle-lab:v1:ordering:<seed>:<index>`, `legacy:v1:<sha256>` and existing `gq-...` IDs are accepted without a source question lookup. A report can refer to private content without giving an anonymous caller any new content read permission. All client-supplied context is a claim, not proof of access or of a defect.

On a committed ticket, the response has exactly:

```json
{
  "ok": true,
  "ticket_reference": "VQ-1234567890ABCDEF1234",
  "received_at": "2026-12-13T08:01:02.123456+00:00",
  "duplicate": false
}
```

The `VQ-` reference contains 80 random bits. No public endpoint retrieves a ticket by reference. A duplicate returns the original reference/time and `duplicate: true`, without inserting or charging another submission. The canonical request hash binds all normalized fields and the verified actor (or guest). Reusing the UUID with different content or a different actor returns `409 request_conflict` without revealing the original ticket.

## Limits and sensitive input

The limits apply to newly created tickets in fixed-duration windows that begin on the bucket's first accepted request after a reset:

| Scope | Capacity |
| --- | --- |
| All callers combined | 60 per minute, 600 per hour, 3,000 per day |
| All guests combined | 120 per hour and 600 per day |
| Each confirmed account | 20 per hour, within the same global limits |

The guest limits are shared capacity, not a per-person or per-device quota. No raw IP, IP hash, user agent, browser fingerprint or persistent guest identifier is collected. This deliberately avoids requiring an account for help. It also means a burst or abusive caller can temporarily consume capacity for other guests. CORS is not bot authentication. A captcha or infrastructure abuse control would require separate work; this implementation does not claim to provide one.

The database serializes receipt creation and all relevant counters with a transaction advisory lock, checks every cap before changing any counter, and inserts the receipt in the same transaction. Actual separate database connections test both duplicate races and competition for the final available token. Confirmed account identity comes exclusively from Auth and is checked again for active status, confirmed email, non-anonymous status and bans/deletion; request data cannot select a different account's bucket.

Obvious Bearer/JWT values, common API-secret formats, explicit `password: value` / `CVV=123` style assignments, and 13–19 digit Luhn-valid card candidates are rejected before storage. “Forgot password”, “cannot receive a verification code”, “密码重置失败” and similar help requests are accepted and regression-tested. This format detector cannot guarantee that arbitrary prose contains no personal information; the UI must still tell players to omit passwords, payment information and tokens. It does not log rejected content.

Errors have `{ "ok": false, "error": "..." }`:

| HTTP | Code |
| --- | --- |
| 400 | `invalid_request`, `sensitive_information` |
| 401 | `invalid_session` |
| 403 | `invalid_origin`, `admin_required` |
| 404 | `ticket_not_found` (manager only) |
| 405 | `method_not_allowed` |
| 409 | `request_conflict`, `status_conflict` |
| 413 | `invalid_request` (oversized body) |
| 429 | `rate_limited`, plus numeric `retry_after_seconds` and `Retry-After` |
| 503 | `service_unavailable` |

All responses and internal fetches use `no-store`. Provider exceptions, internal SQL, raw RPC payloads, identities and credentials are never returned or logged by application code. A malformed “success” without a real receipt is returned as 503.

## Manager inbox

These actions use the same endpoint and require a current confirmed editor session. Ordinary users, guests, `user_metadata.premium_editor`, and the string `"true"` do not grant access. The SQL function rechecks the current server-owned Auth metadata on every action, so role revocation takes effect immediately. There are no direct client table SELECT or UPDATE grants.

### List

```json
{"action":"admin_list","limit":20,"offset":0,"status":"open","topic":"translation_issue"}
```

`limit` defaults to 20 and is bounded to 1–20. `offset` defaults to 0 and is bounded to 0–10,000. Omit `status` or `topic` to include all values. There is no cursor field in v1. Results are ordered newest first and include only tickets received within 90 days:

```json
{
  "ok": true,
  "items": [{
    "ticket_reference": "VQ-1234567890ABCDEF1234",
    "topic": "translation_issue",
    "question_id": "gq-example-reference",
    "locale": "de",
    "mode": "premium-training",
    "platform": "web",
    "version": "3.6",
    "verified_account": false,
    "status": "open",
    "received_at": "2026-12-13T08:01:02.123456+00:00",
    "updated_at": "2026-12-13T08:01:02.123456+00:00",
    "has_message": true,
    "has_reply_email": true
  }],
  "has_more": false
}
```

List responses omit message and email. `verified_account` only says that an active confirmed account accompanied this submission; it does not mean paid membership or question ownership was checked.

### Read one

```json
{"action":"admin_get","ticket_reference":"VQ-1234567890ABCDEF1234"}
```

Returns `{ok:true,ticket:{...}}`, where `ticket` has the same base metadata as a list item, plus `message: string|null` and `reply_email: string|null`, and without the two `has_*` fields. Render these values with `textContent`, never as HTML. No raw Auth identity, idempotency hash or request UUID is returned. There is no bulk export action.

### Mark handling status

```json
{
  "action": "admin_set_status",
  "ticket_reference": "VQ-1234567890ABCDEF1234",
  "status": "resolved",
  "expected_updated_at": "2026-12-13T08:01:02.123456+00:00"
}
```

States are `open`, `in_progress`, and `resolved`. Preserve the exact `updated_at` string from the latest detail response; constructing a JavaScript Date and converting it back can lose database microseconds. A stale version returns `409 status_conflict`. Refresh details before retrying. Successful updates return `{ok:true,ticket_reference,status,updated_at}`. Setting the already current state with its current version does not create another event.

The gateway can change only these states. It cannot replace the complaint, change its reply address, delete arbitrary tickets or send mail. Status events retain the prior/new states, time and a domain-separated SHA-256 digest of the verified manager ID, without message, email or token.

## Storage and retention

`player_support.tickets`, `rate_limits`, and `status_events` all have ENABLE and FORCE RLS, no public/client policies, and no schema/table/sequence grants to `anon`, `authenticated`, or `service_role`. Only the service role has EXECUTE on the narrowly scoped public gateway, which runs as the existing database owner with an empty search path. The project's `postgres` owner has BYPASSRLS; this was verified read-only before implementation.

Tickets contain only the approved context, optional player-entered message/address, random reference, canonical request digest, UUID, timestamps, verified-account boolean and handling state. They do not store the Auth user ID. Temporary account rate keys and manager event actors contain domain-separated hashes, not raw IDs. There is no separate body or token cache.

Manager APIs exclude tickets older than 90 days. Each accepted new ticket deletes up to 50 tickets older than 90 days (with their status events) and up to 100 rate buckets older than two days. This is bounded, activity-triggered cleanup. It is not a scheduled purge guarantee: an inactive service can retain old rows until later successful activity or an operator-approved cleanup. Idempotent receipt recovery lasts while its ticket is retained. No cron job or new service is installed.

## Verification

```sh
node --test tests/player_feedback_edge_test.mjs
deno check --no-config --no-remote supabase/functions/player-feedback/index.ts
psql -v ON_ERROR_STOP=1 -f tests/player_feedback_db_fixture.sql
```

The SQL fixture must run in an isolated empty database only; it creates synthetic Auth roles/users, dummy protected source content and billing switches, plus `pgcrypto` and `dblink`. Its dblink connections use only the disposable PostgreSQL fixture credential. Never run the fixture on the application project.

The Node transport tests mock every network call. The actual SQL tests use real PostgreSQL 17 with separate connections for contention. Local results: 19 Edge/transport test cases and 271 SQL assertions over 76 statements passed, including actual SELECT/UPDATE/RPC permission failures and atomic duplicate/rate races. Deno 2.9.9 type checking also passed. Live Auth, Edge routing, provider runtime and a manager UI session require the separate post-deployment acceptance step.


## Required evidence (v3)
The public intake rejects whitespace/format-only descriptions without valid
`question_snapshot` or `screenshot_jpeg` (a selected, bounded JPEG). A topic,
reference, optional email or diagnostics alone does not create a ticket.
The client re-encodes the selected image to JPEG; the Edge validates JPEG
structure, max 1440px per edge and max 192,000 base64 characters, with 220,000-byte
body cap. The optional diagnostics object accepts only page basename, device
model and OS version. The service-only v3 wrapper delegates to the original
v2/v1 validation, authorization, rate limits, retention and receipt locking.
Images and diagnostics are stored only in the private support ticket; manager
detail alone returns them. No receipt or list returns image or diagnostics.
Deploy migration before Edge and website. Do not deploy a new Android release
or change store disclosures without the existing release authorization.
