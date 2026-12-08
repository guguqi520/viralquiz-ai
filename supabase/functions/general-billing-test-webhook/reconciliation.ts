/**
 * Offline decision engine for Stripe TEST API reconciliation.
 *
 * All inputs must come from trusted server-side Stripe API retrieval and a
 * private database query, NEVER from a browser payload or unverified webhook
 * event fields. A positive decision ONLY permits a future restricted writer
 * to attempt ledger insertion. It never grants course entitlement.
 */
export type PlanId =
  | "general_pass_3d"
  | "general_premium_monthly"
  | "general_premium_annual";

export interface GeneralPlan {
  id: PlanId;
  currency: "aud";
  amount: number;
  billing: "one_time" | "recurring";
  enabled: boolean;
  adultAccess: false;
  stripePriceId: string | null;
}

export interface VerifiedBinding {
  userId: string;
  accountId: string;
  customerId: string;
  livemode: false;
  verificationSource: "stripe_test_api_independent_lookup";
}

export interface StripeTestEvidence {
  eventId: string;
  eventLivemode: boolean;
  accountId: string;
  customerId: string;
  purchaseId: string;
  priceId: string;
  currency: string;
  unitAmount: number;
  paymentStatus: string;
  periodStartMs: number;
  periodEndMs: number;
  eventType: string;
  stripeResourceLivemode: boolean;
  subscriptionStatus?: string;
  refundOrDispute: boolean;
}

export type ReconcileDecision =
  | { result: "blocked"; reason: string; grantAccess: false; acknowledge: false }
  | {
      result: "eligible_for_restricted_test_writer";
      planId: PlanId;
      userId: string;
      accountId: string;
      customerId: string;
      eventId: string;
      purchaseId: string;
      financialStatus: "paid" | "active";
      periodStartMs: number;
      periodEndMs: number;
      grantAccess: false;
      acknowledge: false;
    };

const valid = (s: unknown, regex: RegExp): s is string =>
  typeof s === "string" && regex.test(s);

const block = (reason: string): ReconcileDecision =>
  ({ result: "blocked", reason, grantAccess: false, acknowledge: false });

export function assessGeneralStripeTestEvidence(
  evidence: StripeTestEvidence,
  binding: VerifiedBinding | null,
  plan: GeneralPlan | null,
  nowMs: number,
): ReconcileDecision {
  if (!evidence || !binding || !plan || !Number.isSafeInteger(nowMs))
    return block("incomplete_verified_evidence");
  if (evidence.eventLivemode !== false ||
      evidence.stripeResourceLivemode !== false || binding.livemode !== false)
    return block("live_mode_denied");
  if (!valid(evidence.eventId, /^evt_[a-zA-Z0-9]{8,}$/) ||
      !valid(evidence.accountId, /^acct_[a-zA-Z0-9]+$/) ||
      !valid(evidence.customerId, /^cus_[a-zA-Z0-9]+$/) ||
      !valid(evidence.purchaseId, /^(?:sub_|cs_|pi_)[a-zA-Z0-9]+$/) ||
      !valid(evidence.priceId, /^price_[a-zA-Z0-9]+$/) ||
      !valid(binding.userId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i))
    return block("invalid_evidence_identifiers");
  if (evidence.accountId !== binding.accountId ||
      evidence.customerId !== binding.customerId ||
      binding.verificationSource !== "stripe_test_api_independent_lookup")
    return block("customer_account_binding_mismatch");
  if (plan.enabled !== false || plan.adultAccess !== false ||
      !valid(plan.stripePriceId, /^price_[a-zA-Z0-9]+$/))
    return block("general_plan_unconfigured_or_enabled");
  if (evidence.priceId !== plan.stripePriceId ||
      evidence.currency !== "aud" ||
      !Number.isSafeInteger(evidence.unitAmount) ||
      evidence.unitAmount !== plan.amount)
    return block("price_mismatch");
  if (!["general_pass_3d", "general_premium_monthly",
         "general_premium_annual"].includes(plan.id))
    return block("unknown_plan");
  if (evidence.refundOrDispute !== false)
    return block("refund_or_dispute");
  if (![evidence.periodStartMs, evidence.periodEndMs].every(Number.isSafeInteger) ||
      evidence.periodStartMs > nowMs ||
      evidence.periodEndMs <= nowMs)
    return block("invalid_or_expired_period");

  if (plan.id === "general_pass_3d") {
    if (plan.billing !== "one_time" ||
        !["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(evidence.eventType) ||
        evidence.paymentStatus !== "paid" ||
        evidence.periodEndMs - evidence.periodStartMs !== 3 * 24 * 60 * 60 * 1000)
      return block("invalid_three_day_pass");
  } else if (plan.billing !== "recurring" ||
             !["invoice.paid", "customer.subscription.updated"].includes(evidence.eventType) ||
             evidence.subscriptionStatus !== "active" ||
             evidence.paymentStatus !== "paid") {
    return block("invalid_recurring_subscription");
  }

  return {
    result: "eligible_for_restricted_test_writer",
    planId: plan.id, userId: binding.userId,
    accountId: binding.accountId, customerId: binding.customerId,
    eventId: evidence.eventId, purchaseId: evidence.purchaseId,
    financialStatus: plan.id === "general_pass_3d" ? "paid" : "active",
    periodStartMs: evidence.periodStartMs,
    periodEndMs: evidence.periodEndMs,
    grantAccess: false, acknowledge: false,
  };
}
