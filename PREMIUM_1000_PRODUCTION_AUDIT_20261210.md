# ViralQuiz Premium 1000 — production readiness and editorial integrity (10 December 2026)

> Independently rechecked against the connected Sydney Supabase project and Stripe Live account on 10 December 2026. Aggregate operational evidence only: no private question text, answers, user records, merchant street address, or credentials. This document is **not** authorization to charge, publish, or grant memberships.

## Current database state — supersedes the earlier 69-signoff snapshot

- Project: `viralquiz-premium-au`, Sydney (`trfnodkchvztuomvvtkm`).
- `general_content.questions`: **1,066** private questions; **1,054** `editorial_status=approved`; **12** `pending_review`; **0** `is_published=true`.
- `general_content.editorial_signoffs`: **1,054** authenticated-editor records. All five check columns are `PASS`; reviewer IDs are present, review notes are at least 20 characters, and none of the five fields failed.
- `general_content.premium_release_staging_v1`: **1,054** rows, each matching an existing signed editorial snapshot. Production `public.vq_premium_release_preflight_v1` independently reports `private_staging_integrity_ok=true` and `private_staged_signed_verified=1054`.
- Independent machine check table contains 1,068 verified-answer rows, but its old `human_approved=false` and `publication_authorized=false` markers are separate from authenticated-editor signoffs; do not use them to erase or re-request the 1,054 real editorial approvals.
- Neither content release nor billing release is enabled, and the live-membership period, live-webhook receipt and live checkout reservation tables each contain **0** rows. No Premium release took place.

### Current preflight blockers: 7

The independently executed read-only production preflight reports:
1. Content release control disabled (intentional safety hold).
2. Live billing entitlements disabled (intentional safety hold).
3. No verified real Live paid event.
4. Live price/webhook delivery acceptance incomplete (price metadata has been read and verified; webhook still disabled).
5. Real refund/expiry revocation end-to-end not verified.
6. Separate production launch authorization not recorded.
7. Paid user end-to-end private content read not verified.

These are **launch gates**, not unfinished editorial signatures. Do not set release flags or invent real payment evidence to make the count smaller.

## Originality and play-value audit

- English question stems with missing English explanation or correct answer: **0** (read-only aggregate).
- Exact duplicate English question stems: **0** (read-only aggregate).
- Among 1,054 approved questions, a simple normalization that replaces numeric literals in English stems yields **413 distinct normalized templates**.
- **561 / 1,054** approved questions fall in just **9 templates** repeated at least 10 times; the largest template occurs **108** times.
- Numeric normalization is a coarse proxy, not a definitive originality or correctness judgment. Nonetheless the concentration is material: editorial approval of individual items does **not** prove a diverse, compelling 1,000-question experience.
- Next content work should emphasize genuinely distinct reasoning mechanics, balanced categories, adaptive difficulty, and independent spot-checks of repeated templates. Do **not** revoke authentic signed approvals merely because this diversity audit flags a risk. The remaining 12 pending questions may be repaired later without holding up the already signed 1,054.

## Stripe Live and tax state (read-only)

- Planned final AUD amounts: **A$2.99 / 3-day pass**, **A$9.99 / month**, **A$79.99 / year**.
- The three intended Live Prices have `tax_behavior=inclusive` and remain `active=false`. `inclusive` is a fixed-consumer-price setting, **not** a claim that GST has been collected.
- Operator confirmed the selling entity is currently **not registered for Australian GST**. Stripe Tax settings are `active` with the operator-provided business address saved; Stripe Tax Registrations count is **0**. No GST registration or automatic GST collection was enabled.
- Intended ordinary Premium Live Webhook remains `disabled`. Supabase release controls are `false`.
- A **separate historical A$5 support/donation product and active Payment Link exist** in the same Stripe account. They are unrelated to the three new Premium plans and must never grant Premium access. Do not claim that every Live payment route in this account is disabled; separately evaluate that support link if an absolute no-live-payments policy is required.
- No real Live paid membership or Premium entitlement delivery has been evidenced.

## Verified CI and deployment evidence

