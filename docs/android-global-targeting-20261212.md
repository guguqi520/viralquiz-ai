# Android worldwide production targeting — 12 December 2026

The owner asked for a worldwide Android launch and then instructed the three
workstreams to start in parallel. The coordinating task saved the Production
country selection in the existing Google Play application. This changes release
preparation; it is not a production rollout or approval of every market's
additional requirements.

## Observed Console result

- All **178 offered targeting entries**, including **Rest of world**, were
  selected and saved.
- Console confirmed: **Your change has been saved**. The coordinating task
  chose **Not now** instead of sending the change for review.
- The country table then contained **178 Targeted rows**.
- Production remained **Inactive** and the application remained unreviewed.
- The production dashboard advanced to **1 of 5 complete**; **Select countries
  and regions** was marked completed.
- Open and closed test checklists also reflected their existing synchronized
  country configuration. No release or tester list was created on those tracks.
- No new AAB was uploaded, no review was submitted, and no billing backend flag
  was changed by the country operation.

The target list is a distribution configuration, not a claim that Google Play
payments or local game/age requirements have been satisfied in every entry.
Particular regional requirements must be resolved before an applicable
production rollout. An entry named China or Rest of world does not establish
full consumer or payment coverage for all Android users in that region.

## Product region comparison

Console's product summary labels remain **175 countries/regions** for each of
monthly and annual, and **174 countries/regions** for the three-day purchase
option. Inspecting the actual selectors found:

- The monthly and annual selected-entry names matched exactly.
- Each subscription selector listed 175 selected entries, including the
  **New countries/regions** option.
- The remaining **174 explicit product market names** matched the three-day
  option's 174 individually priced available markets. There was no named
  monthly-only or pass-only market in this comparison.
- The future-region option was already present; it was not changed.

Consequently, the differing summary counts alone do not establish a missing
three-day market. Product market names and production targeting groups are
different representations; for example, the product selector lists Central
African Republic while the production table includes Rest of world. Do not
automatically treat a raw set difference between those two UIs as a billing bug.

## Representative prices read from Console

These are observed catalogue prices, not new price changes. Google may apply
applicable tax treatment at checkout; the United States rows showed no VAT and
seven location overrides. The task did not alter prices.

| Market | Currency | Three-day pass | Monthly | Annual |
| --- | --- | ---: | ---: | ---: |
| Australia | AUD | 2.99 | 9.99 | 79.99 |
| United States | USD | 1.89 | 6.49 | 49.99 |
| United Kingdom | GBP | 1.79 | 5.99 | 48.49 |
| Canada | CAD | 2.79 | 9.49 | 74.99 |
| Germany | EUR | 2.09 | 6.99 | 54.99 |
| Japan | JPY | 340 | 1,150 | 9,200 |
| India | INR | 210.00 | 700.00 | 5,700.00 |
| Brazil | BRL | 10.99 | 36.99 | 299.99 |

The native bridge uses Google's formatted price and currency rather than a
fixed AUD amount. These Console reads do not replace an installed app's
representative-region checkout acceptance.

## Advertising ID declaration

The coordinator found one outstanding Advertising ID declaration in App content.
The 10012 merged release manifest contains Internet, Play Billing, the app's
non-exported receiver permission and network-state access; it does not contain
`com.google.android.gms.permission.AD_ID`. The reviewed mobile source and locked
dependencies contain no advertising-ID client or advertising SDK.

The declaration was therefore saved as **No**. Console confirmed the save; the
coordinator chose **Not now** for review submission. App content then showed
**11 actioned declarations** and no declaration requiring attention. This is a
saved policy declaration, not Google review approval or verification of every
market's additional requirements.

The existing **ViralQuiz Premium Review Account** sign-in details entry is
present. Its presence does not by itself prove that reviewer membership remains
valid at the time of Google review.

## Remaining release work

The production purchase build, the remaining three-day/restore/device checks,
account-flow acceptance and review submission are separate workstreams.
Existing monthly renewal and annual refund evidence remains valid. None of the
global `billing_tests_passed`, `device_tests_passed` or `reconciliation_ready`
flags was changed by this country selection.

This note contains no account identifiers, purchase tokens or credentials. It
records authenticated UI observations made by the coordinating task; it is not a
Google-issued certificate or proof of review approval.
