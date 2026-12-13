# Redeem-code entry and existing Stripe promotion codes

## Status and scope

This is a local implementation candidate. It does not create a promotion,
coupon, price, Checkout, membership or refund during development. It does not
deploy a function, apply a production migration, enable payment or change the
existing release controls. The new database promotion switch defaults to
`false`; `GENERAL_STRIPE_PROMOTION_CODES_READY` must also be explicitly `true`
before an eligible new promotion can be selected or a promoted Checkout created.

Real Stripe inclusive-tax discount objects have **not** been accepted in a
sandbox or production transaction. Passing the offline fixtures is not payment
acceptance and is not permission to enable either promotion switch. Keep both
switches closed until the provider acceptance described below is complete.

## What the customer sees

The seven-language plans disclosure uses the shared account link
`plans.html#redeem-code`. It is collapsed unless the user follows that link.
“Have a code?” opens an “Enter code” field. “Help & contact” links to the existing
contact page, with the normal page locale handling. Codes remain in memory on
that page and are cleared on navigation; no code is stored in browser storage,
included in a URL or treated as proof of purchase.

| Platform | Available action | Result |
| --- | --- | --- |
| Website | Enter a website promotion code, select a plan, accept the terms and continue to the existing Stripe Checkout action | The server checks an existing Stripe promotion code. Stripe performs final eligibility checks and shows the final price. No local “applied” or membership success message is shown. |
| Android | Copy the code; choose a plan through the existing Google Play purchase flow; use the payment method menu to redeem it | Google Play validates the code and terms in its payment screen. Existing account-bound receipt verification and restore determine access. |
| iOS preview | Read the current unsupported-state message and contact help | The current StoreKit preview cannot redeem a code or start an in-app purchase. The code input and copy action are hidden. |

The website rejects invalid input before a Checkout request. Unknown, expired,
ineligible, unavailable and already-pending states have distinct localized
messages. It never silently drops a rejected code or retries at full price.
The previous Checkout endpoint rejects the extra `promotion_code` field as
`invalid_plan`; the new client maps that response to “cannot be checked at the
moment” and does not create a fallback request. The UI is safe to stage before
the backend, but website redemption becomes available only after the complete
backend and acceptance rollout.

There is deliberately no Android external redemption URL action in this patch.
Although Google documents that mode for eligible one-time codes, a new purchase
made outside this app may lack the existing required obfuscated account binding.
The app does not grant membership from a clipboard action or an unbound token.
Custom subscription codes use the in-app Play payment screen. App Store codes
remain specific to App Store; adding an actual StoreKit redemption sheet requires
native capability and transaction handling absent from this preview.

## Website payment evidence

`general-live-checkout/promotion.ts` reads existing provider promotion/coupon
objects using the pinned Stripe SDK. The user supplies a code only, never a
coupon ID, promotion ID, discount amount or final price. The server requires a
unique active live promotion for the matching customer or the public customer
scope, the correct product and currency, remaining redemption capacity and
applicable expiry/minimum conditions. Stripe still performs the final atomic
first-purchase and redemption-limit checks when Checkout is created.

Only one fixed AUD or percentage discount on one existing catalog item is
supported. A supported selection leaves at least A$0.50 of captured payment
under either adjacent integer rounding outcome. Zero-payment, sub-minimum and
percentages that can round to no discount are rejected. This implementation does
not support credits, balances, stacked discounts, alternative currencies,
shipping or prorations. Catalog prices, recurrence and inclusive tax behavior
remain the existing values.

The private database row binds the attempt to either an explicit full-price
choice or a provider-derived snapshot containing promotion/coupon IDs, original
gross amount, discount terms and the SHA-256 fingerprint of the normalized code.
It does not store the raw code. The snapshot is immutable for that attempt.
Anonymous and authenticated clients cannot read or mutate it; the service role
can call the narrow RPCs but cannot update the promotion control table.

