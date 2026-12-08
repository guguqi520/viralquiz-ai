# ViralQuiz AI — Web-first product, payment and app architecture
Decision date: 2026-12-08. Planning only; no payments or content releases authorized.

## Binding project priorities
1. Finish and verify the public **general-audience website** before starting App Store or Google Play distribution.
2. Ship ordinary Free and paid Premium independently of any 18+ business.
3. Preserve the ability to permanently disable the adult product without changing ordinary users, payments, content, mobile apps or analytics.
4. Prepare web components, design, auth and API contracts for later iOS and Android apps.

## Product and billing boundaries
- Main site: https://playviralquiz.com/ — general-audience gameplay and legitimate paid brain-training features only.
- Candidate tiers for testing: free, 3-day one-time pass, monthly general Premium, possibly annual general Premium. Final AUD prices are NOT approved/created by this document.
- Do not add adult access to any general Premium subscription or Stripe Price/Product.
- Existing Stripe TEST configuration is unchanged. No live payment activation, billing entitlement grant or subscription changes without separate approval.
- Server must derive entitlements from verified provider events and product-scoped permissions; browser return URLs and checkout success are not entitlements.
- A cancellation, expiry, payment failure, refund or dispute must lead to appropriate entitlement state changes before launch.
- For future iOS/Android distribution, account for platform-specific digital-goods billing requirements and permitted external purchase links by storefront.

## 18+ isolation
- Target architecture is a distinct adult-education product, separate domain, private backend/database/storage, publication pipeline, analytics, feature flags, payments and access policies.
- Existing unpublished adult/private material may currently reside in the same Supabase project as regular Premium. This document does NOT claim isolation is already complete.
- Before a future launch, plan a secured migration/export and audit, followed by removal of adult dependencies from the main product; preserve source material until explicit authorization to relocate/delete.
- No shared 'premium_plus_unlocks_adult' entitlement. No adult prompts, draft answers, assets, recommendations or email marketing in the ordinary website or mobile apps.
- Seek written payment-provider determination for actual content category and fulfil local age-assurance and privacy requirements; do not assume that 'educational' branding is automatic approval.
- Keep adult product disabled until all reviews and authorizations are independently completed.
- Separate brands/accounts are not a way to conceal common ownership or prohibited business activity.

## Website-first delivery order
1. Stable gameplay, bilingual responsive UI, challenge/replay/share, accessible mobile layout and error states.
2. General-audience catalog: editorial review, nonduplicate original questions, reliable safe publication and clear category structure.
3. Server-side entitlement system for ordinary Premium, test-mode payment lifecycle matrix and immutable audit.
4. Only after independent approval: activate ordinary web paid plans and test with real customers.
5. PWA readiness: manifest, icons, install guidance, offline-safe public assets, performance, keyboard/touch accessibility, auth security, deep links and notifications with user consent.
6. When the website is stable: build a distinct iOS/Android shell or native UI, preferably reusing tested web gameplay/API components. Evaluate Capacitor at implementation time.
7. Implement StoreKit/Apple IAP and Google Play Billing or authorized regional alternatives for in-app digital purchases. Verify purchases server-side and map them to the SAME general entitlement policy as web purchases. Do not embed unrestricted Stripe Checkout for in-app purchases.
8. Test and submit normal-audience apps with store-compliant account management, privacy, subscriptions, accessibility and genuinely app-like functionality.

## Architecture contracts to implement before app development
- Stable content API; never ship private answer keys with question fetches.
- Separate identity, product plans, purchase-provider receipts and entitlement records.
- Plan keys e.g. general_pass_3d, general_premium_monthly, general_premium_annual; never infer adult grants from a general plan.
- Entitlement expiry/renewal and provider webhook reconciliation are server enforced.
- Shared design tokens, responsive components, accessibility and platform-neutral gameplay logic.
- Account deletion/data export policies and consent-based privacy-conscious analytics.

## Release invariants
- No 18+ content in the main app, general catalog, general Stripe products or general marketing.
- No test payment or redirect can unlock courses.
- No auto-publication of unreviewed AI drafts.
- Premium release remains off until full verified entitlements and compliance approval.
- Website completion and validation precede mobile store submission.

Policy links checked 2026-12-08:
- https://stripe.com/au/legal/restricted-businesses
- https://developer.apple.com/app-store/review/guidelines/
- https://support.google.com/googleplay/android-developer/answer/9858738?hl=en
- https://support.google.com/googleplay/android-developer/answer/9878810?hl=en
- https://capacitorjs.com/docs
