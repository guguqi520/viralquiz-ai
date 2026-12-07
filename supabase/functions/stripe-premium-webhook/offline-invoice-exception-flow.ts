// Stage 48: dependency-injected, OFFLINE TEST-ONLY invoice exception flow.
// This file MUST NOT be imported from the production webhook entrypoint.
// The verifier is supplied by tests; this code does NOT implement Stripe
// signature verification and must never be used to authenticate live events.
// Production must use stripe.webhooks.constructEventAsync on the raw body.
import {
  attestTestInvoiceException,
  type VerifiedInvoiceException,
} from "./invoice-exception-attestation.ts";

type EventShape = Parameters<typeof attestTestInvoiceException>[0];
type InvoiceShape = Parameters<typeof attestTestInvoiceException>[1];
type SubscriptionShape = Parameters<typeof attestTestInvoiceException>[2];
type PersistenceResult = "recorded_pending_review" | "duplicate_pending_review";

export type OfflineInvoiceDeps = {
  // TEST-ONLY injected verifier: actual Stripe signature verification is not
  // proven by these tests. Must throw on bad/untrusted input.
  verifySignedPayload: (raw: string, signature: string) => Promise<EventShape>;
  getFreshInvoice: (invoiceId: string) => Promise<InvoiceShape>;
  getFreshSubscription: (subscriptionId: string) => Promise<SubscriptionShape>;
  recordPendingReview: (decision: VerifiedInvoiceException) =>
    Promise<PersistenceResult>;
  approvedTestPrice: string;
};
export type OfflineReceipt = {
  status: 200 | 400 | 503;
  outcome: "recorded_pending_review" | "duplicate_pending_review" |
    "invalid_signature_or_request" | "not_recorded";
  grantsAccess: false;
};
function refId(value: unknown, prefix: string): string | null {
  const v = typeof value === "string" ? value :
    value && typeof value === "object" && "id" in value
      ? (value as {id?: unknown}).id : null;
  return typeof v === "string" &&
      new RegExp("^" + prefix + "_[A-Za-z0-9]+$").test(v)
    ? v : null;
}
export async function exerciseOfflineInvoiceException(
  raw: string,
  signature: string,
  deps: OfflineInvoiceDeps,
): Promise<OfflineReceipt> {
  let event: EventShape;
  // Strict upper bounds mirror the deployed Webhook's raw payload limit.
  if (new TextEncoder().encode(raw).length > 262144 ||
      !raw || !signature) {
    return {status:400,outcome:"invalid_signature_or_request",grantsAccess:false};
  }
  try {
    event = await deps.verifySignedPayload(raw, signature);
  } catch {
    return {status:400,outcome:"invalid_signature_or_request",grantsAccess:false};
  }
  try {
    if (event.livemode ||
        event.data?.object?.object !== "invoice" ||
        !["invoice.payment_failed","invoice.finalization_failed",
          "invoice.marked_uncollectible","invoice.voided"].includes(event.type)) {
      throw Error("Unsupported signed TEST event");
    }
    const eventInvoiceId = refId(event.data.object.id, "in");
    if (!eventInvoiceId) throw Error("Invalid signed invoice ID");
    const invoice = await deps.getFreshInvoice(eventInvoiceId);
    const modern = refId(invoice.parent?.subscription_details?.subscription, "sub");
    const legacy = refId(invoice.subscription, "sub");
    if (modern && legacy && modern !== legacy) {
      throw Error("Conflicting fresh subscription IDs");
    }
    const subId = modern ?? legacy;
    if (!subId) throw Error("No subscription reference");
    const subscription = await deps.getFreshSubscription(subId);
    const candidate = attestTestInvoiceException(
      event,invoice,subscription,deps.approvedTestPrice,
    );
    if (candidate.pendingReviewOnly !== true) {
      throw Error("No durable-review-only decision");
    }
    const persisted = await deps.recordPendingReview(candidate);
    if (persisted !== "recorded_pending_review" &&
        persisted !== "duplicate_pending_review") {
      throw Error("Event not persisted in a restricted ledger");
    }
    return {status:200,outcome:persisted,grantsAccess:false};
  } catch {
    // Mock test contract: 503 leaves retries possible. In the real service,
    // the HTTP status must be decided only after an atomic DB writer succeeds.
    return {status:503,outcome:"not_recorded",grantsAccess:false};
  }
}
