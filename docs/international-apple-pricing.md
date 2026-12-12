# International Apple pricing proposal

Reviewed 12 December 2026. **No Apple account, product, live price, territory, or
subscription cohort has been changed or verified by this proposal.** The new
policy and helper are offline planning tools. They are not imported by the iOS
checkout, native plugin, build preparation, shared web app, or Android billing.

## Commercial starting point

| Product key | Proposed Apple product ID | Australian target | Duration |
|---|---|---|---|
| `three_day` | `general_pass_3d_apple` | AUD 2.99 (`299` minor units) | Non-renewing 72-hour pass |
| `monthly` | `general_premium_monthly_apple` | AUD 9.99 (`999` minor units) | One-month auto-renewable subscription |
| `annual` | `general_premium_annual_apple` | AUD 79.99 (`7999` minor units) | One-year auto-renewable subscription |

These are the requested AUD targets and proposed IDs already used in the
repository. They do not establish registered or approved Apple products.
The three-day pass is not an auto-renewable subscription. A normal monthly
subscription must not silently become an annual commitment paid monthly.

## Apple facts that shape the policy

Apple allows subscription prices to be selected by storefront. App Store
Connect proposes comparable local prices from a selected territory and price,
using taxes and exchange rates. Individual prices can be changed to other
available points. However, **Apple does not automatically reprice
auto-renewable subscriptions when FX or taxes change**. Its automatic
equalization policy for paid apps and other covered IAPs must not be assumed
to apply to these subscriptions. See [subscription pricing](https://developer.apple.com/help/app-store-connect/manage-subscriptions/manage-pricing-for-auto-renewable-subscriptions)
and [app pricing](https://developer.apple.com/help/app-store-connect/manage-app-pricing/set-a-price).

If a subscription price is reduced, existing subscribers renew at the lower
price; their higher price cannot be preserved. Before an increase, review
whether to preserve existing cohorts and the applicable notice/consent
requirements. One future change per storefront and billing-plan type is
supported, so a second schedule can overwrite the first. The helper does not
decide or execute any of those operations. [Apple's subscription pricing guide](https://developer.apple.com/help/app-store-connect/manage-subscriptions/manage-pricing-for-auto-renewable-subscriptions)

Australia is the commercial reference, not the currency every customer must
see. [`Product.displayPrice`](https://developer.apple.com/documentation/storekit/product/displayprice)
is the storefront-localized price to display in the app. Arithmetic uses
`Product.price`; never parse a localized display string or multiply a cached
AUD price by an exchange rate to create checkout text. The selected app
language does not select the customer's App Store currency.

## What the helper accepts

`mobile/storefront-pricing.cjs` exports `selectPricePoint`, `parseMinorUnits`,
`currencyMetadata`, and the frozen JSON `policy`.

The caller must supply a current **product-specific and storefront-specific**
App Store Connect price-point export/readback. The helper cannot authenticate
the source or approve the Apple configuration; passing a fabricated catalog
would still be fabricated evidence. Obtain the actual IDs, `customerPrice`,
territory, and currency before use. Apple's [territory pricing API guide](https://developer.apple.com/documentation/appstoreconnectapi/configuring-subscription-prices-across-territories)
describes price points and equalizations.

```js
const { selectPricePoint, parseMinorUnits } = require('../mobile/storefront-pricing.cjs');

// reviewedCatalog contains real product-specific App Store Connect data.
const proposal = selectPricePoint({
  storefront: reviewedCatalog.storefront, // for example, AUS
  currency: reviewedCatalog.currency,     // for example, AUD
  targetMinorUnits: parseMinorUnits(
    reviewedCatalog.currency,
    reviewedComparableCustomerPrice      // Apple's comparable or a reviewed local target
  ),
  pricePoints: reviewedCatalog.pricePoints.map(point => ({
    id: point.id,
    storefront: point.storefront,
    currency: point.currency,
    amountMinorUnits: parseMinorUnits(point.currency, point.customerPrice)
  }))
});
```

There is no network transport, FX provider, price publication command, display
formatter, or purchase/entitlement operation. The returned object contains an
existing `pricePointId`, its integer amount, the target/delta, selection reason,
and `PROPOSAL_PENDING_APPLE_ACCOUNT` status. No foreign checkout prices are
stored in the policy.

## Proposed selection rule

The following is a **ViralQuiz planning preference**, not Apple's mandatory
price-setting algorithm:

1. Reject unsupported currencies, empty catalogs, malformed amounts, duplicate
   IDs, or points from a different requested currency/storefront.
2. Prefer a supplied point with a familiar ending within **5%** of the reviewed
   local target. Of those points, choose the nearest amount. This tolerance is
   a draft policy in `maxCharmAdjustmentBasisPoints: 500`.
3. If no preferred point is that close, choose the nearest supplied point.
   Never manufacture a `.99` amount that is absent from the actual catalog.
4. Resolve equal distances toward the lower amount. If distinct IDs have the
   same amount, sort by ID for deterministic results.
5. An explicit `overridePricePointId` bypasses the preference/tolerance only
   when that exact ID is present in the validated supplied catalog. The caller
   cannot override by typing an arbitrary amount.

AUD, USD, GBP, EUR, SGD, NZD, and CAD use two minor-unit digits. Their draft
preferred endings are `.99`, `.90`, `.00`, and `.95`; these are equally eligible,
with distance taking precedence. JPY uses zero minor-unit digits and prefers
supplied multiples of 100 yen within the same tolerance, otherwise the nearest
actual point. This preference never asserts that every ending exists in every
Apple catalog. Apple's [pricing reference](https://www.apple.com/newsroom/pdfs/App-Store-Pricing-Update.pdf)
illustrates currency conventions; the current account export remains necessary.

`parseMinorUnits('AUD', '2.99')` returns `299`;
`parseMinorUnits('JPY', '800')` returns `800`. Decimal JPY strings such as
`'800.00'` are rejected deliberately. Symbols, grouping separators, exponent
notation, whitespace, excess precision, and unsafe integers are rejected.
No floating-point multiplication is used to parse decimal prices or compare
the percentage boundary.

## Account work before any price can become live

Read back the approved app identity, exact product/type/group, applicable
agreements, currency/territory catalog, and current/scheduled prices. Review
monthly/annual existing cohorts separately. Record the approved price-point IDs
and effective dates before using App Store Connect to apply anything.

App distribution, subscription availability, and promotion eligibility are
separate lists. Apple's [subscription availability guide](https://developer.apple.com/help/app-store-connect/manage-subscriptions/set-availability-for-an-auto-renewable-subscription)
describes storefront selection; it does not establish legal availability for
every app. In particular, [app compliance information](https://developer.apple.com/help/app-store-connect/reference/app-information/app-and-compliance-information)
includes mainland China game approval/ICP requirements, Vietnam game licensing,
conditional Korean ratings, and EU trader disclosures. Selecting all regions
or generating a local price does not satisfy those requirements.

In a future functioning purchase UI, retrieve the actual StoreKit product and
show its `displayPrice` and billing period. Show the full annual charge; any
monthly-equivalent comparison must be separately labeled and calculated from
the actual product price. A failed product fetch should show an unavailable or
retry state, not a hard-coded foreign price. Refresh after storefront changes.

## Focused offline verification

Run `node --test tests/storefront_pricing_test.cjs` from the repository root.
Fixtures are explicitly synthetic. The suite checks lower/upper brackets,
inclusive tolerance, exact minor-unit parsing, JPY precision, unsupported
currencies, empty/mixed/malformed catalogs, deterministic selection, immutable
inputs, and ID-only overrides. Passing it demonstrates the offline selection
boundary, not an Apple price approval, sandbox purchase, or production change.
