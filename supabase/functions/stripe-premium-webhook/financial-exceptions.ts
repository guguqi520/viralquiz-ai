// ViralQuiz Premium stage 42 — PURE financial exception review policy.
// Does not call Stripe/DB, acknowledge a webhook, or grant/revoke membership.
// It MUST NOT be used as an alternative to a durable signed-event receiver.
export type FinancialExceptionKind =
  | "invoice_payment_failed"
  | "invoice_finalization_failed"
  | "invoice_uncollectible_or_void"
  | "refund"
  | "dispute"
  | "not_financial_exception";

export type FinancialExceptionDecision = {
  kind: FinancialExceptionKind;
  needsFreshStripeState: boolean;
  needsHumanReview: boolean;
  mayAcknowledgeAsProcessed: false;
  mayGrantPremium: false;
  mayChangeMembership: false;
  requiresDurableReceiptBeforeAck: boolean;
};

// Only the already signature-verified Stripe event type may enter here.
// Never infer financial state from email, metadata or snapshot success flags.
export function classifyFinancialException(
  eventType: string, livemode: boolean,
): FinancialExceptionDecision {
  const kind: FinancialExceptionKind =
    eventType === "invoice.payment_failed" ? "invoice_payment_failed"
    : eventType === "invoice.finalization_failed" ? "invoice_finalization_failed"
    : eventType === "invoice.marked_uncollectible" || eventType === "invoice.voided"
      ? "invoice_uncollectible_or_void"
    : ["charge.refunded", "refund.created", "refund.updated"].includes(eventType)
      ? "refund"
    : ["charge.dispute.created", "charge.dispute.updated",
       "charge.dispute.closed"].includes(eventType) ? "dispute"
    : "not_financial_exception";

  // Live-mode exceptions are never silently handled by TEST infrastructure.
  // Returning a decision does not authorize sending HTTP 200.
  const relevant = kind !== "not_financial_exception";
  return {
    kind,
    needsFreshStripeState: relevant,
    needsHumanReview: relevant || livemode,
    mayAcknowledgeAsProcessed: false,
    mayGrantPremium: false,
    mayChangeMembership: false,
    requiresDurableReceiptBeforeAck: relevant,
  };
}
