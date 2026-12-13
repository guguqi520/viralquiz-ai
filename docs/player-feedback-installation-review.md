# Player feedback installation review — 2026-12-13

## Implemented scope

The new private inbox accepts anonymous free-game/question reports, optional authenticated Premium/training references, general help, suggestions and complaints. It stores actual tickets, supports existing `premium_editor` managers listing/reading/marking their state, and returns a random receipt only after a successful database operation. There is no mail transport, bulk export, public ticket lookup, payment action, membership grant, account deletion, or question-content read path.

The API contract, exact limits and operational constraints are documented in `supabase/functions/player-feedback/README.md`. The accompanying frontend work is integrated separately by the parent task. The backend commit does not alter frontend files.

## Read-only project checks

Before implementation, the connected Supabase SQL tool inspected Sydney project `trfnodkchvztuomvvtkm`:

- No table/view/schema name matched the feedback, support, contact or complaint names searched outside system schemas. This is a targeted inventory, not proof that unrelated schemas have no text fields.
- The existing `vq_account_deletion_gateway_v1` is service-role-only, SECURITY DEFINER with empty search path, and uses fresh `auth.users.raw_app_meta_data.premium_editor` as the established manager role.
- Its active-account check requires `role = authenticated`, confirmed email, `is_anonymous = false`, no active ban and no deleted timestamp. Feedback reuses that established check without requiring a paid entitlement.
- `postgres` and `service_role` have BYPASSRLS; `anon` and `authenticated` do not. New tables revoke schema/table grants even from `service_role`, so it cannot read them directly despite BYPASSRLS. Only the gateway has EXECUTE for that role.

Only system/schema metadata and the existing gateway source were inspected. No production questions, feedback, Auth account rows, billing credentials or personal messages were read for this assignment. No production DDL, function deploy, synthetic ticket or other write was performed by this backend task.

## Additive migration

`supabase/migrations/20261213031546_player_feedback_inbox_v1.sql` was generated with:

```sh
supabase migration new player_feedback_inbox_v1
```

The installed CLI was 3.6.0. The migration creates a new private schema with three FORCE RLS tables, one unexposed helper and one service-only public SECURITY DEFINER gateway. It relies on existing `extensions.pgcrypto` functions and `auth.users`/`auth.uid()`, which already exist on the application project. It does not replace existing functions, reference course function hashes, alter Auth records, touch billing/release tables, or add policies to private question tables.

The only config addition is `[functions.player-feedback] verify_jwt = false`, required for the intended anonymous intake. Identity and manager checks are performed explicitly by the handler and again by SQL. All other function auth settings remain unchanged.

## Actual local verification

| Verification | Result |
| --- | --- |
| Disposable PostgreSQL 17.12 instance | 76 expanded SQL statements passed |
| Synthetic SQL assertions | 271 passed |
| Anonymous service-only insert | Actual persisted row and receipt; no private-source question lookup |
| ACL and FORCE RLS | Catalog checks and real anon/auth/service permission-denied executions passed |
| Idempotence and conflict | Canonical normalized payload/actor hash, original receipt recovery, changed-body/actor conflicts passed |
| Concurrency | Two real dblink connections both blocked on the actual advisory lock; one insert for duplicate UUID and one winner for the final shared rate token |
| Manager read/status | Verified editor only; forged user metadata/string admin denied; exact microsecond optimistic lock and role revocation passed |
| Sensitive input | Structured credentials/cards rejected without storing a row; ordinary password/verification-code help accepted |
| Limits and retention | All five shared caps, account hourly cap/reset, bounded expiry cleanup and status-event cascade passed |
| Billing/content separation | Synthetic existing release switches and protected source data remained unchanged |
| Edge and transport | 19 Node 24 tests passed, with Auth and REST calls fully mocked |
| Deno | Local version 2.9.9 type check passed, without remote module resolution |

Local Supabase's full Docker stack is unavailable. The SQL fixture therefore used a real standalone PostgreSQL 17.12 server, not a SQL mock. The fixture includes `pgcrypto` and `dblink`; the migration alone is the deployable part. The SQL fixture must never be run on production.

The targeted SQL checks verify the new objects' ACL, RLS, no policies, search path and constrained gateway behavior. They are not a claim that the whole project has passed Supabase Security Advisor. The deployment owner should run the project's Advisor after the reviewed migration and triage any new relevant findings against the existing baseline.

## Integration and release sequence

1. Review and integrate the backend commit with the shared feedback form and manager inbox UI. Add `node --test tests/feedback_inbox_test.cjs` and the shared-form tests to the feedback CI job once those files are integrated.
2. Pass the feedback CI job and the existing public-site build/affected frontend tests.
3. Review the generated additive SQL and apply that file only to the exact Sydney project. Keep the synthetic fixture local/CI.
4. Deploy the reviewed `player-feedback` Edge function with its config. The normal Edge service credential is sufficient; no new mail/captcha secret is needed.
5. Verify deployed function metadata, the public gateway ACL/search path, new table FORCE RLS and absence of client policies/grants. Run Security Advisor.
6. Submit a clearly marked synthetic reason-only report through the actual deployed route, verify its receipt against the private inbox, replay its request UUID, verify conflict/invalid inputs, and inspect/mark its state through a verified manager session. A synthetic receipt is evidence of plumbing only; do not describe it as a real user report. Remove synthetic private rows only through an explicitly reviewed operator cleanup and preserve non-content verification evidence.
7. Check real anonymous web/native flows and a manager logout/expired-session boundary. The application must show an actionable error on 429/503 and never say an email was sent.

This assignment stops before production DDL/deployment. No account role was created or changed to make a manager test pass. Existing authorized manager credentials or a legitimate browser session are needed for live manager acceptance.

## Practical boundaries

- Anonymous capacity is shared: 120 accepted tickets/hour and 600/day, within the global 60/minute, 600/hour, 3,000/day caps. A guest traffic spike can affect another guest. No per-device/IP promise is made, and there is no installed captcha/WAF rule.
- Optional logged-in submissions additionally have a 20/hour confirmed-account cap. Clients cannot supply the bucket identity; a valid Auth lookup and a fresh database account check are required.
- Request/body limits and format-based sensitive-input rejection reduce accidental data collection; they cannot classify all personal information in free text. The UI must avoid sending question/answer text automatically and ask users to omit credentials/payment details.
- A manager sees recent tickets on demand. The list omits message and address; only the single-ticket action returns them, without raw Auth identity.
- Expiry is activity-triggered, not a guaranteed daily task. The API excludes records older than 90 days; rows may remain physically present while the service is inactive. No email delivery or response-time commitment is made.
- The same status-control gateway supports reopening (`open`) as well as `in_progress` and `resolved`. It records only state-change metadata and a manager digest. It cannot rewrite the submitted message or optional address.
