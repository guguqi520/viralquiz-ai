// General-audience-only Stripe webhook transport classification.
// This is diagnostic ONLY. Never use as a payment ownership proof or entitlement.
export type DiagnosticDecision = "test_billing_event_unprocessed" |
  "test_nonbilling_event_unprocessed" | "reject_live" | "reject_malformed";

const BILLING_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "invoice.paid",
  "invoice.payment_failed",
  "invoice.payment_succeeded",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "charge.refunded",
  "charge.dispute.created",
  "charge.dispute.closed"
]);

export function classifyVerifiedTestEvent(
  event: { id?: unknown; livemode?: unknown; type?: unknown; data?: unknown }
): DiagnosticDecision {
  if (typeof event.id !== "string" || !/^evt_[A-Za-z0-9]{8,}$/.test(event.id) ||
      typeof event.type !== "string" || event.type.length < 1 || event.type.length > 120 ||
      !event.data || typeof event.data !== "object") return "reject_malformed";
  if (event.livemode !== false) return "reject_live";
  return BILLING_EVENTS.has(event.type)
    ? "test_billing_event_unprocessed"
    : "test_nonbilling_event_unprocessed";
}
