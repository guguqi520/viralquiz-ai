# ViralQuiz Premium — manual private AI draft generation (TEST/staging only)

**Updated 2026-12-08.** This guide describes the *current* staging code, not the older course-question import flow. Premium courses remain locked. AI drafts do not become paid lessons or grant member access.

## Prerequisites (complete before a paid run)

1. In the Sydney Supabase project, verify `premium_private.release_control.enabled = false`, 12 modules, and 84 existing private course questions. Do not use an older project.
2. Review/install `supabase/migrations/20261207_private_ai_review_drafts.sql` using an authorized Sydney SQL Editor session. This creates a private review-only table. Committing the SQL file does **not** apply the migration.
3. If administrative reviews are needed, separately review/install `supabase/migrations/20261207_private_ai_admin_review_gate.sql`. The review gate can mark drafts approved or rejected, but never publishes them.
4. Keep complete Sydney `SUPABASE_DB_URL` and `OPENAI_API_KEY` in **GitHub Actions repository secrets**, not in issues, the browser, logs or public files. Never copy credentials into chat.
5. Confirm the editor has checked clinical-source appropriateness and that an estimated API cost is acceptable. The script's USD 1.50 **estimated** run cap is not a provider-enforced spending limit.

## Run the preflight without using OpenAI

Go to **GitHub → Actions → Generate private premium OpenAI drafts → Run workflow**. Select `check` (the default), leave the confirmation blank and run.

This check opens the private database and confirms the locked release flag, exact 84-question inventory, existing-history similarity audit, and private staging-table state. It does **not** receive `OPENAI_API_KEY` in the workflow step and makes no OpenAI calls.

Expected states:
- **0 drafts:** preflight passes and generation can be considered.
- **96 drafts:** already staged; no new generation or charges are needed.
- **Any other nonzero count:** stop; inspect privately rather than topping up or erasing drafts.

## Explicit paid generation, only after a successful preflight

If a new 96-draft batch is authorized, run the same workflow with `mode=generate` and the exact confirmation `GENERATE_96_PRIVATE`. This runs at most 12 chapter-level OpenAI requests, generates up to 96 bilingual draft questions (8 per chapter), and validates schema, sources and normalized similarity against the existing 84 private questions and the new batch. A failed batch can still incur API usage. No automatic retries are scheduled.

The code locks and rechecks the existing question inventory before one atomic draft insert. It writes **only to `premium_private.question_drafts`**, with `review_state='pending_review'`. The 84 existing rows in `premium_private.questions` remain unchanged. It does not create 180 published/teachable questions.

Run the private read-only dashboard SQL in `supabase/tests/20261207_private_ai_draft_admin_preview.sql` to inspect counts and a limited preview. If the separate admin review gate was installed, authorized administrators can record individual `approved`/`rejected` decisions after source, translation, clinical and duplicate review. Neither preview nor approval copies content into the course or opens it to members.

## Never treat staging as a launch

- Do not switch on premium course release, live Stripe Checkout or browser-visible answers as part of generation.
- `premium_private.release_control.enabled` must remain false.
- Stripe TEST billing reconciliation is not an authenticated paid entitlement.
- Live paid access requires independently verified entitlements and revocation, refund/dispute handling, age assurance, editorial/source review, payment-provider acceptance and a security review.
- The paid draft workflow is deliberately **manual only**; the separate free daily public question workflow is unchanged.

Related documents: `supabase/PREMIUM_FAST_TRACK.md`, `supabase/PREMIUM_PAYMENT_LAUNCH.md`.
