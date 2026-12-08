// Executable regression tests for the actual Stripe subscription classifier.
// Pure synthetic fixtures only: no Stripe keys, API calls, Supabase or payments.
import {
  classifyVerifiedEvent,
  subscriptionEligibility,
} from "../supabase/functions/stripe-premium-webhook/reconcile.ts";

const PRICE = "price_1Ujr3R6Y3OnFo1tHArDBJBKA";
const CUSTOMER = "cus_Synthetic123";
const SUB = "sub_Synthetic123";
const now = 1800000000;

function assert(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Error(reason);
}
function mockSubscription(overrides: Record<string, unknown> = {}) {
  return {
    livemode: true,
    status: "active" as const,
    customer: CUSTOMER,
    items: {
      data: [{
        current_period_end: now + 2592000,
        price: {
          id: PRICE, currency: "aud", unit_amount: 999,
          recurring: { interval: "month", interval_count: 1 },
        },
      }],
    },
    ...overrides,
  };
}
function eligible(snapshot: ReturnType<typeof mockSubscription>) {
  return subscriptionEligibility(snapshot, true, PRICE, CUSTOMER, now);
}
function event(type: string, object: Record<string, unknown> = { id: SUB }, live = true) {
  return { type, data: { object }, livemode: live };
}

Deno.test("accept only matching, active, unexpired Stripe-only subscription", () => {
  const result = eligible(mockSubscription());
  assert(result.billable, result.reason);
  // This is only a billing assessment; it cannot grant membership.
  const classified = classifyVerifiedEvent(event("customer.subscription.updated"), true);
  assert(classified.mayGrantAccess === false, "Webhook unexpectedly granted access");
  assert(classified.requiresFreshStripeFetch, "Must re-fetch current Stripe state");
});

Deno.test("invalid trusted clock never passes Stripe-only billing assessment", () => {
  const current = mockSubscription();
  for (const badNow of [NaN, Infinity, -Infinity, -1, 0, now + 0.5,
                        Number.MAX_SAFE_INTEGER + 1]) {
    const decision = subscriptionEligibility(
      current, true, PRICE, CUSTOMER, badNow);
    assert(decision.billable === false, "Invalid clock accepted: " + String(badNow));
  }
  const valid = subscriptionEligibility(current, true, PRICE, CUSTOMER, now);
  assert(valid.billable, "Valid synthetic clock rejected");
});

Deno.test("deny expired subscription period", () => {
  const snapshot = mockSubscription();
  snapshot.items.data[0].current_period_end = now - 1;
  assert(!eligible(snapshot).billable, "Expired billing period accepted");
});

Deno.test("deny every inactive or disputed subscription state", () => {
  for (const status of [
    "trialing", "past_due", "unpaid", "canceled", "incomplete",
    "incomplete_expired", "paused",
  ] as const) {
    assert(!eligible(mockSubscription({ status })).billable,
      "Accepted non-active state: " + status);
  }
});

Deno.test("deny missing or malformed Stripe IDs and invalid mode before billing", () => {
  const current = mockSubscription();
  const invalid = [undefined, null, "", "cus_", "user123", "cus_bad-value"];
  for (const bad of invalid) {
    const missingCustomer = subscriptionEligibility(
      {...current, customer: bad} as typeof current, true, PRICE,
      bad as string, now);
    assert(!missingCustomer.billable, "Both missing customers matched");
    const malformedTrustedCustomer = subscriptionEligibility(
      current, true, PRICE, bad as string, now);
    assert(!malformedTrustedCustomer.billable, "Invalid trusted customer accepted");
    const missingPrice = mockSubscription();
    missingPrice.items.data[0].price.id = bad as string;
    const priceCheck = subscriptionEligibility(
      missingPrice, true, bad as string, CUSTOMER, now);
    assert(!priceCheck.billable, "Both missing or invalid prices matched");
  }
  for (const bad of [undefined, null, "true", 1]) {
    const result = subscriptionEligibility(
      current, bad as unknown as boolean, PRICE, CUSTOMER, now);
    assert(!result.billable, "Invalid Stripe expected mode accepted");
  }
});

