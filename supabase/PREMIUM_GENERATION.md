# Private 96-question OpenAI generation — ViralQuiz AI

This workflow reuses the working GitHub Actions OPENAI_API_KEY already used for daily free questions. It is **manual-only** and separate from the daily workflow.

## Required one-time private database connection
Add a new GitHub Actions **repository secret** named SUPABASE_DB_URL. Obtain the complete **Sydney** project session pooler connection URI from Supabase -> viralquiz-premium-au -> Connect -> Session pooler. Include correct username/password and SSL; use the string only in GitHub Secrets. Never paste the URI in ChatGPT, issues or source files. Do not use the older Mumbai project.

## How to run
1. GitHub -> Actions -> **Generate private premium OpenAI drafts** -> Run workflow.
2. Choose **check** first. It only confirms private database connection, 12 chapters, 84 existing draft questions, and disabled release; **no paid API requests**.
3. After a successful check, run again choosing **generate** and enter the exact confirmation GENERATE_96_PRIVATE. This permits real API charges, using the existing key.
4. Generates 8 drafts per chapter (96) via gpt-5.4-mini-2026-03-17, validates English/Chinese structure, approved source URL and normalized similarity, then inserts all questions into Supabase private questions in one transaction with published=false.
5. If a batch fails, no questions are inserted; any API usage already incurred remains billable. No automatic retries.
6. Confirm via Supabase SQL Editor that private question count is 180 and release_control.enabled remains false. Do NOT enable the release or publish before clinical review, translation/source verification, actual age assurance, Stripe eligibility and endpoint authorization testing.

## Security
Generated content never goes to a GitHub commit, GitHub Pages, artifacts or GitHub logs. The runner processes private content in memory, writes directly to the Sydney private database, and then exits. OPENAI_API_KEY and SUPABASE_DB_URL are repository secrets not written to logs.

## Cost limitations
Manual paid trigger requires an exact confirmation. The internal conservative generation estimate is capped at USD 1.50 with at most 12 API calls and 5800 output tokens per chapter. This is not an account-level hard spend limit and API charges can differ; do not rely solely on the script as a billing limit. Model pricing checked as of December 2026: $0.75 per million input tokens and $4.50 per million output tokens. Keep the daily public AI spend guard unchanged.

## Editorial review
These 96 questions are **unpublished drafts**: AI output is not clinical verification. The workflow reuses existing curated case explanations and one source URL per chapter to constrain generation but cannot prove each new fact is supported. Have a suitably qualified reviewer verify clinical claims, citation links and translations. Human reviewers decide what to publish; no automatic release or sale.
