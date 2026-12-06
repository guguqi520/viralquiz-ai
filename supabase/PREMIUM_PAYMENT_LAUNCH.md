# ViralQuiz AI — premium payment launch gate (NOT LIVE)

State at 2026-12-07: 12 private modules, 84 unpublished questions confirmed
by GitHub preflight; premium_private.release_control.enabled=false. Existing
public Stripe A$5 support link is an OPTIONAL TIP ONLY, not a membership
payment. Never reuse it for course subscriptions.

## Current integration (safe staging)
- `supabase/functions/stripe-premium-webhook/index.ts` verifies Stripe's
  signature over the unmodified POST body. It deliberately responds 503 after
  successful signature verification; it does not store an event, grant a
  membership, create a Checkout Session or enable paid products.
- This is only a starting point for a verified staging implementation.
  Do NOT register this function as a live webhook endpoint, and do not publish
  any premium purchase links yet.
- `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` belong in Supabase Edge
  Function secrets (not in GitHub Pages, JavaScript, screenshots or issues).
  A signed external webhook must have platform JWT verification disabled,
  and MUST independently validate `Stripe-Signature`.
- `premium_private.release_control.enabled` MUST remain false.

## Release blockers (all mandatory)
1. Confirm **in writing** with the payment processor that the precise
   adult sexual-health EDUCATIONAL quiz/course content is acceptable.
   A separate A$5 tip payment link is not proof that paid courses are approved.
2. Choose price, currency, subscription period, cancellation/refund terms
   and applicable Australian consumer disclosures. Record approved Stripe
   Product and Price IDs server-side, not browser-submitted prices.
3. Deploy an authenticated, server-side Checkout Session creator that
   independently validates the Supabase user JWT and only accepts an
   allowlisted product/price. Bind the Stripe customer to the authenticated
   user via trusted server-side metadata / a database mapping.
4. Implement and test signed webhooks with event-ID deduplication,
   replay-safety, out-of-order handling, subscription lifecycle,
   payment failures, refunds/disputes, cancellation, and explicit revocation.
   Never unlock content based on a checkout success redirect or client claim.
5. Only trusted server-side code may modify
   `premium_private.memberships` using verified Stripe state.
6. Integrate a real independent age-assurance service appropriate for
   applicable jurisdictions. Do not treat an 18+ checkbox, DOB, email OTP or
   payment card as verification. Keep proof minimized and access restricted.
7. Clinically review all 84 private educational questions, verify sources,
   bilingual translations and required disclaimers. Publish selected modules
   and questions only after approval; do not expose answer keys publicly.
8. Test anonymous, ordinary signed-in, expired, canceled, refunded, unverified,
   both-eligible, repeated webhook and malicious request cases in staging.
   Exercise current-user access and grading, answer leakage and rate limiting.
9. Complete a fresh independent production security review before changing
   `release_control.enabled` and before enabling any paid Checkout.

## Existing and future AI question generation
- Existing free daily AI publishing uses `.github/workflows/daily-ai.yml`;
  keep that running under its existing cost guard.
- Private `.github/workflows/premium-generate.yml` is manual-only and
  presently generates a one-off batch of 96 if the private database contains
  exactly 7 questions per chapter. Its `check` mode performs no API calls.
- DO NOT run its `generate` mode before reconciling the remembered prior
  96 questions against confidential private backups/sources. The latest
  verified preflight showed only 84 *database* records; it cannot prove that
  drafts were not previously saved elsewhere.
- Future recurring premium generator needs append-only batch IDs,
  uniqueness checks against **all** existing private questions, separate
  private unpublished draft state, budget/call limits, provenance, editorial
  approval and an explicit scheduling switch. It should never auto-publish
  or modify billing membership, and should remain off until the payment
  launch prerequisites and editorial process are in place.

References:
- https://stripe.com/au/legal/restricted-businesses
- https://supabase.com/docs/guides/functions/examples/stripe-webhooks
- https://supabase.com/docs/guides/functions/auth
