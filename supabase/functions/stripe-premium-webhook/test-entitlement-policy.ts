// ViralQuiz Premium: TEST-ONLY billing decision model.
// Pure and offline-testable. It does not read Stripe secrets, grant access,
// modify memberships, switch release flags, or publish question answers.
// Never use this Stripe-shadow-only assessment as a production entitlement.
export type TestSubscriptionStatus =
  "incomplete" | "incomplete_expired" | "trialing" | "active" |
  "past_due" | "canceled" | "unpaid" | "paused";

export type TestEntitlementInput = {
  customerMatched: boolean;
  modeIsTest: boolean;
  priceMatches: boolean;
  stripeStatus: TestSubscriptionStatus;
  periodEndSeconds: number | null;
  nowSeconds: number;
  refundPending: boolean;
  disputePending: boolean;
  ageIndependentlyVerified: boolean;
  courseReleaseEnabled: boolean;
};

export type TestEntitlementAssessment = {
  billingCurrentlyEligible: boolean;
  mayGrantPremium: false;
  mayReleasePrivateAnswers: false;
  reason: string;
};

export function assessTestBillingWithoutGrant(
  value: TestEntitlementInput,
): TestEntitlementAssessment {
  const deny = (reason: string): TestEntitlementAssessment => ({
    billingCurrentlyEligible: false,
    mayGrantPremium: false,
    mayReleasePrivateAnswers: false,
    reason,
  });
  if (!value.modeIsTest || !value.customerMatched || !value.priceMatches)
    return deny("Untrusted TEST customer, mode or price");
  if (value.stripeStatus !== "active")
    return deny("Subscription is not active");
  if (!Number.isSafeInteger(value.nowSeconds) ||
      !Number.isSafeInteger(value.periodEndSeconds) ||
      (value.periodEndSeconds as number) <= value.nowSeconds)
    return deny("Billing period is unavailable or expired");
  if (value.refundPending || value.disputePending)
    return deny("Financial incident requires reconciliation");
  // Stripe TEST billing eligibility alone is never age assurance or content
  // authorization. This always remains a no-grant assessment.
  return {
    billingCurrentlyEligible: true,
    mayGrantPremium: false,
    mayReleasePrivateAnswers: false,
    reason: value.ageIndependentlyVerified && value.courseReleaseEnabled
      ? "TEST billing appears current; real policy gateway still required"
      : "TEST billing appears current; age/release safeguards remain",
  };
}