Checkout continues to use `allow_promotion_codes: false`; a server-validated
existing promotion is passed through Stripe's official
`discounts: [{promotion_code: ...}]` parameter. This prevents a different code
from replacing the privately bound choice in the hosted payment screen. The
unpaid URL is returned only after checking the provider object, original price,
promotion identity and net amount. The final price is displayed by Stripe.

The signed webhook re-reads provider data, looks up the private binding and
matches the exact promotion and discount to the original catalog gross amount.
It checks the resulting net amount against the invoice, payment record,
PaymentIntent and captured Charge. The existing account, receipt, period,
refund/dispute and final reread requirements remain in place. A three-day pass
still starts its complete 72-hour period at the verified paid event. A full-price
renewal after an offer ends still goes through the existing exact full-price
proof. A discounted renewal needs the original private selection and matching
provider discount evidence.

The actual HTTP webhook entrypoint contains the new discounted acceptance path.
Older isolated read-only `pass-evidence.ts` and `subscription-evidence.ts`
helpers continue to describe their full-price acceptance boundary. Their tests
must not be represented as proof that they support a discounted invoice.

## Retry, concurrency and pause behavior

All attempts, including full-price attempts, freeze their choice before
creation. Before a promoted Stripe create, the server obtains a single,
non-transferable creation token under the same database advisory lock and row
lock as the attempt. A concurrent request cannot obtain another token. There is
no timeout-based token transfer or replacement idempotency key. Promotion creates
explicitly use `maxNetworkRetries: 0` so the rejection recovery below does not
hide an earlier uncertain SDK retry.

Only the sole creator can close a rejected attempt, and only after an explicit
HTTP 400 `invalid_request_error` for the `discounts` parameter and a complete
provider history read that finds no Checkout for that attempt. The RPC requires
the same token and no saved Checkout. It retains the immutable audit row and
closes the rejected attempt, allowing a later explicit user request to choose a
different code or full price. It never automatically retries without a code.

A network timeout, 5xx, idempotency conflict, truncated history, saved session or
other ambiguous outcome retains the original attempt and token. Subsequent
requests recover a matching provider session if available. If no provider
session can be recovered, the buyer may need to wait for the original 23-hour
attempt expiry or contact support. This is an intentional recovery limitation:
the system does not open a second purchase based on an uncertain result.

An authenticated buyer can review an already-created Checkout without retyping
its code. Supplying a different code cannot change it. Closing either promotion
switch prevents every new promoted Checkout, including an attempt with an
already-bound choice but no session. An already-created session can still be
reviewed, and historical promotion lookup remains readable for verified
fulfillment, renewals and negative events. The separate global Checkout and
fulfillment controls still apply.

## Deployment sequence and rollback boundary

The candidate migration was created using `supabase migration new`:
`supabase/migrations/20261213032806_general_live_promotion_binding_v1.sql`.
There is no duplicate applyable design copy. It requires the existing reviewed
public-launch ledger and an owner-controlled database execution. The development
work applies it only to a disposable local PostgreSQL database.

Required rollout order:

1. Apply the reviewed SQL migration with promotions still disabled. Verify RLS,
   grants, the owner-only switch and both RPC signatures.
2. Deploy the compatible webhook and validate existing full-price and historical
   event processing. Keep existing fulfillment controls unchanged.
3. Deploy the compatible Checkout endpoint. Even new full-price attempts now
   call the private binding RPC, so deploying Checkout before the migration is
   an outage risk.
4. Ship the website and native presentation assets as appropriate. Validate the
   final integrated account/help links and locale handling.
5. Complete actual provider acceptance with the exact account configuration,
   Stripe API/SDK shape, catalog tax behavior and every supported offer duration.
   Only a separate authorized release may enable promotion controls.

