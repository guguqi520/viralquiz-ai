// Stage 46 — TEST invoice exception ownership attestation, pure & offline-testable.
// CALL ONLY AFTER Stripe signature verification and fresh API retrieval.
// Never trust an embedded webhook customer/subscription/metadata/email as ownership.
// It does not acknowledge events, write to DB or grant membership access.
import { classifyFinancialException } from "./financial-exceptions.ts";

export type VerifiedInvoiceException = {
  eventId: string;
  eventType: string;
  eventCreatedAt: number;
  customerId: string;
  subscriptionId: string;
  // This is a DB review candidate, NOT a payment-state or entitlement verdict.
  pendingReviewOnly: true;
};

type Ref = string | { id?: unknown } | null | undefined;
function id(ref: Ref, prefix: string): string | null {
  const value = typeof ref === "string" ? ref :
    ref && typeof ref === "object" ? ref.id : null;
  return typeof value === "string" &&
      new RegExp("^" + prefix + "_[A-Za-z0-9]+$").test(value)
    ? value : null;
}
type InvoiceState = {
  id?: unknown;
  livemode?: unknown;
  customer?: unknown;
  billing_reason?: unknown;
  parent?: { subscription_details?: { subscription?: unknown } } | null;
  subscription?: unknown;
};
type SubscriptionState = {
  id?: unknown;
  livemode?: unknown;
  customer?: unknown;
  items?: { data?: Array<{ price?: {
    id?: unknown; currency?: unknown; unit_amount?: unknown;
    recurring?: { interval?: unknown; interval_count?: unknown } | null;
  } }> };
};

// Invoice payment failures may be associated with non-subscription invoices.
// This gate intentionally denies those, and denies refund/dispute events until
// their separate charge/payment-intent/invoice ownership chain is implemented.
export function attestTestInvoiceException(
  event: {
    id: string;
    type: string;
    created: number;
    livemode: boolean;
    data: { object: { id?: unknown; object?: unknown } };
  },
  freshInvoice: InvoiceState,
  freshSubscription: SubscriptionState,
  approvedPrice: string,
): VerifiedInvoiceException {
  const decision = classifyFinancialException(event.type, event.livemode);
  if (event.livemode || ![
    "invoice.payment_failed", "invoice.finalization_failed",
    "invoice.marked_uncollectible", "invoice.voided",
  ].includes(event.type) ||
      !decision.requiresDurableReceiptBeforeAck) {
    throw Error("Unsupported TEST invoice exception");
  }
  const eventInvoice = id(event.data?.object?.id as Ref, "in");
  if (event.data?.object?.object !== "invoice" || !eventInvoice ||
      !/^evt_[A-Za-z0-9]+$/.test(event.id) ||
      !Number.isSafeInteger(event.created) || event.created <= 0 ||
      !Number.isSafeInteger(event.created * 1000)) {
    throw Error("Invalid signed invoice event shape");
  }
  if (freshInvoice.livemode !== false ||
      id(freshInvoice.id as Ref, "in") !== eventInvoice) {
    throw Error("Fresh invoice does not match signed TEST event");
  }
  // A manual one-off invoice is not a Premium subscription renewal,
  // even if it references the same Customer or subscription. Require the
  // authoritative Stripe invoice's own subscription billing reason.
  if (!["subscription_create", "subscription_cycle",
        "subscription_update", "subscription_threshold"]
      .includes(String(freshInvoice.billing_reason ?? ""))) {
    throw Error("Invoice was not generated for a subscription billing reason");
  }
  const customer = id(freshInvoice.customer as Ref, "cus");
  const modernSub = id(
    freshInvoice.parent?.subscription_details?.subscription as Ref, "sub"
  );
  const legacySub = id(freshInvoice.subscription as Ref, "sub");
  // If both old/new fields are present, they must agree.
  if (modernSub && legacySub && modernSub !== legacySub) {
    throw Error("Conflicting subscription references");
  }
  const subscription = modernSub ?? legacySub;
  if (!customer || !subscription ||
      freshSubscription.livemode !== false ||
      id(freshSubscription.id as Ref, "sub") !== subscription ||
      id(freshSubscription.customer as Ref, "cus") !== customer) {
    throw Error("Invoice and subscription ownership mismatch");
  }
  const items = freshSubscription.items?.data;
  if (!Array.isArray(items) || items.length !== 1 ||
      !/^price_[A-Za-z0-9]+$/.test(approvedPrice)) {
    throw Error("Unexpected TEST subscription or price config");
  }
  const price = items[0]?.price;
  if (!price || price.id !== approvedPrice ||
      price.currency !== "aud" || price.unit_amount !== 999 ||
      price.recurring?.interval !== "month" ||
      price.recurring?.interval_count !== 1) {
    throw Error("Invoice is unrelated to approved TEST Premium price");
  }
  return {
    eventId: event.id, eventType: event.type,
    eventCreatedAt: event.created,
    customerId: customer, subscriptionId: subscription,
    pendingReviewOnly: true,
  };
}
