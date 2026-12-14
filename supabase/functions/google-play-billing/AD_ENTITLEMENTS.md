# Ad removal implementation — prepared, not deployed

This change implements independent ad-removal rights and prepares a fourth
Google Play one-time product. No production migration, Edge deployment, store
product creation, price assignment, ad serving or purchase gate activation has
been performed by this work.

## Approved benefit rules

| Paid source | Ad-removal duration | Premium-content duration |
| --- | --- | --- |
| Existing three-day pass | Original 72-hour paid interval | Existing interval |
| Successful monthly purchase | Permanent | Existing paid subscription period |
| Successful annual purchase | Permanent | Existing paid subscription period |
| Standalone remove-ads purchase | Permanent | No Premium grant |
| Current complimentary/reviewer membership | While that membership is effective | Existing approval only |

Google positive exact-order receipts and Stripe verified invoice/independent
fulfilment attestations are the permanent-source authorities. An expired plan,
cancelled renewal or failed later renewal does not erase a previously paid
source. Refunds, disputes, chargebacks and verified revocations invalidate their
matching source. Another valid source for the same account continues to work.
No email, client plan name, reviewer approval or complimentary grant creates a
permanent source.

Production and test sources are separate rows. Test benefits are visible only in
the independently approved test context; they never turn into production
benefits. Apple purchase verification is not added or claimed by this change.

## Client contract

Use the existing authenticated, no-store endpoint:

`POST /functions/v1/google-play-billing`

For status send exactly `{"action":"ad_entitlement"}`. Identity comes from the
verified bearer token. The client cannot supply user ID or environment.

```json
{
  "ok": true,
  "verified": true,
  "isAdFree": true,
  "activeMembership": false,
  "reason": "permanent_monthly",
  "expiresAt": null,
  "environment": "production",
  "checkedAt": "2026-12-13T10:00:00.000Z"
}
```

Reasons are `permanent_monthly`, `permanent_annual`, `permanent_purchase`,
`three_day`, `active_membership` and `none`. Permanent rights have no expiry.
The three-day expiry is the original server interval, never time since restore.
`activeMembership` is separate from permanent rights; an expired monthly member
can therefore have `isAdFree=true` and `activeMembership=false`.

Only a fresh, successful, verified `none` response is evidence that advertising
or a promotion is eligible. A 401/503, `ok=false`, `verified=false`, timeout,
unknown state or stale response must keep ads and promotions hidden. A stale
receipt or temporarily closed membership gate cannot label an apparently paid
three-day account as free. Invalidate account state on logout, account change,
purchase completion and restore. Do not persist a local permanent entitlement.

When server test mode is explicitly enabled but new test purchases are closed,
an already admitted test pass still inside its original 72 hours yields an
unknown test decision, not a free production decision. This requires historical
independent approval covering the original payment time, a verified and
acknowledged exact test receipt and no refund/replacement fence. The Edge response
is 503/`entitlement_unavailable`; it does not grant Premium, reopen purchases,
create permanent sources or turn test evidence into production rights. Existing
confirmed production benefits take precedence over this conservative guard.

Exact website and Android origins are supported. The exact iOS local origin
`capacitor://localhost` may read ad status, but cannot enter Google checkout.

### Fourth product

The canonical product is `general_remove_ads_google`, with UI plan key
`remove_ads`, Google type `INAPP` and a non-consumable Buy option. The proposed
store option name is `remove-ads-lifetime`; no option is seeded in the database.

The original three-product catalog and seal remain intact. A separately reviewed
`ad_entitlements.remove_ads_policy` may add this optional context entry:

```json
{
  "catalog": {
    "remove_ads": {
      "productId": "general_remove_ads_google",
      "purchaseOptionId": "remove-ads-lifetime"
    }
  },
  "removeAdsPurchasesEnabled": false
}
```