Do not restore the old webhook or remove the private tables as a shortcut for
pausing promotions. Previously sold repeating or forever offers can require the
new evidence path on later renewals. Pause new promoted Checkouts using the two
promotion controls and retain historical lookup/fulfillment compatibility.
If a full Checkout rollback is required, first pause new sales and assess all
pending and uncertain attempts; never discard their bindings to rotate keys.

## Acceptance still required before promotion release

The current discounted Checkout validator intentionally requires
`amount_subtotal` and line subtotal to equal the original inclusive gross price.
The invoice validator likewise supports one explicit provider shape. Existing
full-price validators accept more than one documented inclusive-tax subtotal
representation. Discounted inclusive tax can change those relationships; the
offline fixtures are constructed objects and do not establish the real shape.
Until real provider evidence confirms this policy, an otherwise legitimate
discounted object may be rejected. Keep promotions disabled rather than widening
amount comparisons without evidence.

Acceptance must cover actual automatic-tax inclusive invoices and Checkout lines
for fixed and percentage offers; the A$0.50 boundary and rounding; initial
subscription payment; once/repeating expiry returning to full-price renewal;
forever renewal; first-time and exhausted-code rejection; interruption/recovery;
partial and full refunds; disputes and negative events racing fulfillment.
Confirm no supported case uses a credit-balance or zero-capture invoice. Native
code redemption and receipt restoration need actual device/store acceptance of
the existing account binding. No such store redemption was performed here.

## Local verification

The real handler runtime suites use synthetic provider and RPC boundaries only:
70 Checkout scenarios, 36 one-time webhook scenarios and 32 subscription invoice
scenarios passed. They include immutable choice, private binding, provider net
capture, wrong promotion, amount/tax mismatch, negative-state rereads, closed
gates, rejection recovery and single-creator races. Four additional Deno tests
exercise promotion policy and minimum/rounding boundaries.

The plans/native/redeem-code Node run passed 33 test cases, including no silent
full-price fallback, old-server errors, seven locale dictionaries, clipboard
fallback, deep links and unsupported iOS controls. The existing Live billing
Python contract run passed 81 tests. Android/iOS scaffold, preview and StoreKit
packaging tests passed 26 tests; these are offline tests, not simulator purchase
or store acceptance evidence.

An isolated PostgreSQL 17.12 cluster ran the seven existing ledger/public-launch
fixtures, the existing checkout concurrency test, the new migration fixture and
the new independent-session choice/creation-token concurrency test. Database
roles and immutable selection were checked using the actual schema and SQL.
The final promotion switch was false, receipt and membership counts were zero,
and the cluster was stopped. The host lacked `psql`; a local Node `pg` adapter
executed SQL statements and the same Python concurrency scripts against that
server. CI uses ordinary `psql` and PostgreSQL 16.

Both actual Edge entrypoints passed offline Deno type-checking against the
official Stripe 22.0.0 declarations. A local import map supplied downloaded
official declarations because Deno registry transport was unavailable; only
dependency declaration checking used `skipLibCheck`. The application remained
type-checked. Normal CI Deno checks remain a separate required gate.

## Primary references

- [Stripe Checkout discounts](https://docs.stripe.com/payments/checkout/discounts)
- [Stripe Checkout Session object](https://docs.stripe.com/api/checkout/sessions/object)
- [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- [Stripe currency minimums](https://docs.stripe.com/currencies#minimum-and-maximum-charge-amounts)
- [Stripe Node SDK request retries](https://github.com/stripe/stripe-node#network-retries)
- [Official Stripe 22.0.0 package](https://registry.npmjs.org/stripe/-/stripe-22.0.0.tgz):
  `PromotionCode.promotion.coupon`, `Discount.source.coupon` and per-request
  `maxNetworkRetries` were checked against these declarations.
- [Google Play promotional codes](https://developer.android.com/google/play/billing/promo)
- [Apple StoreKit offer-code support](https://developer.apple.com/documentation/storekit/supporting-offer-codes-in-your-app)
