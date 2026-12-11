# Account deletion request gateway

This endpoint records authenticated requests and supports a restricted manual
processing queue. It **does not delete an Auth user, erase application data,
cancel a subscription, grant access, or send email**. A saved request means
`requested`, never `completed`.

## Source and installation

The reviewed SQL is `supabase/design/account-deletion-request-v1.sql`. It is a
design candidate, not a claimed installed migration. Install it only after the
SQL/Edge/UI checks and operator workflow review; record the actual migration
identifier supplied by the deployment tool/history. Do not invent a timestamp.

Deploy `index.ts` as `account-deletion-request` with `verify_jwt=false`, matching
`supabase/config.toml`. The handler independently verifies the bearer with
GoTrue `GET /auth/v1/user`, requires a normal confirmed, nonanonymous account,
and passes only that verified UUID to the server-only RPC. Exact permitted
origins are the production website, its GitHub Pages origin, Android
`https://localhost`, and iOS `capacitor://localhost`. Origin is never identity.
No new credentials are needed: the existing server environment's Supabase
secret key or legacy service-role key is used only for the restricted RPC.

No browser user can call the RPC directly, read the private schema, or choose
another actor UUID. The SQL gateway rechecks confirmation, normal role,
nonanonymous/unbanned account status, and fresh `raw_app_meta_data.premium_editor`
for every administrative action. No grants or account metadata are changed.

## Requests and retained data

| Action | Caller | Result |
| --- | --- | --- |
| `status` | Verified account | Own latest receipt and whether the existing operator role is present |
| `submit` | Verified account, explicit confirmation and current copy version | One pending request per account; retry keeps the same receipt/deadline |
| `cancel` | Owner of a `requested` receipt | Withdraws before processing begins; preserves the account |
| `admin_queue` | Fresh existing operator role | At most 20 pending receipts per page, account UUID and language; no emails or gameplay |
| `admin_start` | Fresh existing operator role | Changes `requested` to `processing`; no deletion |
| `admin_complete` | Fresh existing operator role | Requires `processing`, the Auth row already absent, cleanup acknowledgment and completion-notification acknowledgment |

Each receipt stores a random UUID, account reference, locale, confirmation
version, status, creation/target/update/closure times, and completion
acknowledgments. The operational target is normally **within 30 days**; the
database fixes `target_by` at submission plus 30 days and retries do not extend
it. The queue is ordered by that deadline. Authorized processing must occur
before the target; a deadline alone does not perform deletion or notify anyone.

The private event table records only request UUID, operator/account reference,
event, and time. Auth deletion sets account references to null so the minimal
completion receipt can survive without a retained copy of the account UUID or
email. Rate-limit rows cascade on account deletion. Completed/withdrawn
receipts and their events become eligible for cleanup after 90 days; up to 50
eligible receipts are removed on an authenticated gateway call. There is no
independent scheduled purge, so do not claim deletion exactly at the 90-day
boundary. Open requests remain until processed or withdrawn.

## Actual operator fulfillment required before App Store submission

1. Open `account-deletion.html` using an ordinary sign-in session with the
   already-authorized operator role. Review the pending queue and mark the
   selected receipt as processing. The interface does not expose an email list.
2. Use the approved account administration process for that exact account UUID.
   Retain only records actually needed for the disclosed legal/security
   purposes. Verify the current schema's account relationships, including
   profiles/consents/gameplay, Skill Paths sessions/answers/progress, and billing
   records; do not assume every retained billing audit/tombstone is cascaded.
   Inspect only the selected account information needed for fulfillment.
3. Handle subscription renewal separately through its actual payment provider.
   Explain any continuing renewal and retained records to the account holder.
   Do not require the user to write an email or speak to support merely to
   initiate their normal request.
4. Perform the separately authorized account/data deletion and send a completion
   confirmation through the existing operator process. This code has neither
   an Auth-admin deletion API call nor an email-sending integration. Obtain the
   needed confirmation destination through the approved account process before
   erasure, and do not export it into logs or this request table.
5. Refresh the queue. The completion controls appear only after the account
   reference is null. Confirm both actual data cleanup and delivery of the
   completion notice. The server checks absence again; an account that still
   exists cannot be marked completed by the interface or by an RPC request.

The authenticated receipt can be viewed while the account exists. After actual
deletion the normal session stops working; completion communication comes from
the operator process above. There is no custom anonymous receipt link or public
bearer secret. A lost-account email fallback remains optional for recovery.

Apple permits manual processing when the app states the processing time and
provides confirmation after completion; nonregulated apps must let users
initiate deletion without requiring customer-support email/chat/phone flows.
This intake implementation alone is **not** a completed deletion acceptance
test or a claim of App Store approval. Before submission, the operator process,
real account/data cleanup, final notification, and renewal guidance must be
exercised on an authorized disposable account.

Official guidance reviewed 11 December 2026:
<https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion>.

## Focused verification

Use a disposable PostgreSQL database for
`supabase/tests/account_deletion_fixture.sql`; it contains synthetic account
deletion only inside the fixture. CI runs it in its own database. The optional
local PGlite runner is `tests/run_account_deletion_sql_tests.mjs` and never
connects to Supabase. Edge tests run with network and environment access denied.
Browser contract tests cover explicit confirmation, queue-versus-completed
wording, safe login continuation, failed responses, session isolation and
clearing stale operator rows. They do not prove a live installation, email
delivery, real erasure, or native device rendering.