Deno.test("deny wrong customer and wrong Stripe mode", () => {
  assert(!eligible(mockSubscription({ customer: "cus_Other123" })).billable,
    "Accepted another customer's subscription");
  assert(!eligible(mockSubscription({ livemode: false })).billable,
    "Accepted test subscription as live");
});

Deno.test("deny wrong price, amount, currency, interval and item count", () => {
  for (const change of [
    { id: "price_Other123" },
    { currency: "usd" },
    { unit_amount: 1000 },
    { recurring: { interval: "year", interval_count: 1 } },
    { recurring: { interval: "month", interval_count: 2 } },
  ]) {
    const snapshot = mockSubscription();
    snapshot.items.data[0].price = { ...snapshot.items.data[0].price, ...change };
    assert(!eligible(snapshot).billable, "Wrong subscription price accepted");
  }
  const snapshot = mockSubscription();
  snapshot.items.data.push(structuredClone(snapshot.items.data[0]));
  assert(!eligible(snapshot).billable, "Multiple subscription items accepted");
});

Deno.test("event routing requires fresh lookup and never grants access", () => {
  const types = [
    "customer.subscription.created", "customer.subscription.updated",
    "customer.subscription.deleted", "customer.subscription.paused",
    "customer.subscription.resumed",
    "invoice.paid", "invoice.payment_failed",
    "charge.refunded", "charge.dispute.created",
  ];
  for (const type of types) {
    const result = classifyVerifiedEvent(event(type), true);
    assert(result.mayGrantAccess === false, "Access granted for " + type);
    assert(result.requiresFreshStripeFetch === true,
      "Missing re-fetch requirement for " + type);
  }
});

Deno.test("new and legacy invoice subscription references are classified", () => {
  const modern = classifyVerifiedEvent(event("invoice.paid", {
    parent: { subscription_details: { subscription: SUB } },
  }), true);
  assert(modern.subscriptionId === SUB, "Modern invoice subscription ID missing");
  const legacy = classifyVerifiedEvent(event("invoice.paid", { subscription: SUB }), true);
  assert(legacy.subscriptionId === SUB, "Legacy invoice subscription ID missing");
});

Deno.test("conflicting modern and legacy invoice references never select a subscription", () => {
  const conflicting = classifyVerifiedEvent(event("invoice.payment_failed", {
    parent: { subscription_details: { subscription: "sub_Modern123" } },
    subscription: "sub_Legacy123",
  }), true);
  assert(conflicting.type === "payment_review", "Financial review was skipped");
  assert(conflicting.subscriptionId === null, "Conflicting webhook ID was trusted");
  assert(conflicting.requiresFreshStripeFetch, "Fresh invoice verification was bypassed");
  assert(conflicting.mayGrantAccess === false, "Conflicting invoice granted access");

  const matching = classifyVerifiedEvent(event("invoice.payment_failed", {
    parent: { subscription_details: { subscription: SUB } },
    subscription: { id: SUB },
  }), true);
  assert(matching.subscriptionId === SUB, "Matching invoice references were lost");
});

Deno.test("reject other Stripe environment or malformed subscription ID", () => {
  const wrong = classifyVerifiedEvent(event("customer.subscription.updated",
    { id: SUB }, false), true);
  assert(wrong.type === "ignore", "Accepted test-mode event in live handler");
  const invalid = classifyVerifiedEvent(event("customer.subscription.updated",
    { id: "user-supplied-value" }), true);
  assert(invalid.type === "ignore", "Accepted malformed subscription ID");
});

Deno.test("ignore unrelated events and never treat them as grants", () => {
  const result = classifyVerifiedEvent(event("payment_intent.succeeded", {}), true);
  assert(result.type === "ignore", "Unexpected event was accepted");
  assert(!result.requiresFreshStripeFetch, "Ignored event must not fetch");
  assert(result.mayGrantAccess === false, "Unexpected event granted access");
});
