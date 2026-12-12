# Apple purchase and member-access readiness

Reviewed 12 December 2026 against main `648c557474266de64271eed3d42a9cc09baca6fd` plus the Apple-only Sandbox reader changes described below. This is a repository and official-documentation review. It does not inspect deployed credentials or customer transactions. Exact reader source hashes and completed offline checks are recorded in `mobile/apple-readiness/readiness-audit.json`; the earlier 11 December audit remains historical evidence there.

## Release decision

The iOS preview can be compiled and exercised, but the current tracked implementation is not ready to submit as an iOS Premium membership product. Completing a simulator or unsigned device archive does not complete the purchase lifecycle. Preparation of signing inputs, app records, metadata and archive checks can proceed while that implementation is finished.

No alternative free-only business model is selected by this document. No purchases, membership grants, payment records, credentials, Apple account settings or publication switches were changed by this audit.

## What the code actually does

| Component | Observed implementation | Release implication |
| --- | --- | --- |
| `mobile/native/ios/ViralQuizStoreKitPlugin.swift` | Exposes `readiness`, `queryProducts` and `purchase`. It can request three proposed StoreKit products and check their types. Both readiness and catalogue results disable purchasing; `purchase` always rejects. | Product discovery is scaffolding. There is no purchase result handling, transaction observer, restore method or transaction finish path. |
| `mobile/native/ios/preview-plans.js` | Removes product cards and hides the Restore control. | The current iOS page intentionally offers no functioning purchase or restoration UI. |
| `mobile/prepare_ios.py` and `preview-runtime.js` | Build the iOS preview from shared public assets, remove Google billing transport, preserve local account/training routes and reject website checkout navigation. | An iOS billing transport must be integrated with the native plugin and existing authenticated APIs; the Android transport cannot simply be renamed. |
| `mobile/server/apple-subscription-reader.cjs` | Uses the pinned official Apple SDK through distinct, server-selected Production and Sandbox factories. Checks app/product/account/environment binding and current signed state; returns environment-tagged reconciliation evidence without granting membership. A non-renewing pass is bounded to 72 hours from the original purchase. | Sandbox verification policy is implemented and tested offline. No deployed Apple endpoint or durable membership update is established. |
| `mobile/server/apple-notification-reader.cjs` | Verifies notification and nested transaction signatures in one fixed server-selected environment; identifies a transaction chain to reconcile; does not acknowledge HTTP delivery or mutate access. | Requires a durable, idempotent notification processor and reconciliation service, with environment-separated storage. |
| `mobile/server/ledger/staged-ledger.sql` | Contains Apple chain/order/inbox shapes in a review-only, disposable-database design. The Apple inbox is Production-only and chain/order keys do not separate environments. | Do not feed Sandbox evidence into this ledger. It is not a deployed Apple membership lifecycle. |
| Tracked Supabase functions and SQL | No Apple purchase verification route, Apple transaction ledger or Apple membership integration was found in the inspected function/design/migration sources. | Implement and review these components before claiming Apple purchases grant the shared Premium entitlement. This source observation does not assert that an uninspected external deployment exists or does not exist. |
| Login and deletion | Current login uses the app's own email-based account flow. The iOS bundle retains the in-app account-deletion initiation page and an operator workflow for recording manual completion. | Real device login/member acceptance and actual deletion fulfillment still need evidence. A queued request is not completed deletion. |

The proposed identifiers already in source are `com.playviralquiz.mobile`, `general_premium_monthly_apple`, `general_premium_annual_apple` and `general_pass_3d_apple`. Their existence in code does not establish Apple registration, approved prices, subscription-group configuration or signing ownership. The current reader accepts purchased ownership and a uniquely active subscription status only; Family Sharing, billing-retry access and grace-period access are not established capabilities. Align the actual Apple product settings with the implemented behavior before offering them.

## Policy interpretation for this product

