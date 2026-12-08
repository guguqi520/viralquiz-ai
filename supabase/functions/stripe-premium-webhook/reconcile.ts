// Pure, fail-closed Stripe subscription event classification.
// No network, storage, database writes, or entitlement grants.
// A verified webhook signature alone does NOT establish subscription ownership.
// Before any production use, reconcile fresh Stripe API state and a trusted
// customer-to-Supabase-user mapping, then commit an idempotent DB transaction.
export type PlanStatus = "active" | "trialing" | "past_due" |
  "unpaid" | "canceled" | "incomplete" | "incomplete_expired" | "paused";
export type ReviewDecision = {
  type: "subscription_refresh" | "payment_review" | "refund_review" |
    "dispute_review" | "ignore";
  subscriptionId: string | null;
  mayGrantAccess: false;
  requiresFreshStripeFetch: boolean;
  reason: string;
};

const subscriptionEvents = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "customer.subscription.trial_will_end",
]);
const invoiceEvents = new Set([
  "invoice.paid", "invoice.payment_succeeded",
  "invoice.payment_failed", "invoice.finalization_failed",
  "invoice.voided", "invoice.marked_uncollectible",
]);
const refundEvents = new Set(["charge.refunded", "refund.created", "refund.updated"]);
const disputeEvents = new Set([
  "charge.dispute.created", "charge.dispute.updated", "charge.dispute.closed",
]);

export function classifyVerifiedEvent(
  event: { type: string; data: { object: Record<string, unknown> }; livemode: boolean },
  expectedLiveMode: boolean
): ReviewDecision {
  const base = (type: ReviewDecision["type"], reason: string,
                subscriptionId: string | null = null): ReviewDecision => ({
    type, reason, subscriptionId,
    mayGrantAccess: false,
    requiresFreshStripeFetch: type !== "ignore",
  });
  if (event.livemode !== expectedLiveMode)
    return base("ignore", "Unexpected Stripe environment");
  const object = event.data?.object ?? {};
  if (subscriptionEvents.has(event.type)) {
    const id = object.id;
    if (typeof id !== "string" || !/^sub_[A-Za-z0-9]+$/.test(id))
      return base("ignore", "Subscription ID absent");
    return base("subscription_refresh", "Fetch authoritative current subscription", id);
  }
  if (invoiceEvents.has(event.type)) {
    const parent = object.parent as { subscription_details?: { subscription?: unknown } } | undefined;
    const ref = parent?.subscription_details?.subscription ?? object.subscription;
    const id = typeof ref === "string" ? ref :
      ref && typeof ref === "object" && "id" in ref ? (ref as {id?: unknown}).id : null;
    // Stripe API versions may move the subscription reference. Never infer
    // ownership from invoice metadata or customer email.
    return base("payment_review", "Resolve invoice and fetch current Stripe subscription",
      typeof id === "string" && /^sub_[A-Za-z0-9]+$/.test(id) ? id : null);
  }
  if (refundEvents.has(event.type))
    return base("refund_review", "Reconcile refund and any affected subscription");
  if (disputeEvents.has(event.type))
    return base("dispute_review", "Reconcile dispute and any affected subscription");
  return base("ignore", "Unrelated or unhandled event");
}

export function subscriptionEligibility(
  current: {
    livemode: boolean; status: PlanStatus;
    customer: string | { id: string };
    items: { data: Array<{ current_period_end: number; price: {
      id: string; currency: string; unit_amount: number | null;
      recurring: { interval: string; interval_count: number } | null;
    } }> };
  },
  expectedLiveMode: boolean,
  approvedPriceId: string,
  trustedCustomerId: string,
  nowSeconds: number
): { billable: boolean; reason: string } {
  // Never assess a period against NaN, Infinity, a fractional timestamp
  // or a nonsensical clock. NaN otherwise makes the expiry comparison false.
  if (!Number.isSafeInteger(nowSeconds) || nowSeconds <= 0)
    return { billable: false, reason: "Invalid trusted current time" };
  const customerId = typeof current.customer === "string" ?
    current.customer : current.customer?.id;
  if (current.livemode !== expectedLiveMode ||
      customerId !== trustedCustomerId)
    return { billable: false, reason: "Environment or customer mismatch" };
  if (current.status !== "active")
    return { billable: false, reason: "Subscription not currently active" };
  if (current.items?.data?.length !== 1)
    return { billable: false, reason: "Unexpected subscription items" };
  const item = current.items.data[0];
  if (!Number.isSafeInteger(item?.current_period_end) ||
      item.current_period_end <= nowSeconds)
    return { billable: false, reason: "Subscription item billing period expired" };
  const price = item?.price;
  if (!price || price.id !== approvedPriceId ||
      price.currency !== "aud" || price.unit_amount !== 999 ||
      price.recurring?.interval !== "month" || price.recurring.interval_count !== 1)
    return { billable: false, reason: "Wrong subscription price or interval" };
  // This result does not modify membership and does not verify age.
  return { billable: true, reason: "Stripe-only status appears current; further checks required" };
}