- Main-branch billing contract and parallel release-lane read-only checks passed on **10 December 2026**, Actions runs `48531909251` and `48531909257`.
- Latest observed successful public Pages deploy run is `48512770516`; this does not demonstrate real customer purchase, refund or native store approval.
- The production editor gateway and preflight RPCs have `EXECUTE` privileges for `service_role` but not public `anon` or `authenticated` callers; trusted edge authorization remains part of the overall security boundary.

## Verified delivery in this continuation — 10 December 2026

- [PR #105](https://github.com/guguqi520/viralquiz-ai/pull/105) merged after successful isolated PostgreSQL and billing-contract CI. The category-diverse, signed-only `vq_general_premium_question_index_v1` was installed in Sydney Supabase; no questions were published. Verified production rejection with closed content gate, role privileges service-only, and intact editor digest checking. Offline fixture demonstrated five distinct categories when available and fallback when signed candidates are insufficient.
- [PR #106](https://github.com/guguqi520/viralquiz-ai/pull/106) merged after successful billing CI. The bounded streamed Premium game request parser was deployed as `general-premium-game` Edge Function **v3**, with its import and 800-byte body guard independently re-read from Supabase.
- Immediately after those changes, the two ordinary publication/billing release controls remained **false** and published Premium questions remained **0**. Production read-only preflight still reported **7 genuine release blockers**; this work did not claim real-money acceptance.
- Independently re-read Stripe Live: all three intended prices remained **inactive** and `inclusive`, its planned Premium Webhook remained **disabled**, the Stripe Tax account status was **active** with **0** tax registrations. The separate historical A$5 support link is not part of the planned Premium entitlements.

## Cross-system tests and production hardening — latest verified continuation

**Independent Stripe TEST/Supabase reconciliation (no new payments):**
- Four of four recorded TEST Checkout reservations matched provider-created, paid and completed Sessions for the exact 3-day, monthly and annual amounts; the server-owned user binding matched `client_reference_id` in every observed case.
- Two of two recorded TEST subscription invoice receipts matched the independent Stripe paid invoices, currency, amount and customer reference.
- One provider-successful A$2.99 TEST refund matched the exact Supabase pass suppression; the refunded buyer's independent TEST eligibility was false.
- One TEST monthly cancellation matched Stripe's actual cancelled Subscription and its Supabase suppression; the independently calculated TEST eligibility was false. The TEST annual subscription remains active. These do not constitute a live billing or membership acceptance.
- The TEST signed-webhook transport evidence table contains one `product.updated` probe, **not** a complete signed payment delivery history; do not misrepresent this as end-to-end paid webhook proof.

**Verified changes made without switching on Live:**
- [PR #107](https://github.com/guguqi520/viralquiz-ai/pull/107): bounded HTTP body parser and offline tests for ordinary Live Checkout; billing contract CI successful. Supabase `general-live-checkout` Edge deployed as **version 9**, confirmed ACTIVE and import/size guard re-read, with release cutover still gated OFF.
- [PR #108](https://github.com/guguqi520/viralquiz-ai/pull/108): correct outdated privacy copy so it no longer advertises an on-site A$5 supporter checkout while `monetization-config.json` has it paused. Regression added; GitHub Pages build and deployment run `48536308811` completed successfully. Historical payment link may still remain usable externally; it does not grant Premium.
- [PR #109](https://github.com/guguqi520/viralquiz-ai/pull/109): checked the **offline** `live_separate_prices_configured` item only after independently observing all three exact Live Prices from Stripe in AUD, tax_behavior inclusive and active=false; billing CI passed. All other checklist requirements and genuine production preflight blockers remain independent and unchanged.
- [PR #110](https://github.com/guguqi520/viralquiz-ai/pull/110): both server-only Premium question read and answer validation now require the current question SHA-256 to equal its actual authenticated-editor signoff plus all five PASS fields. Disposable PostgreSQL tamper/denial tests and billing CI passed. Installed the reviewed version in Sydney Supabase; verified service-role-only execution and closed-gate denial. **1,054** signed snapshots remain intact and **0** Premium questions are published.

**Production go-live remains BLOCKED.** Do not mix TEST proof with LIVE events: `general_content.release_control` and `general_billing.release_control` remain false; planned three LIVE Prices inactive, planned LIVE webhook disabled, no LIVE paid customer membership acceptance, no explicit final launch signoff. Production preflight still reports **7** real launch gates, which deliberately cannot be cleared merely by changing source-file checkboxes.

**Read-only production preflight corrected (PR #111, 10 December 2026):** An introspection check incorrectly looked for a lower-case unqualified `is_published is true` string in the newly hardened reader. The actual function uses `q.is_published IS TRUE`. [PR #111](https://github.com/guguqi520/viralquiz-ai/pull/111) merged after billing CI success, and the verified read-only casefold preflight was installed to Sydney Supabase. Independent production SQL now reports `member_reader_rpc_wired=true`, but correctly retains `member_reader_verified=false` and `paid_member_content_reader_e2e_not_verified` until a real paid-user Live read is witnessed. Exactly **7 true production launch gates** remain; both release controls are `false`, signed questions **1,054**, and published questions **0**. Verified preflight RPC `EXECUTE` privileges service-role only, with neither `anon` nor `authenticated` direct access.

## Merchant and TEST self-service implementation — 10 December 2026

- [PR #112](https://github.com/guguqi520/viralquiz-ai/pull/112): Stripe Live account independently confirms charges_enabled, payouts_enabled, card payments active, transfers active, details submitted and no outstanding account requirements. Added sanitized provider-capability snapshot and fail-closed read-only CI. **The account capability observation is not proof of a completed real Premium charge, actual payout, successful Live Webhook delivery, membership access, refund or approved launch.**
- A separate **Stripe TEST** Billing Customer Portal configuration was created and independently retrieved (test mode only). It supports viewing TEST invoices, updating TEST payment methods and canceling a TEST subscription at the period end; immediate cancellation and arbitrary subscription-price changes remain disabled. No Live portal configuration was created.
- [PR #113](https://github.com/guguqi520/viralquiz-ai/pull/113): deployed restricted `general-test-customer-portal` Supabase Edge v1; test-only account secret, verified Supabase JWT, explicit testing user allowlist, existing private customer binding and exact TEST subscription metadata and catalog required. It may create a **TEST-only** portal session for its verified owner, never a Live Checkout or entitlement.
- [PR #114](https://github.com/guguqi520/viralquiz-ai/pull/114): added a strictly test-only portal opening control in the existing noindex developer Sandbox console. A human tester must sign in with their actual test-subscription account and click to open the validated Stripe TEST portal session; no automatic retry. The server endpoint and JS isolation tests pass. Public Premium purchasing remains disabled.
- Read-only Stripe TEST/customer-binding comparison found **2 of 4 verified TEST customers** have corresponding owned TEST monthly/annual subscriptions. This is not a witnessed portal session, actual cancellation from the new portal, or real-money E2E.
- Newly installed TEST portal does **not** alter the production launch's **7 outstanding blockers**. Premium Live prices and Webhook remain disabled; content/billing release false; no published Premium questions. Every live-money or public entitlement change still requires separate approval and actual evidence.

## Consumer disclosures and explicit consent safeguards — 10 December 2026

- [PR #116](https://github.com/guguqi520/viralquiz-ai/pull/116): Added and deployed the noindex `premium-billing-terms.html` PRELAUNCH overview and pricing/privacy links. It describes A$2.99 one-time 72-hour pass, A$9.99/month and A$79.99/year subscriptions, auto-renewal, intended cancellation at the end of a paid period, Australian Consumer Law refunds, and the non-availability of paid subscriptions today. The Pages build `48541167785` succeeded. **This is draft consumer disclosure, not approved binding terms.**
- Read-only merchant check: the current connected Live Account has charges/payouts enabled but no populated business-profile support email. Stripe API account typing does not expose public legal policy URLs, so the exact Dashboard policy links still require a human check. The seller's public legal identity, confidential billing contact, final refund handling and final terms acceptance remain unapproved.
- [PR #117](https://github.com/guguqi520/viralquiz-ai/pull/117): Hardened source of inactive Live Checkout to require its own explicit `GENERAL_LIVE_CONSUMER_TERMS_APPROVED` server-side approval, configured canonical terms/privacy URLs, verified merchant support email and an explicit Stripe Checkout terms checkbox (`consent_collection.terms_of_service='required'`). Signed Live Webhook now independently checks completed Checkout `consent.terms_of_service='accepted'` before one-time, first subscription, or subscription invoice fulfillment. Negative refund/cancellation reconciliation is unchanged and can still remove access. Corrected source checks to use server-only URL attestations because Stripe's v22 Account API type doesn't expose those legal URLs.
- After successful Deno/Python CI, deployed `general-live-checkout` Edge **v10** and `general-live-webhook` Edge **v29**. Both ACTIVE with the new consent guards. The production preflight still reports exactly **7** real blockers, **1,054** editor signatures, **0** published Premium questions, **0** verified Live paid events, content and billing release **false**. Stripe Live plan prices remain inactive and Live Webhook disabled.
- No live charge, user purchase, refund, price activation, webhook activation, member grant, schedule restart or new automatic task was performed.

## Existing-subscriber self-service backend — 10 December 2026

- [PR #118](https://github.com/guguqi520/viralquiz-ai/pull/118) merged. Both **disposable PostgreSQL ownership fixtures** and **offline Deno/billing CI** passed; main-branch PostgreSQL, release-lane QA and billing CI subsequently passed.
- Installed a restricted `public.vq_general_live_portal_customer_lookup_v1(uuid)` in the Sydney production DB. It only returns an existing Stripe Customer binding for the exact owner if a monthly/annual Live Checkout, recorded subscription and verified paid period match the one merchant account. Anonymous and normal authenticated database roles cannot execute the RPC; only service_role can. A fake/unbound user was independently denied.
- Deployed `general-live-customer-portal` Supabase Edge **v1**, verified ACTIVE and **default OFF** through `GENERAL_LIVE_CUSTOMER_PORTAL_ENABLED`. Its separate account/customer/subscription/provider checks and URL filter ensure no browser-supplied Stripe customer identifier, no payment/Checkout creation, no subscription price switching and no member grant. When later enabled by explicit operator approval it will permit existing paid subscribers to cancel at the period end even if **new Checkout sales have been paused**.
- Stripe Live still has **0 Billing Portal configurations**, hence the new endpoint is not launch-ready; no Stripe Live portal session was created. A restricted Live portal configuration and operator-controlled Edge secret must be set and verified separately before customer use.
- Connected Stripe Account still has no verified private **support email** for billing (a previous mailbox used for authentication or TEST purchases is not automatically approved as a public customer-service contact). Final legal selling identity and terms signoff remain outstanding.
- Production preflight still reports **7** launch blockers, 1,054 signed/staged and 0 published Premium puzzles, 0 verified Live paid events, both release controls false. No Live prices, Webhook, new sales or memberships were opened.

## Stripe Live subscriber management configuration completed — 10 December 2026

- The connected Stripe Live account now has a verified **active Billing Customer Portal configuration**, `bpc_1Ul6FD6Y3OnFo1tHbZFVvrke`, explicitly limited to invoice history, payment method updates and **cancel at the end of the billing period**. Instant plan price switching and customer profile editing are disabled. Public privacy and return URLs point to the current ViralQuiz site. The business's final legal terms and confidential customer-support email still need confirmation.
- [PR #119](https://github.com/guguqi520/viralquiz-ai/pull/119) was merged after successful billing CI. The matching provider observation was recorded, the exact non-secret Live portal configuration ID was pinned in the protected subscriber gateway, and the server validates both the Stripe privacy and return URLs before returning any customer portal session. Additional CI negative cases reject substituted URLs and unsafe portal features.
- Deployed `general-live-customer-portal` Edge **v2** and re-read it as ACTIVE; it still denies by default unless the separately controlled `GENERAL_LIVE_CUSTOMER_PORTAL_ENABLED=true` is intentionally configured later. No Live portal session, actual subscription, Stripe charge, invoice, refund, member entitlement or new public purchase button was created during this work.
- Rechecked Stripe: the **three** Premium Live Prices remain inactive and the planned Live Webhook remains disabled. Supabase content and billing controls remain false; 1,054 editor signoffs and 0 public Premium questions; Live paid event/member counts remain 0. The production preflight still has **7** launch blockers (real paid E2E and final operator approval not yet available).
- **Practical acceptance note:** Live portal configuration is ready but does not prove a real subscriber's authenticated cancellation. When real subscriptions are separately authorized and exist, test the same-owner portal flow and signed cancellation; do not use test-mode purchases to satisfy Live acceptance.

## Multi-lane follow-up: TEST portal session, adaptive Premium clock and streamed Webhook — 10 December 2026

- **Service email check:** Connected Gmail `list_sending_addresses` returned only the existing personal Gmail identity; there was no independently verified brand-domain support alias. Merchant Stripe Live `business_profile.support_email` remains absent. Do not publish someone's personal inbox as a customer-service contact or mark the merchant-contact prerequisite complete without explicit confirmation and verification.
- **TEST customer portal proof:** Independently correlated existing TEST Supabase customer-binding rows with Stripe TEST active subscriptions. One unambiguous active annual subscription was selected by validated customer ownership, price and merchant mode, then a Stripe **TEST-only Billing Portal Session** was successfully created against the exact registered TEST portal configuration. Stripe response confirmed mode=false, matching configuration/customer, no new subscription or charge. The sensitive ephemeral session URL was never logged/shared. This does NOT prove browser cancellation or Live paid membership access.
- **Signed-bank quality baseline:** 1,054 Premium editor-approved signatures remain in private staging. Question source metadata shows 1,040 hard and 28 medium editorial candidates, with only 27 signed medium questions and zero easy candidates; 413 normalized English question templates exist. These editorial labels are not independently measured player psychometrics. Actual adaptive *content hardness* is a future data/content improvement, and cannot be claimed based on timing changes alone.
- [PR #120](https://github.com/guguqi520/viralquiz-ai/pull/120): Added a pure standalone Premium five-question **adaptive timer** (45s opener, shorter next deadline after server-verified correct responses, longer next deadline after misses/timeouts), preserving category-diverse server question selection, server-side grading and language switch timer invariance. Offline CI passed after two fixed test/build regressions. Main-branch Pages run `48545509779` **SUCCESS** and separate mobile/Premium CI **SUCCESS**. No hidden question/answer data, payment, entitlement or publication change.
- [PR #121](https://github.com/guguqi520/viralquiz-ai/pull/121): Fixed the TEST Stripe signed webhook's previous unbounded `req.text()` buffering with a 256 KiB streamed byte cap, exact declared-length check, strict non-normalizing UTF-8 decoding, HMAC over unchanged source body, and negative offline Deno fixtures. Billing CI **SUCCESS**, PR merged. Supabase `general-billing-test-webhook` Edge deployed as **v31** (ACTIVE, 22 files) from reviewed main with streamed helper present and signed verification still installed. This only hardens TEST transport; it is not an independent signed delivery receipt or real-money authorization.
- **Final independent state after deployment:** main-branch release lane, billing CI and TEST Edge smoke are green. Sydney production has **1,054** signed and **0** publicly published Premium questions; content and billing controls false; 0 Live membership periods and 0 verified Live paid events; real production preflight still correctly reports **7** blockers. Do not activate Live products/Webhook, publish content or submit an incomplete app from these prelaunch checks.

## Explicitly authorized Stripe Live pilot rollout — 10 December 2026

**Operator consent:** The owner explicitly asked to begin formal charging and deployment in the current ChatGPT conversation. This authorizes preparing a controlled Live canary, but cannot stand in for a customer's own card/Checkout consent, Stripe legal public-contact configuration, payment webhook fulfillment or a real paid-user acceptance test.

### Connected provider writes completed

- All **three** dedicated ordinary Premium Stripe Live Products and their exact Live Prices have been independently verified and activated in account `acct_1Ujciy6Y3OnFo1tH`: **A$2.99**, **A$9.99 per month**, **A$79.99 per year**; currency AUD, `tax_behavior=inclusive`. The owner explicitly confirmed the selling business is **not GST-registered**. Do **not** claim GST collection; Stripe Tax registration count remains zero.
- The previously disabled dedicated `general-live-webhook` Stripe destination is now **enabled for `customer.created` ONLY** as a **nonbilling** transport canary. Created a no-email, no-card, no-subscription Live Stripe diagnostic Customer `cus_VmftyEHYm5jVcb` with explicit `signed_live_only` metadata. Stripe reported real event `evt_1Ul6YB6Y3OnFo1tH4vLNRwua`, zero pending webhooks and Supabase Live Edge HTTP **200** at `2026-12-10T12:34:21.589Z`. This verifies *signed transport only*, not paid Checkout/renewal/refund/entitlements. The legacy unrelated historical A$5 support link was not modified.
- [PR #122](https://github.com/guguqi520/viralquiz-ai/pull/122): merged updated independently observed active Stripe catalog and nonbilling probe evidence and aligned fail-closed CI. Public checkout remains closed.
- [PR #123](https://github.com/guguqi520/viralquiz-ai/pull/123): merged and **deployed GitHub Pages** member account button to open an owner-only, HTTPS-validated Stripe Live billing management link after server verification. Pages workflow `48548234205` successful. The server-side portal remains default OFF and there are no Live paying members yet.
- [PR #124](https://github.com/guguqi520/viralquiz-ai/pull/124): after green billing CI, deployed Supabase `general-live-checkout` Edge **v11**, limiting FIRST live-money Checkout to a GoTrue authenticated `app_metadata.premium_editor=true` user and ONLY the one-time A$2.99 pass. The monthly and annual plan options are deliberately denied at the pilot stage. Existing merchant terms/support, full webhook delivery coverage, release and fulfillment flags still block checkout. No real payment has been created.

### Privately prepared signed content

- [PR #125](https://github.com/guguqi520/viralquiz-ai/pull/125): disposable PostgreSQL and billing CI successful. Applied two reviewed SQL migrations to the **real Sydney Supabase production database**, in safe order: read-only prepared-batch preflight v4 followed by atomic exactly-signed private content preparation v1.
- Independently re-queried the production database: **1,054** signed questions now have internal `is_published=true` and a publication timestamp, with **1,054** current cryptographic signoff matches, **12** unsigned/pending questions still excluded, and the same single private staging batch. **Both** independent content and billing release controls are **false**, zero Live member periods, and an authenticated editor's Premium question-index RPC still returns `content_not_available`. This is an internal *publication preparation*, not public member access.
- Reviewed fail-closed rollback at `supabase/design/general-live-private-signed-content-rollback.sql`, not executed. The updated preflight still correctly reports **seven** independent actual launch blockers, with private staging integrity true and `can_publish=false`. No public payment session or hidden customer charge was created by these SQL migrations.

### Mandatory next acceptance boundary

1. **Merchant contact and final legal terms:** Connected Stripe Live merchant `business_profile.support_email` and `support_url` are currently empty. The publicly linked `premium-billing-terms.html` explicitly says PRELAUNCH and requires the selling business identity, private customer service and final operator/legal review. The connected Stripe tools cannot update the AU standard merchant's public business profile. Confirm an actually monitored and approved **public business support** address and configure it via Stripe public details. Do not assume a recovery Gmail address or personal mailbox is a support contact.
2. **First charge:** The dedicated webhook must prove correct, signed, full payment/refund events end-to-end, and the production entitlement/readback + rollback must be verified. A **human** must choose to pay the operator's one-time A$2.99 canary after approved terms are displayed; the model cannot supply card consent or invent real paid evidence.
3. **Public cutover:** Only after canary paid→authenticated read→refund/expiration revoke, explicitly remove editor-only restriction, activate exact ordinary subscription checkout with cancellation availability, final legal terms and robust monitoring. Avoid an early public payment URL that would bypass the private membership writer.

**Current fact:** Live Stripe *catalog* active, nonbilling signed transport proven, member account page deployed, signed content privately prepared, **no Premium Live payments or customer entitlements**, and PUBLIC PAID CHECKOUT NOT YET OPEN.

## Next work — preserve the three parallel lanes

1. **Content and game quality:** improve reasoning diversity and adaptive play using the already signed bank, assess the concentrated numerical templates; keep all publication flags OFF.
2. **Billing/tax and membership:** continue non-charging tests of customer ownership, paid invoice proof, renewal, cancellation and refusal paths; preserve fixed final prices, zero Stripe Tax Registrations and disabled Live Webhook.
3. **Production acceptance:** continue read-only web/Edge checks and native-device acceptance preparation; real payment, E2E paid-member read, refund/expiry revocation and final release signoff remain future, separately authorized milestones.

**Operating constraints:** Do not enable paid Live checkout, planned prices, Webhook, billing entitlements or content publication; do not create live charges or fake receipts. Do not restart any previously stopped scheduled automations. Do not distribute private question content in public repository files. 
