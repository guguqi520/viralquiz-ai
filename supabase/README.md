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

## Private question-serving gate (stage 3)

1. Run `supabase/migrations/20261206_private_course_gateway.sql` in the same Sydney Supabase SQL Editor.
2. Confirm: `Private course gateway installed; release disabled`.
3. Test `https://playviralquiz.com/premium-library.html` in the current signed-in browser tab: content stays locked.
4. Even authenticated users cannot get premium questions until the independently controlled release flag, valid membership, and valid independently verified age credentials all pass on the server.
5. Premium lesson data and correct answers must NEVER be placed in public GitHub files, commits, GitHub Actions artifacts, or `adult-questions.json`. Populate private tables only via a confidential, authorised administrator channel.
6. The private question-ID index is now implemented in stage 4, and the UI can call question/grade endpoints if all access checks pass. Per-user progress and anti-abuse controls are still needed before enabling release. No purchase buttons exist.
7. Keep `premium_private.release_control.enabled=false` until provider approval and legal/age assurance review.
8. Test as anonymous / ordinary user, expired member, age-unverified member, and both-eligible member using backend test harness before opening sales.

## Stage 4 — Private question index and quiz flow

1. Open **Supabase → viralquiz-premium-au (Sydney) → SQL Editor → New query**.
2. Run the full SQL in `supabase/migrations/20261206_private_question_index.sql`.
3. Expected result: `Private question index installed; release remains disabled`.
4. The site now supports **module → private question ID → question (without solution) → submitted answer → server-side grading and explanation**. The SQL function releases only question IDs after checking current user entitlements, including the separate release flag.
5. Keep `premium_private.release_control.enabled = false`. The database has **no production premium content** and nobody can access private questions. Do not fake age verification or membership just to test on the public site.
6. Before any paid launch: verify the payment provider permits the proposed material; implement real age assurance, correct webhook-based payment grants and revocation, per-user progress, answer-harvesting/rate limiting, database access tests and private administrator content ingestion.
7. Do **not** commit premium question text or answers to public GitHub. The new migration contains SQL functions only.

## Stage 5 — Private learning progress

1. In the Sydney Supabase SQL Editor, run `supabase/migrations/20261206_learning_progress.sql` in full.
2. Confirm result: `Learning progress functions installed; premium release remains disabled`.
3. Server grading now tracks per-user attempts, ever-correct / last-correct results and last-answer timestamps. The quiz library has progress and mistake-review UI.
4. Account page provides `Delete learning progress`. It deletes only the authenticated user's progress and should work even if the user's paid access has expired. It is NOT a request to delete their Supabase Auth account.
5. Keep `premium_private.release_control.enabled = false` until age assurance, approved payment provider, private content ingestion, and entitlement tests are complete. No paid content has been published or enabled.
6. Do not upload sensitive member-answer records or premium question content to public GitHub. Test the progress RPC for unauthorized users and expired members before launch.

## Stage 8 — draft content import and private audit

- The private Stage 8 SQL containing 24 additional draft cases is distributed directly to the site owner and MUST NOT be stored in public GitHub.
- After owner imports it into Sydney Supabase (and only after the existing 36 questions), expect **60 unpublished questions**, **12 unpublished modules**, and **release disabled**.
- Run `supabase/tests/20261206_stage8_content_quality_audit.sql` in the private SQL Editor for aggregate structural validation and per-module counts; this file reveals no answers.
- Clinical review, bilingual proofreading, source checks, anti-scraping controls, real age assurance, provider approval, and live anonymous/authenticated API testing are still required before any payment launch.

## Stage 9 — 24 private lesson drafts and denied-RPC test suite

- Confidential SQL file is delivered directly to the owner; it is **not checked into GitHub**.
- Before running, verify Sydney project and 60 unpublished existing questions. The import uses a transaction, a preflight check, stable question IDs, and a postflight check. After import, expect **12 modules / 84 unpublished questions / release false**.
- Run `supabase/tests/20261207_stage9_content_audit.sql` after the import to check counts, course balance, shapes and exact-normalised English duplicate stems. This audit does not reveal answers.
- Run `supabase/tests/20261207_stage9_denied_rpc_tests.sql` to simulate anonymous and unentitled JWT claims in a rollback-only transaction. The script fails loudly if any tested sensitive endpoint unexpectedly permits access. It does not manufacture paid access or age-verification records.
- **Keep the release flag OFF**. Clinical editing, content review, real end-to-end identity and payment tests, age assurance, signed Stripe webhooks, and anti-abuse controls remain prerequisites before launch.
- Do not use a privileged Supabase secret key in a public browser or export premium question data into public GitHub Actions logs.
