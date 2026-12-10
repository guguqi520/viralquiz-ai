# ViralQuiz — Live tax and launch acceptance decision record

**Last independently inspected:** 10 December 2026. This is operational preparation, **not** tax registration, live-payment authorization or a production launch approval.

## Stripe Live tax state (read-only confirmation)

- Stripe account: `acct_1Ujciy6Y3OnFo1tH`.
- Stripe Tax Settings status: **active**, independently re-read after the operator supplied the operator-provided Australian business address. Default tax behavior and tax code remain unset.
- Stripe Tax Registrations: **none** returned.
- Three intended prices (A$2.99 pass; A$9.99 monthly; A$79.99 annual) have been **independently re-read from Stripe**, remain **inactive**, and now all have `tax_behavior=inclusive`.
- Live Stripe Webhook exists but is disabled. This report does not request activation.

## Operator tax decision confirmed — 10 December 2026

The operator explicitly confirmed ViralQuiz's selling entity is **not presently registered for ATO GST** and A$2.99 / A$9.99 / A$79.99 are final customer amounts. On 10 December 2026 the three existing inactive Stripe Live Prices were changed to **tax_behavior=inclusive** and independently re-read to verify exact values.

**Do not add a 10% GST line or claim any GST is included or being remitted while the business remains unregistered.** Inclusive is a Stripe pricing treatment for a fixed final amount, not a statement that GST has been collected. No ATO or Stripe Tax registration was created, `automatic_tax` was not enabled, and the selling account's head-office address is now verified as **the operator-provided Australian business address**, with Tax Settings status **active**. Future registration must trigger a fresh accounting/pricing review before charging tax.

The operator-provided head-office address is now saved and verified. Default Stripe Tax code/behavior remain unset; they are not needed for the already-inclusive prices while automatic tax collection remains off. The selling legal entity, customer receipt policy, and future tax-registration decision remain independent operational reviews, not deployment switches.

## Tax framework — do not silently charge GST

Australian GST is generally **10%** on taxable sales for a GST-registered business. No Stripe Tax registration on file **does not prove** whether the business is registered with the ATO; verify ABN/GST registration separately. Do not represent unregistered GST as a separate collected tax.

Stripe `tax_behavior` is an **irrevocable pricing choice** once set:
- `inclusive`: customer-facing A$2.99 / A$9.99 / A$79.99 remain the total price. **If registered and taxable**, included GST is generally price / 11.
- `exclusive`: if 10% GST applies, the customer pays **A$3.29 / A$10.99 / A$87.99** after rounding from A$2.99 / A$9.99 / A$79.99 respectively.

Confirmed: currently **not GST-registered** and quoted amounts are customer-final (no added tax). Confirmed: operator-supplied head-office address recorded in Stripe Tax. Still pending: identity of the selling legal entity and review of receipts, customer terms, refund notices and future tax-registration threshold.

Do **not** make a Stripe Tax registration without evidence of a real tax-authority registration. Stripe Tax does not collect in a jurisdiction unless a registration exists.

## Separate parallel acceptance lanes

### A — payment and tax
- Verify business/ATO tax registration, tax settings, price behavior and customer-facing amounts.
- Independently verify Stripe Webhook event subscriptions, signature delivery, captured PaymentIntent and live customer order.
- Controlled live charge and reversal require separate explicit approval; never represent mocks as a real payment.

### B — membership and revocation
- Disposable SQL integration: first/second monthly period, annual, 72-hour pass, duplicate events, late paid events, refunds, failed renewal recovery, expiration.
- Production acceptance: only after separately authorized real payment, witness authenticated read of a published signed-off question and actual withdrawal after refund/expiry.

### C — content and launch
- 1,054 editor-signed private snapshots require integrity recheck before atomic publication.
- Production billing and content release remain closed until independently verified evidence, consumer/tax terms approval and final explicit launch signoff.

## Gate invariant
Never enable Live prices, Webhook, checkout, member entitlements or publish questions merely because CI is green. CI and read-only Stripe metadata **are not** real payment evidence.
