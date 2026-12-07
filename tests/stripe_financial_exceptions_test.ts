// Stage 42: pure financial-exception regression matrix.
// Offline: no Stripe API, database, webhook delivery or membership grants.
import { classifyFinancialException } from
  "../supabase/functions/stripe-premium-webhook/financial-exceptions.ts";
import { classifyVerifiedEvent, subscriptionEligibility } from
  "../supabase/functions/stripe-premium-webhook/reconcile.ts";

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}

Deno.test("every test financial exception requires durable review, never grants", () => {
  const exceptionEvents = [
    "invoice.payment_failed", "invoice.finalization_failed",
    "invoice.marked_uncollectible", "invoice.voided",
    "charge.refunded", "refund.created", "refund.updated",
    "charge.dispute.created", "charge.dispute.updated",
    "charge.dispute.closed",
  ];
  for (const eventType of exceptionEvents) {
    const decision = classifyFinancialException(eventType, false);
    check(decision.kind !== "not_financial_exception", eventType + " missed");
    check(decision.needsFreshStripeState, eventType + " not refreshed");
    check(decision.needsHumanReview, eventType + " not reviewed");
    check(decision.requiresDurableReceiptBeforeAck, eventType + " not persisted");
    check(!decision.mayAcknowledgeAsProcessed, eventType + " acknowledged");
    check(!decision.mayGrantPremium && !decision.mayChangeMembership,
      eventType + " changed access");
    const classified = classifyVerifiedEvent({
      type: eventType, livemode: false, data: { object: {} },
    }, false);
    check(classified.mayGrantAccess === false, eventType + " granted via routing");
  }
});

Deno.test("live financial exceptions must never be auto-acknowledged", () => {
  const result = classifyFinancialException("invoice.payment_failed", true);
  check(result.needsHumanReview && !result.mayAcknowledgeAsProcessed,
    "LIVE financial exception handled by TEST policy");
});

Deno.test("unknown events do not imply a financial exception or access", () => {
  const result = classifyFinancialException("payment_intent.succeeded", false);
  check(result.kind === "not_financial_exception", "Unrelated event claimed");
  check(!result.mayGrantPremium && !result.mayChangeMembership, "Access modified");
});

Deno.test("canceled, unpaid, and expired billing never imply course access", () => {
  const now = 1800000000;
  const base = {
    livemode: false, status: "active" as const, customer: "cus_Stage42Synthetic",
    items: { data: [{
      current_period_end: now + 1000,
      price: { id: "price_Stage42Synthetic", currency: "aud",
        unit_amount: 999, recurring: { interval: "month", interval_count: 1 } },
    }] },
  };
  for (const status of [
    "past_due", "unpaid", "canceled", "incomplete", "incomplete_expired",
    "paused", "trialing",
  ] as const) {
    const response = subscriptionEligibility({ ...base, status },
      false, "price_Stage42Synthetic", "cus_Stage42Synthetic", now);
    check(!response.billable, status + " improperly billable");
  }
  const expired = structuredClone(base);
  expired.items.data[0].current_period_end = now - 1;
  check(!subscriptionEligibility(expired, false, "price_Stage42Synthetic",
    "cus_Stage42Synthetic", now).billable, "Expired billing accepted");
});
