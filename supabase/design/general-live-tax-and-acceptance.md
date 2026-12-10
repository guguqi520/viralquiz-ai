# ViralQuiz — Live tax and acceptance evidence

**Updated: 10 December 2026.** This record separates current Stripe configuration, provider calculation previews and actual payment acceptance. It does not authorize a charge, grant membership or change a production release gate.

## Confirmed seller and existing Australian GST registration

The operator confirmed **ROLY-POLIES PTY LTD**, ABN **63 619 779 378**, as the selling entity. The [official Australian Business Register entry](https://abr.business.gov.au/ABN/View?abn=63619779378) identifies an Australian Private Company registered for GST since **1 February 2021**. This supersedes the earlier same-day assumption that the business was not GST registered. The work recorded here reflects that existing registration; it did not create a new ATO registration.

The three final customer amounts remain **A$2.99**, **A$9.99** and **A$79.99**. Their existing Stripe Prices use `tax_behavior=inclusive`. When Stripe determines that tax applies, the tax comes out of the advertised amount. It is not added on top. Stripe documents this behavior in [Tax codes and tax behavior](https://docs.stripe.com/tax/products-prices-tax-codes-tax-behavior).

## Current Stripe provider configuration

The current sanitized API observation is stored in `supabase/general-live-provider-observation.json` for Live account `acct_1Ujciy6Y3OnFo1tH`.

- Stripe Tax Settings status is **active**, with the operator-supplied head office in **AU**. No street address is stored in this record.
- The Live AU **standard** Stripe Tax registration is active: `taxreg_1Ul8At6Y3OnFo1tHIreoLxM6`, `active_from=1796912303`. The complete registration list contains this one jurisdiction.
- All three Premium products and exact prices are active. Each product now has tax code **`txcd_10000000` — General - Electronically Supplied Services**. This broad classification covers the site's mixed digital quiz and brain-game access without assuming it is a remotely streamed video game service.
- Default tax code and default tax behavior remain unset. The explicit product tax code and explicit inclusive Price behavior provide the relevant values for these products.

| Plan | Live Product | Live Price | Customer total | Price behavior |
| --- | --- | --- | --- | --- |
| 72-hour pass | `prod_VmIBZ66BrEcaJe` | `price_1Ukjbl6Y3OnFo1tHua6zVpMY` | A$2.99 once | Inclusive |
| Monthly Premium | `prod_VmIBKMsCRI59Iw` | `price_1Ukjbn6Y3OnFo1tHtILgD77t` | A$9.99/month | Inclusive |
| Annual Premium | `prod_VmICF9hA8gtdYN` | `price_1Ukjbp6Y3OnFo1tHLn93KS8w` | A$79.99/year | Inclusive |

Checkout must request Stripe automatic tax and collect sufficient customer location information. Do not add a manual 10% rate to all countries. [Stripe's Australia tax guidance](https://docs.stripe.com/tax/supported-countries/asia-pacific/collect-tax?tax-jurisdiction-asia-pacific=australia) describes the jurisdiction-dependent treatment, and the [Checkout tax guide](https://docs.stripe.com/tax/checkout/page) describes `automatic_tax` and location collection. The checkout/webhook implementation and deployment have separate acceptance evidence; this provider snapshot does not by itself verify their runtime behavior.

## Actual provider invoice previews, without a payment

Four Live **invoice calculations** were previewed after the AU registration and product-code changes. They created no invoice, Checkout Session, subscription or payment. The normalized results are retained under `stripe_tax_observation.invoice_preview_observation` in the provider observation; the original sanitized working export was `stripe-tax-previews-sanitized.json`.

| Customer location and plan | Automatic tax status | Gross total | Included tax | Net total | Provider taxability reason |
| --- | --- | --- | --- | --- | --- |
| AU — 72-hour pass | `complete` | A$2.99 | A$0.27 | A$2.72 | `standard_rated` |
| AU — monthly | `complete` | A$9.99 | A$0.91 | A$9.08 | `standard_rated` |
| AU — annual | `complete` | A$79.99 | A$7.27 | A$72.72 | `standard_rated` |
| NZ — 72-hour pass | `complete` | A$2.99 | A$0.00 | A$2.99 | `not_collecting` |

All four previews had one unit of the intended product/price, inclusive tax behavior, no discount and no shipping cost. The NZ result is evidence for that particular preview under the current registrations, not a conclusion that every overseas customer or future registration has the same tax treatment.

The actual invoice responses used gross `invoice.subtotal` and gross `line.amount`, while `invoice.total_excluding_tax` and `line.subtotal` were net amounts. The included tax in `total_taxes` matched the line tax. These are observed invoice fields, not an assumption about a Checkout Session's `amount_subtotal`. No new Checkout Session was created to test that separate shape. See the [Stripe invoice schema](https://docs.stripe.com/api/invoices/object).

The read-only audit verifies these specific preview amounts and their provider status. It is not a tax calculator and does not hardcode a global tax rate into the billing path. Runtime fulfillment must still verify the exact gross plan total, completed automatic tax and corresponding paid-event evidence. An incomplete tax calculation is not a completed paid acceptance test.

## Company verification remains incomplete

The fresh `GetAccount` read after the company and ACN saves confirms:

| Account fact | Current API observation |
| --- | --- |
| Business type | `company` |
| Company name | `ROLY-POLIES PTY LTD` |
| Company tax ID supplied | `true` |
| Support contact | `viralquizai@gmail.com` |
| Support URL | `https://playviralquiz.com/contact.html` |
| Charges and payouts | Both enabled |
| Card payments and transfers | Both active |
| Currently due requirements | **35** |
| Past due requirements | **0** |
| Pending-verification requirement entries | **0** |
| `company.registration_number` due | **false** |
| Disabled reason | `null` |

The remaining requirement categories are company role declarations, directors, executives, owners and the existing representative. No personal identity values are copied here. The earlier Dashboard save showed tax information pending review; the later API read has zero `pending_verification` entries but still 35 `currently_due` fields. **That does not establish completed company verification.** The account-capability audit therefore reports enabled charge/payout flags separately from an incomplete company-verification result.

The merchant profile support contact and canonical support/terms/privacy links were saved during this work. The older portal-configuration observation is explicitly historical: its earlier `final_terms_link_configured=false` value was not freshly re-read and must not be presented as the current account-profile setting.

## Webhook transport and paid fulfillment are separate evidence

The correct Live webhook is enabled for all eight required events: `customer.created`, `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.deleted`, `charge.refunded` and `charge.dispute.created`.

The independently witnessed signed `customer.created` probe remains unchanged: event `evt_1Ul6YB6Y3OnFo1tH4vLNRwua`, HTTP 200 at `2026-12-10T12:34:21.589000Z`, with no payment or entitlement granted. This proves the observed nonbilling transport step. It does not prove paid Checkout fulfillment, renewal, refund, cancellation, paid-member access or payout success.

The operator deferred real money tests until an actual customer payment occurs. Do not generate another charge to complete this record. Actual payment and membership acceptance remain unwitnessed until the corresponding provider event, backend receipt, entitlement and access/revocation behavior can be linked. The earlier private 72-hour canary SQL observation is retained as a historical snapshot, not refreshed database evidence from this tax inspection.

## A$5 optional support remains separate

The existing active Live Payment Link `plink_1UjdH76Y3OnFo1tHnm6Lt1IY` is a one-time **A$5** voluntary contribution. It supplies no goods, Premium access, subscription or other benefit. Its automatic tax setting remains off; it is not part of the three-product Premium tax classification.

The ATO's [crowdfunding guidance](https://www.ato.gov.au/businesses-and-organisations/income-deductions-and-concessions/income-and-deductions-for-business/assessable-income/what-income-to-include/crowdfunding), including the [official GST discussion of the donation-based model](https://www.ato.gov.au/api/public/content/0-220886d2-9d32-496a-b5b5-fb5b60f29f32#page=9), explains that a contribution without anything supplied in return does not create GST liability for a supply. Applying that guidance here depends on preserving the stated no-benefit nature of the support route. Reassess if access, goods, rewards or another benefit is introduced. This does not establish charitable status or donor tax deductibility, and business income treatment is separate from GST.

No completed A$5 support payment was found in the earlier Live transaction inspection. No membership is granted from an unverified donation claim or from opening the support link.

## Historical fixtures and release gates

The original test/simulator tax catalog remains fictional test data. Its tax-disabled setup is not a current claim that the confirmed merchant is unregistered. The earlier no-GST decision in this document has been superseded explicitly rather than silently promoted into current production truth.

The independent legacy launch-gate report remains guarded. Current GST configuration and successful calculation previews do not change that report's historical payment-acceptance flags. `general_live_provider_audit.py` and `general_live_merchant_preflight.py` remain read-only diagnostics: they always return no permission to charge and no permission to grant Premium access. A synthetic cleared-company test fixture verifies the auditors' positive configuration path; it is clearly labelled and is never stored as observed provider evidence.
