/**
 * Read-only Stripe TEST payment-mode Checkout inspection.
 * A Stripe-signed event is the trigger, NOT the evidence of payment.
 * Stripe API observations are still only diagnostics until a trusted
 * Supabase customer binding + durable ledger receipt exist.
 * This module NEVER writes, acknowledges webhooks or grants access.
 */
export interface CheckoutSnapshot {
  id: string;
  livemode: boolean;
  mode: string;
  customer: string | null;
  payment_intent: string | null;
  payment_status: string;
  currency: string | null;
  amount_total: number | null;
}
export interface CheckoutLine {
  priceId: string | null;
  currency: string | null;
  unitAmount: number | null;
  quantity: number | null;
}
export interface IntentSnapshot {
  id: string;
  livemode: boolean;
  status: string;
  customer: string | null;
  amount_received: number;
  currency: string;
  latest_charge: string | null;
}
export interface ChargeSnapshot {
  id: string;
  livemode: boolean;
  paid: boolean;
  status: string;
  refunded: boolean;
  disputed: boolean;
  amount: number;
  amount_refunded: number;
  currency: string;
  payment_intent: string | null;
}

export interface TestStripeReadGateway {
  checkoutSession(id: string): Promise<CheckoutSnapshot>;
  checkoutLines(id: string): Promise<CheckoutLine[]>;
  paymentIntent(id: string): Promise<IntentSnapshot>;
  charge(id: string): Promise<ChargeSnapshot>;
}

export type Diagnostic =
  | { status: "blocked"; reason: string; acknowledged: false; entitlementGranted: false }
  | { status: "test_payment_read_only_matched"; acknowledged: false;
      entitlementGranted: false; sessionId: string; customerId: string;
      chargeId: string; plan: "general_pass_3d" };

const deny = (reason: string): Diagnostic =>
  ({ status: "blocked", reason, acknowledged: false, entitlementGranted: false });
const isId = (value: unknown, prefix: string) =>
  typeof value === "string" && new RegExp("^" + prefix + "[a-zA-Z0-9]+$").test(value);

/** Expected price is set by the server, never accepted from client JSON. */
export async function inspectThreeDayPassCheckout(
  gateway: TestStripeReadGateway,
  sessionId: string,
  expectedCustomer: string,
  expectedPriceId: string,
): Promise<Diagnostic> {
  if (!isId(sessionId, "cs_test_") ||
      !isId(expectedCustomer, "cus_") ||
      !isId(expectedPriceId, "price_")) return deny("invalid_trusted_input");
  try {
    const session = await gateway.checkoutSession(sessionId);
    if (session.id !== sessionId || session.livemode !== false ||
        session.mode !== "payment" || session.payment_status !== "paid" ||
        session.customer !== expectedCustomer ||
        session.currency !== "aud" || session.amount_total !== 299 ||
        !isId(session.payment_intent, "pi_"))
      return deny("checkout_mismatch");
    const lines = await gateway.checkoutLines(sessionId);
    if (lines.length !== 1 || lines[0].priceId !== expectedPriceId ||
        lines[0].currency !== "aud" || lines[0].unitAmount !== 299 ||
        lines[0].quantity !== 1)
      return deny("line_item_mismatch");
    const intent = await gateway.paymentIntent(session.payment_intent!);
    if (intent.id !== session.payment_intent || intent.livemode !== false ||
        intent.customer !== expectedCustomer || intent.status !== "succeeded" ||
        intent.currency !== "aud" || intent.amount_received !== 299 ||
        !isId(intent.latest_charge, "ch_"))
      return deny("payment_intent_mismatch");
    const charge = await gateway.charge(intent.latest_charge!);
    if (charge.id !== intent.latest_charge || charge.livemode !== false ||
        charge.paid !== true || charge.status !== "succeeded" ||
        charge.refunded !== false || charge.disputed !== false ||
        charge.amount_refunded !== 0 || charge.amount !== 299 ||
        charge.currency !== "aud" || charge.payment_intent !== intent.id)
      return deny("charge_or_refund_mismatch");
    return { status: "test_payment_read_only_matched", acknowledged: false,
      entitlementGranted: false, sessionId, customerId: expectedCustomer,
      chargeId: charge.id, plan: "general_pass_3d" };
  } catch {
    // API failures are retryable, never interpreted as a purchase.
    return deny("stripe_api_unavailable");
  }
}
