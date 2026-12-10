# Player email and usage rollout — 10 December 2026

## Scope and release status

Requested: align first-signup and returning-user email codes, issue six-digit codes, improve deliverability, require a verified email before normal gameplay, and provide private per-player usage and optional preference reporting.

The backend, frontend, both authentication email templates and six-digit OTP setting are live. PR 143 was merged and the production website was deployed from `e1adad28458adaabd795b7bb9fb77bcba8364f93`. Real six-digit sign-in, a complete free-game round and the private administrator dashboard were verified. Work started on 10 December; the final round and dashboard acceptance completed on 11 December 2026 (UTC+8).

First-time recipient inbox placement remains **unverified**. The designated test mailbox had previously marked ViralQuiz messages as not spam, so its successful receipt cannot establish how an untouched mailbox will classify the same sender. The user has no separate test mailbox available. There is no further email test pending from the user, and this record does not claim the spam issue has been eliminated.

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

Dashboard observation: custom SMTP is enabled, host `smtp.resend.com`, port `465`, sender name `ViralQuiz AI`; stored SMTP credentials were not read or changed. After the compatible client was published, OTP length was saved as **6**, with the user's explicit action-time confirmation. Existing OTP expiry remains **600 seconds**, and existing provider rate limits were preserved. A fresh six-digit message was received and its code successfully authenticated the designated existing account. The client also accepts an unexpired previous eight-digit code during transition; verification always remains server-side. No OTP or session credential is included in this record.

Known Resend sending DNS records and DKIM public key are present. Missing apex SPF was not a demonstrated spam cause. See `supabase/auth/README.md` for observed DNS and official documentation. Gmail connector access requires reconnection, so the current message authentication headers were not inspected. The user confirmed that the existing test mailbox had previously marked the sender as not spam. Simplifying the templates and verifying sender DNS do not guarantee inbox placement for new recipients.

## Validation evidence

- PR 143: https://github.com/guguqi520/viralquiz-ai/pull/143
- Initial backend source: `662a71724ec9d5927cf912a6c7e00b004fdaf803`.
- Private player analytics workflow run `48583412329`: successful disposable PostgreSQL 16 permissions/consent/replay/retention fixtures and Deno type/security checks.
- Final PR head: `3f4b56ac9983a690c88788e0310939f2f23f6397`; player analytics run `48585176496` and billing run `48585176232` succeeded.
- Merged-source workflows all succeeded: website deployment `48585588108`, player analytics `48585588054`, parallel release lanes `48585588163`, billing contracts `48585588020`, and mobile scaffold `48585587942`.
- Production `deployment.json` reported the merged source SHA and 91 public files. Independent SHA checks matched the expected published login, player client/clock, private dashboard shell and privacy assets.
- Fourteen focused client regression scripts passed. They cover six-digit and existing eight-digit codes, invalid-code lengths, resend cooldown, verified-email gating, continuation safety, session refresh, optional consent, foreground/idle timing and administrator rendering. Independent reviews identified and verified fixes for account-switch races in preference retries and queued round starts restored from the back/forward cache.
- Existing payment-return, membership and Premium regressions passed, including 28 offline webhook scenarios. No real payment was created for this acceptance run.

## Real browser acceptance

1. An unauthenticated visit to a five-question Logic round redirected to email verification while preserving the category and round size.
2. The designated existing administrator account received a newly issued six-digit code, signed in successfully, and returned to the requested game. Preferences loaded; optional marketing consent remained unchecked. Its existing Premium state remained unchanged.
3. A real five-question free Logic round was completed with a score of 5/5.
4. The private dashboard at https://playviralquiz.com/player-insights.html showed one active player in the new analytics cohort, one started and completed round, five answered questions, zero timeouts, approximately 59 active seconds, Logic as the played category, zero marketing opt-ins and no survey response.
5. These records are authorized QA activity from an existing test account, not evidence of new customer acquisition. Earlier browser-only play history was not recovered or invented.

The first-signup template was saved, previewed and read back in the provider dashboard. The received-email test used an already confirmed account; delivery of the first-signup template to a genuinely new mailbox was not tested. No separate untouched mailbox is available in this session.

Billing, paid entitlements, support tips and the separately deferred real-money acceptance tests are unchanged.
