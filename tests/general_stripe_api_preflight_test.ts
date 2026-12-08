import {
  inspectThreeDayPassCheckout,
  type CheckoutSnapshot, type CheckoutLine,
  type IntentSnapshot, type ChargeSnapshot, type TestStripeReadGateway,
} from "../supabase/functions/general-billing-test-webhook/test-stripe-api-preflight.ts";

const customer = "cus_TESTCHECKOUT", price = "price_TESTPASS";
const sessionId = "cs_test_TESTSESSION";
const session: CheckoutSnapshot = {
  id: sessionId, livemode: false, mode: "payment",
  customer, payment_intent: "pi_TESTINTENT",
  payment_status: "paid", currency: "aud", amount_total: 299,
};
const line: CheckoutLine = {
  priceId: price, currency: "aud", unitAmount: 299, quantity: 1,
};
const intent: IntentSnapshot = {
  id: "pi_TESTINTENT", livemode: false, status: "succeeded",
  customer, amount_received: 299, currency: "aud", latest_charge: "ch_TESTCHARGE",
};
const charge: ChargeSnapshot = {
  id: "ch_TESTCHARGE", livemode: false, status: "succeeded",
  paid: true, refunded: false, disputed: false,
  amount: 299, amount_refunded: 0, currency: "aud",
  payment_intent: "pi_TESTINTENT",
};
function gateway(patch: {
  session?: Partial<CheckoutSnapshot>; lines?: CheckoutLine[];
  intent?: Partial<IntentSnapshot>; charge?: Partial<ChargeSnapshot>;
  fail?: string;
} = {}): TestStripeReadGateway {
  return {
    async checkoutSession() {
      if (patch.fail === "session") throw Error("Stripe unavailable");
      return { ...session, ...patch.session };
    },
    async checkoutLines() {
      if (patch.fail === "lines") throw Error("Stripe unavailable");
      return patch.lines ?? [line];
    },
    async paymentIntent() {
      if (patch.fail === "intent") throw Error("Stripe unavailable");
      return { ...intent, ...patch.intent };
    },
    async charge() {
      if (patch.fail === "charge") throw Error("Stripe unavailable");
      return { ...charge, ...patch.charge };
    },
  };
}
const check = (condition: unknown, label: string) => {
  if (!condition) throw Error(label);
};
async function rejected(patch: Parameters<typeof gateway>[0], label: string) {
  const r = await inspectThreeDayPassCheckout(gateway(patch), sessionId, customer, price);
  check(r.status === "blocked" && r.acknowledged === false &&
    r.entitlementGranted === false, label);
}
Deno.test("reads TEST checkout, intent and charge but never grants or acknowledges", async () => {
  const r = await inspectThreeDayPassCheckout(gateway(), sessionId, customer, price);
  check(r.status === "test_payment_read_only_matched", "expected a read-only match");
  check(r.acknowledged === false && r.entitlementGranted === false, "forbidden grant or ack");
});
Deno.test("rejects tampered expected identifiers before any API evidence", async () => {
  for (const [sess, cust, p] of [
    ["cs_live_OOPS", customer, price],
    [sessionId, "cus_!bad", price],
    [sessionId, customer, ""],
  ]) {
    const r = await inspectThreeDayPassCheckout(gateway(), sess, cust, p);
    check(r.status === "blocked" && r.acknowledged === false, "invalid identifier allowed");
  }
});
Deno.test("rejects wrong session, customer, mode, total or payment status", async () => {
  for (const patch of [
    { id: "cs_test_OTHER" }, { livemode: true }, { mode: "subscription" },
    { customer: "cus_DIFFERENT" }, { payment_status: "unpaid" },
    { amount_total: 999 }, { currency: "usd" }, { payment_intent: null },
  ]) await rejected({ session: patch }, JSON.stringify(patch));
});
Deno.test("rejects extra or mismatched checkout line items", async () => {
  for (const lines of [
    [], [line, line], [{ ...line, quantity: 2 }],
    [{ ...line, unitAmount: 999 }], [{ ...line, priceId: "price_OTHER" }],
    [{ ...line, currency: "usd" }],
  ]) await rejected({ lines }, JSON.stringify(lines));
});
Deno.test("rejects unpaid, wrong customer or live payment intent", async () => {
  for (const patch of [
    { livemode: true }, { customer: "cus_WRONG" },
    { status: "requires_payment_method" }, { amount_received: 0 },
    { latest_charge: null }, { currency: "usd" },
  ]) await rejected({ intent: patch }, JSON.stringify(patch));
});
Deno.test("rejects refunded, disputed, partial or unrelated charge", async () => {
  for (const patch of [
    { livemode: true }, { paid: false }, { disputed: true },
    { refunded: true }, { amount_refunded: 50 },
    { status: "failed" }, { payment_intent: "pi_OTHER" },
    { amount: 0 }, { currency: "usd" },
  ]) await rejected({ charge: patch }, JSON.stringify(patch));
});
Deno.test("each Stripe API failure fails closed", async () => {
  for (const fail of ["session","lines","intent","charge"]) {
    const r = await inspectThreeDayPassCheckout(gateway({fail}),sessionId,customer,price);
    check(r.status==="blocked"&&r.acknowledged===false,fail);
  }
});
