# Player email and usage rollout — 10 December 2026

## Scope and release status

Requested: align first-signup and returning-user email codes, issue six-digit codes, improve deliverability, require a verified email before normal gameplay, and provide private per-player usage and optional preference reporting.

The backend is installed. Frontend publication and the six-digit provider cutover are still pending the final client regression run and Pages verification. This record must not be read as evidence that those pending actions have happened.

## Production backend

- Project: `trfnodkchvztuomvvtkm` (`viralquiz-premium-au`).
- Migration: `20261210154249_player_analytics_verified_accounts_v1`.
- Reviewed source: `supabase/design/player-analytics-reviewed.sql`; applied copy in `supabase/migrations/`.
- Edge function: `player-analytics`, version 1. Platform JWT checking is disabled because the function independently calls GoTrue with the supplied bearer and requires a verified email; administrator requests also require trusted `app_metadata.premium_editor`. The database rechecks the current administrator role in `auth.users`.
- `player_insights.profiles`, `rounds` and `consent_history` all use RLS and FORCE RLS. Public, anonymous, authenticated and service roles have no direct table access. The service role can execute only the reviewed public gateway, not its private helpers.
- The new tables were empty immediately after installation. No historical play records or marketing consent were invented or imported.
- Real endpoint checks: allowed-origin OPTIONS 204; anonymous request 401; invalid bearer 401; untrusted origin 403. No account state was modified by those probes.
- The post-deployment security advisor returned no new warnings. The existing password-protection subscription warning remains outside this email-OTP change.

## What is measured

Verified account identity, canonical gameplay category, start/completion counts, bounded cumulative question/correct/timeout totals, and estimated active foreground seconds. The client pauses idle/background measurement; the server deduplicates sequences, limits elapsed-time increments and permits one open round per account. These are product-use estimates, not audited scores or evidence of attention.

Event bodies exclude email, token, raw answers, question content/IDs, personality or relationship results, location, IP address and device fingerprints. The bearer is used only for authorization. The administrator may see email from the separate account record alongside aggregates. No marketing messages or exports are implemented or sent by this release.

Marketing is optional and defaults to false. Explicit saves record consent version/source/time and withdrawal. The category/difficulty/session-length survey is optional. Reports cover the most recent 90 days; old rounds are pruned in bounded batches when the service is used. There is no unattended nightly deletion promise. Account, preference and consent records follow account deletion and necessary recordkeeping policy.

## Email configuration

Both **Confirm sign up** and **Magic link or OTP** were saved in the actual Dashboard with subject `Your ViralQuiz sign-in code` and the code-only body in `supabase/auth/email-otp.html`. The first-signup template previously contained only a confirmation link. The new body includes `{{ .Token }}` and no confirmation links, images or promotional content.

Dashboard observation: custom SMTP is enabled, host `smtp.resend.com`, port `465`, sender name `ViralQuiz AI`; stored SMTP credentials were not read or changed. Existing OTP expiry is 600 seconds. OTP length was still 8 at this checkpoint; the planned cutover is 6 after publishing the compatible client. The client accepts an unexpired previous eight-digit code as well as a new six-digit code; verification always remains server-side.

Known Resend sending DNS records and DKIM public key are present. Missing apex SPF was not a demonstrated spam cause. See `supabase/auth/README.md` for observed DNS and official documentation. Gmail access requires reconnection, so the current message authentication headers and actual inbox/spam placement have not been verified. Simplifying the templates does not guarantee inbox placement.

## Validation evidence

- PR 143: https://github.com/guguqi520/viralquiz-ai/pull/143
- Initial backend source: `662a71724ec9d5927cf912a6c7e00b004fdaf803`.
- Private player analytics workflow run `48583412329`: successful disposable PostgreSQL 16 permissions/consent/replay/retention fixtures and Deno type/security checks.
- Local client tests cover six-digit and existing eight-digit codes, invalid-code lengths, resend cooldown, verified-email gating, continuation safety, session refresh, optional consent and foreground/idle timing. Final account-switch and admin-rendering regressions are still being completed at this checkpoint.

Billing, paid entitlements, support tips and the separately deferred real-money acceptance tests are unchanged.
