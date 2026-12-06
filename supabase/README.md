# ViralQuiz AI — Supabase member status setup

Project: `viralquiz-premium-au` (Sydney).

## Apply the database migration

1. Open Supabase Dashboard → SQL Editor → New query.
2. Copy all of `supabase/migrations/20261206_member_access_status.sql`.
3. Run it as the project administrator in the **Sydney** project.
4. Confirm result: `Member access status RPC ready`.

## Test the website

1. Visit https://playviralquiz.com/member-login.html.
2. Sign in using your email OTP.
3. Under **My access status**, press **Refresh status**.
4. Expected for ordinary test accounts: Membership **Inactive**, Age verification **Not verified**, Premium access **Locked**.
5. Sign out. Anonymous visitors should not be able to call this RPC successfully (401/403).

## Trust boundaries

- Only the database function owner reads `premium_private` tables. No user id parameter is accepted.
- The RPC returns only the caller's status; it returns no premium questions or answers.
- Existing public adult quiz files remain publicly accessible and are **not** protected by this migration.
- Nobody should receive premium content based on the frontend label, email, browser flag, or successful checkout redirect.
- Future server-only question endpoints must recheck authentication, independent age eligibility and current paid entitlement on **every** request.
- No Stripe webhooks, age verification provider, or paid content delivery is enabled by this migration.
- Do not grant direct access to `premium_private`, publish privileged keys, or store age documents in public storage.

## GitHub Pages deployment troubleshooting

If a deployment fails after the build passes, inspect the 'Deploy to GitHub Pages' error. GitHub Actions rerunning the same run can produce duplicate artifacts named `github-pages`. In that situation, trigger a **new** workflow run (a new commit or workflow dispatch) rather than rerunning the old run.
