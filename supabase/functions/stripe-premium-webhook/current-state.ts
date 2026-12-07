// Optional, TEST-ONLY Stripe state re-fetch used by the staging webhook.
// No entitlement grants, DB updates, credentials in logs, or live Stripe API calls.
import type Stripe from "npm:stripe@^22";
import { subscriptionEligibility } from "./reconcile.ts";

export async function previewVerifiedTestSubscription(
  stripe: Stripe,
  subscriptionId: string,
  customerId: string,
  testPriceId: string,
): Promise<{ eligibleForFurtherReview: boolean; reason: string }> {
  if (!/^sub_[A-Za-z0-9]+$/.test(subscriptionId) ||
      !/^cus_[A-Za-z0-9]+$/.test(customerId) ||
      !/^price_[A-Za-z0-9]+$/.test(testPriceId)) {
    return { eligibleForFurtherReview: false, reason: "Invalid identifiers" };
  }

  // Obtain current Stripe state, rather than trusting an event's snapshot.
  const current = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ["items.data.price"],
  });
  const outcome = subscriptionEligibility(
    current as Parameters<typeof subscriptionEligibility>[0],
    false, testPriceId, customerId, Math.floor(Date.now() / 1000),
  );
  return {
    eligibleForFurtherReview: outcome.billable,
    reason: outcome.reason,
  };
}
