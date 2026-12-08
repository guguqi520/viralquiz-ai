import type Stripe from "npm:stripe@22.0.0";
import type { TestStripeReadGateway } from "./test-stripe-api-preflight.ts";

const id = (value: string | { id: string } | null | undefined) =>
  typeof value === "string" ? value :
  value && typeof value.id === "string" ? value.id : null;

/** Stripe client MUST be initialized with a TEST secret by the caller. */
export function makeStripeTestReadGateway(stripe: Stripe): TestStripeReadGateway {
  return {
    async checkoutSession(sessionId) {
      const s = await stripe.checkout.sessions.retrieve(sessionId);
      return { id: s.id, livemode: s.livemode, mode: s.mode,
        customer: id(s.customer), payment_intent: id(s.payment_intent),
        payment_status: s.payment_status, currency: s.currency,
        amount_total: s.amount_total };
    },
    async checkoutLines(sessionId) {
      // Reject paginated or complex carts: one pass, one exact price, one unit.
      const lines = await stripe.checkout.sessions.listLineItems(sessionId, { limit: 10 });
      if (lines.has_more) return [];
      return lines.data.map(line => ({
        priceId: line.price?.id ?? null,
        currency: line.currency,
        unitAmount: line.price?.unit_amount ?? null,
        quantity: line.quantity,
      }));
    },
    async paymentIntent(intentId) {
      const p = await stripe.paymentIntents.retrieve(intentId);
      return { id: p.id, livemode: p.livemode,
        status: p.status, customer: id(p.customer),
        amount_received: p.amount_received, currency: p.currency,
        latest_charge: id(p.latest_charge) };
    },
    async charge(chargeId) {
      const c = await stripe.charges.retrieve(chargeId);
      return { id: c.id, livemode: c.livemode, paid: c.paid, status: c.status,
        refunded: c.refunded, disputed: c.disputed, amount: c.amount,
        amount_refunded: c.amount_refunded, currency: c.currency,
        payment_intent: id(c.payment_intent) };
    },
  };
}
