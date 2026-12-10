# ViralQuiz AI

ViralQuiz provides general-audience brain challenges, quizzes, logic puzzles, visual games, and daily questions.

## Current site

- The public site serves general-audience puzzle games and a free question library.
- The daily publication files (`daily-status.json` and `daily-questions.json`) use the version 2, general-only format. The paired publication identifier and five verified questions must match.
- `build_site.py` validates the public assets and rejects unsupported daily publication formats. `general_daily_publication.py` validates the five ordinary questions.
- Social challenge links serve only approved, general-audience game types.

## Premium development

Normal Premium is built on the Supabase `general_content` and `general_billing` schemas. Membership plans and their Stripe Live prices are configured but are not open for purchase. Never enable Stripe Live collection or member publication based on a mock transaction.

The independent editor review and question signoff workflow is kept separate from the payment fulfillment workflow. Actual payment, refund, entitlement, and client integration tests must pass before controlled production release.

## Automated publishing

The legacy combined daily generation configuration is disabled. Any new scheduled workflow must use general-audience content exclusively, with independent editorial checks, deduplication, spending controls, and deployment verification.

## Security

Do not place Stripe secrets, Supabase service credentials, or OpenAI API keys in browser assets or commits. Validate customer identity and payment records server-side. Preserve the existing closed release gates until authorization and end-to-end production readiness testing are complete.