Apple's [Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) set the relevant baseline: digital unlocks use IAP; section 3.1.3(b) permits multiplatform content access when the items are also available through IAP. The reader-app exception lists media categories and does not establish an exception for this game. U.S. storefront links and region-specific entitlements have separate rules; no regional purchasing design has been selected here. These facts support completing IAP for the intended multi-storefront Premium release.

Section 3.1.2(a) requires continuing subscription value and a minimum seven-day auto-renewable period. The existing three-day proposal is non-renewing and must stay distinct from monthly/yearly renewal. Section 4.8 exempts an app's own account system from an additional login-service requirement. Based on the current email login source, Sign in with Apple is not identified as a blocker; reassess if social login is added.

Apple allows [manual deletion processing](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/) with clear timing and completion confirmation. Initiation must be available inside the app; ordinary users should not have to email or call support to start. Verify actual account/data removal and confirmation, and explain Apple subscription cancellation separately from account deletion.

## Smallest credible implementation sequence

1. **Verify the publishing and product identity.** Record the actual company Team ID, registered bundle ID, App Store app ID, product types, subscription group/levels and signed agreement state. Obtain server credentials through the existing secret-management channel. Prices come from registered StoreKit products and the approved catalogue, not hardcoded web prices.
2. **Create a server-owned purchase context and separate sandbox lane.** Resolve the normal authenticated ViralQuiz user on the server, bind an app-account token, return an allowed product catalogue and explicit environment. Keep sandbox and production records and gates separate. Do not silently retry a production verification failure against sandbox or accept a client-selected environment as authority.
3. **Complete the StoreKit 2 client flow.** Handle successful verified transactions, pending approval and user cancellation. Start a transaction observer at app launch, recover unfinished transactions, and pass bounded transaction identifiers to the authenticated server. Account switching must invalidate stale work. A client callback must not grant Premium access.
4. **Reconcile verified state into durable membership.** Store immutable transaction ownership and current provider state with idempotency. Bind original transaction chains to one account, verify the exact product/app/environment, reconcile renewal/upgrade/expiry/revocation, and make the existing content endpoints consult the resulting authoritative membership. Keep the original payment time for three-day passes across restore or retries. Finish a transaction only after the service has actually been delivered; do not acknowledge before the durable reconciliation succeeds.
5. **Implement restoration and subscription management.** Recover purchases on reinstall or another device, revalidate them on the server, and read the resulting membership. Provide a user-invoked Restore action; `AppStore.sync()` can prompt for Store credentials and must follow explicit user action. Provide the appropriate Apple subscription-management entry. Restoration cannot extend an expired period or transfer a purchase to another ViralQuiz account.
6. **Deploy notification handling and exercise real sandbox cases.** Persist/deduplicate the verified notification, reconcile the exact chain, and return the appropriate HTTP result. Do not let an old refund erase a newer legitimate renewal. Test signed Apple transport, recovery and entitlement effects before enabling production purchases.

This sequence is an implementation recommendation. The existing verification readers are not evidence that steps 2–6 are complete.

## Implemented Sandbox evidence boundary — 12 December 2026

The existing `createAppleSubscriptionReader` and
`createAppleNotificationReader` factories remain fixed to Production.
`createAppleSandboxSubscriptionReader` and
`createAppleSandboxNotificationReader` are separate trusted server entry points.
Each fixes the official SDK API client/verifier to its environment and retains
online certificate verification. Request fields and signed payload text cannot
choose an environment, and a failed Production lookup never falls back to
Sandbox. `Xcode` and `LocalTesting` evidence are rejected by these server paths.

Production still requires a positive numerical App Store app ID. Sandbox may
omit it, matching the official SDK contract; an explicitly configured ID remains
pinned in the authoritative status response and verified notification data.
The bundle, allowed product/type, signed account ownership, transaction chain,
revocation, current period and 72-hour pass rules remain enforced in both lanes.
Successful transaction and notification evidence always carries `environment`.
Evidence is not an entitlement grant, a delivery acknowledgement or a transaction
finish instruction.

