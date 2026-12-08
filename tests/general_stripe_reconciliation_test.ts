import {
  assessGeneralStripeTestEvidence as assess,
  type GeneralPlan, type VerifiedBinding, type StripeTestEvidence,
} from "../supabase/functions/general-billing-test-webhook/reconciliation.ts";

const now = Date.parse("2026-12-08T10:00:00.000Z");
const start = now - 86400000;
const binding: VerifiedBinding = {
  userId: "d3e69f20-8c31-41e1-a671-3dfd379424f1",
  accountId: "acct_TEST1234", customerId: "cus_TEST1234", livemode: false,
  verificationSource: "stripe_test_api_independent_lookup",
};
const pass: GeneralPlan = {
  id: "general_pass_3d", currency: "aud", amount: 299,
  billing: "one_time", enabled: false, adultAccess: false, stripePriceId: "price_TEST299",
};
const monthly: GeneralPlan = {
  id: "general_premium_monthly", currency: "aud", amount: 999,
  billing: "recurring", enabled: false, adultAccess: false, stripePriceId: "price_TEST999",
};
const annual: GeneralPlan = {
  id: "general_premium_annual", currency: "aud", amount: 7999,
  billing: "recurring", enabled: false, adultAccess: false, stripePriceId: "price_TEST7999",
};
const base: StripeTestEvidence = {
  eventId: "evt_TEST12345678", eventLivemode: false,
  accountId: binding.accountId, customerId: binding.customerId,
  purchaseId: "cs_TEST001", priceId: pass.stripePriceId!,
  currency: "aud", unitAmount: 299,
  paymentStatus: "paid", periodStartMs: start, periodEndMs: start + 3 * 86400000,
  eventType: "checkout.session.completed",
  stripeResourceLivemode: false, refundOrDispute: false,
};
const assert = (condition: unknown, message: string) => {
  if (!condition) throw Error(message);
};
Deno.test("three-day TEST pass is only eligible for a restricted writer, never access", () => {
  const result = assess(base, binding, pass, now);
  assert(result.result === "eligible_for_restricted_test_writer", "three-day candidate");
  assert(result.grantAccess === false && result.acknowledge === false, "must not grant or acknowledge");
});
Deno.test("monthly and annual TEST paid active subscriptions remain non-granting", () => {
  for (const plan of [monthly, annual]) {
    const result = assess({
      ...base, purchaseId: "sub_TEST001", priceId: plan.stripePriceId!,
      unitAmount: plan.amount, eventType: "invoice.paid",
      subscriptionStatus: "active", periodEndMs: now + 20 * 86400000,
    }, binding, plan, now);
    assert(result.result === "eligible_for_restricted_test_writer", plan.id);
    assert(result.grantAccess === false && result.acknowledge === false, "no course unlock");
  }
});
Deno.test("cross-account, cross-customer, live, price and currency mismatch all rejected", () => {
  const bad: Partial<StripeTestEvidence>[] = [
    { eventLivemode: true }, { stripeResourceLivemode: true },
    { accountId: "acct_WRONG" }, { customerId: "cus_WRONG" },
    { priceId: "price_OTHER" }, { currency: "usd" }, { unitAmount: 999 },
    { refundOrDispute: true }, { periodEndMs: now },
    { periodStartMs: now + 1 }, { periodEndMs: start + 7 * 86400000 },
    { eventType: "customer.created" }, { paymentStatus: "unpaid" },
  ];
  for (const change of bad) {
    const result = assess({ ...base, ...change }, binding, pass, now);
    assert(result.result === "blocked", JSON.stringify(change));
    assert(result.grantAccess === false && result.acknowledge === false, "no bypass");
  }
});
Deno.test("reject missing binding, unknown/unconfigured plan and disabled ownership proof", () => {
  assert(assess(base, null, pass, now).result === "blocked", "no binding");
  assert(assess(base, binding, null, now).result === "blocked", "no plan");
  assert(assess(base, binding, {...pass, stripePriceId: null}, now).result === "blocked", "missing price mapping");
  assert(assess(base, binding, {...pass, enabled: true}, now).result === "blocked", "enabled plan");
  assert(assess(base, {...binding, verificationSource: "user_supplied" as never}, pass, now).result === "blocked", "user-supplied binding");
});
Deno.test("refunded, canceled or unverified recurring payment always rejected", () => {
  const recurring: StripeTestEvidence = {
    ...base, purchaseId: "sub_TEST001", priceId: monthly.stripePriceId!,
    unitAmount: 999, eventType: "invoice.paid",
    subscriptionStatus: "active", periodEndMs: now + 20*86400000,
  };
  for (const changes of [
    { paymentStatus: "past_due" }, { subscriptionStatus: "canceled" },
    { refundOrDispute: true }, { eventType: "customer.subscription.deleted" },
  ]) assert(assess({...recurring,...changes},binding,monthly,now).result==="blocked",JSON.stringify(changes));
});