The shown fragment supplements the existing three entries. Until actual store
configuration is reviewed and sealed, the fourth entry is absent and the flag
is false. The backend internally uses `removeAdsCatalogHash`; no price is
invented. The storefront should show the price returned by Google, including
currency. The proposed US$4.99 price is not A$4.99 and is not configured here.

The client must require `removeAdsPurchasesEnabled === true` for this product;
the ordinary Premium `purchasesEnabled` flag is not sufficient. The context
always returns the explicit separate flag, even when active membership makes
the ordinary purchase flag false.

A fresh context also checks all valid permanent sources. An expired monthly or
annual member who retained permanent ad removal, or a standalone owner, receives
`removeAdsPurchasesEnabled=false` and no `catalog.remove_ads` entry. Refunding
one source does not reopen the product while another valid source remains. A
benefit lookup failure closes this product alone and preserves the original
three member products. Private restore metadata stays between SQL and Edge; it
is not returned to the app, but permits the existing receipt-verification route
to restore an already-owned product without advertising it for repurchase.

Verification continues to accept exactly:

```json
{"action":"verify","productId":"general_remove_ads_google","purchaseToken":"provider-token"}
```

The server validates the actual provider, owner binding, option, quantity,
environment and refund state, persists encrypted evidence under a lease, then
acknowledges delivery. A successful standalone response contains
`status="verified"` and `isAdFree=true`; `active` still means actual Premium
membership and is not set by the remove-ads product. Refresh ad status afterward.
This SKU never reaches the consume API or a 72-hour expiry calculation.

## Database and lifecycle

Apply the two prepared migrations in order after reviewing the deployed
definitions and current catalog. The second preserves current membership
dispatchers as private delegates so existing test-maintenance patches remain.
All new tables force RLS, deny direct access to client and service roles, and
expose only authenticated server RPCs. Existing content predicates and gates are
unchanged. A PostgreSQL owner should verify that the required existing Stripe,
Google and reviewer functions/tables match the deployment before applying.

Permanent sources are filled idempotently from existing paid evidence when the
account is read; eligible historical purchases do not need to be bought again.
Source rows retain their audit identity after a refund. Current effective status
consults exact Google order fences/revocations and Stripe invoice/charge
suppressions, so old positive evidence cannot revive a refunded source. A
refunded old renewal cannot delete an independently paid newer renewal.

Foreground restore and the existing reconciliation worker support the new
non-consumable receipts. The worker retains maintenance of already admitted
test receipts after checkout closes, and quarantines unknown closed-test intake.
The existing exact-order voided scan handles refunds and chargebacks. Explicit
subscription revocation signals are additionally fenced only after owner
resolution and a fresh provider response that confirms the matching revoked
order at the event expiry time. Ambiguous/delayed events rely on the exact-order
voided feed rather than revoking a later renewal by token alone.

The existing Google voided feed covers a bounded history window. Historical
backfill assumes the original paid ledger and refund maintenance were complete;
if a known historical ingestion gap exists, reconcile that evidence before
advertising activation. The migration does not invent missing payment or refund
records. App-account deletion cascades new owned source/receipt rows; provider
revocation tombstones retain their existing financial-audit role.

## Validation

`mobile/server/ad-entitlements-edge.test.cjs` covers identity, exact requests,
unknown/stale status, iOS read-only origin, independent product gate, persistent
purchase verification, acknowledgement failures, account/environment isolation,
refunds and explicit-versus-natural expiry.

`mobile/server/ad-entitlements-postgres.test.mjs` executes the migrations and
actual SQL against isolated PGlite/PostgreSQL with synthetic users. It exercises
historical backfill, idempotence, expiry, refunds, multiple sources, Stripe paid
attestations, complimentary access, environment separation, private RLS/ACLs,
unconfigured gates, restore and non-consumable acknowledgement.

Existing Google billing runtime, worker, closed-test maintenance,
resubscription and scheduler tests are retained. These tests establish code and
database behavior, not real Google billing, AdMob readiness or store approval.