The 32 offline tests include the existing 17 Production cases and 15 added
Sandbox cases. They exercise cross-environment failures at every signed/status
layer, foreign account/app/product evidence, family ownership, pass replay and
expiry, explicit app-ID binding, rejected local testing environments, and fixed
SDK constructor configuration. They use explicit test doubles. The separate
Apple CI job also instantiates the actual pinned SDK for both environments and
requires malformed signatures to be rejected; this still does not establish a
real Apple-issued receipt or Sandbox purchase.

There is no runtime route or native billing activation in this increment.
Future context, storage, deduplication and membership adapters must preserve
environment separation. Development-signed apps and TestFlight use Apple's
Sandbox; actual testing still requires an active developer membership,
applicable agreement, registered products and test-account setup.
[Official verifier contract](https://apple.github.io/app-store-server-library-node/classes/SignedDataVerifier.html) ·
[Apple Sandbox preparation](https://developer.apple.com/documentation/storekit/testing-in-app-purchases-with-sandbox)

## Acceptance cases that need real evidence

| Case | Required observation |
| --- | --- |
| Normal purchase | Store-confirmed product and price, correct signed-in account binding, durable provider verification, protected content becomes readable and final transaction completion occurs after delivery. |
| Cancellation and pending approval | Cancellation grants nothing; pending approval grants nothing until an authentic completed transaction is reconciled. |
| Restore / reinstall / second device | The same legitimate account regains the current paid period without buying again or resetting its expiry. A different account cannot claim it. |
| Renewal, downgrade and upgrade | The current eligible period and product follow Apple's authoritative state; duplicate coverage and older upgraded transactions do not create an extra grant. |
| Cancel renewal / expiry | Disabling renewal preserves the already-paid period; expiry removes access according to the verified current state. |
| Refund or revocation | Correct transaction-chain reconciliation and access result, including an old refunded payment followed by a valid newer renewal. |
| Three-day pass | Original purchase plus exactly 72 hours, including replay, reinstall, restore and the expiry boundary; no duration extension from client timestamps. |
| Network loss / app termination | A verified purchase survives an interrupted server call, unfinished transaction delivery and retries without duplicate grants or premature finishing. |
| Notification delivery | Authentic signed transport, durable deduplication and reconciliation. Production retry behavior is not established by a sandbox test: Apple's sandbox sends only one attempt. |
| Review and deletion | Normal nonadmin review login can reach intended features, the purchase flow is reviewable, and an authorized deletion test proves actual removal and completion confirmation. |

Record source commit, binary identifier, Apple environment, device/OS and redacted transaction evidence. Keep real credentials and raw account/payment identifiers outside Git and public artifacts. Fixture tests must remain labeled offline and must not be relabeled as real Apple receipts.

## Verification performed in this audit

The Node suites `apple-subscription-reader.test.cjs` and `apple-notification-reader.test.cjs` passed **32/32** tests in the integrated candidate. They exercise isolated evidence-validation boundaries using test doubles; no Apple network request, purchase, real Sandbox transaction, membership grant or account mutation occurred. The earlier 17-test result applies to the historical Production-only audit.

## Primary implementation references

- [Transaction updates](https://developer.apple.com/documentation/storekit/transaction/updates): start listening at launch so unfinished and off-device transactions are handled.
- [Finish a transaction](https://developer.apple.com/documentation/storekit/transaction/finish()): finishing follows actual content/service delivery.
- [Explicit synchronization](https://developer.apple.com/documentation/storekit/appstore/sync()): restore support and the user-action requirement for the Store authentication prompt.
- [Server notification responses](https://developer.apple.com/documentation/appstoreservernotifications/responding-to-app-store-server-notifications): success/retry responses, sandbox's single delivery attempt and history recovery.
- [Complete review information](https://developer.apple.com/help/app-review/before-submitting-for-review/complete-review/): working review credentials and an expired-subscription demo account for reviewing an auto-renewable purchase flow.
