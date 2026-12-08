/**
 * Verify independent GENERAL TEST product/price ownership before any new
 * Stripe price can be assigned to ordinary paid plans.
 *
 * Pure read-only evidence check: NEVER creates products, prices, sessions,
 * payment events, receipts or access. Do not trust browser-supplied snapshots.
 */
export type GeneralPlan = "general_pass_3d" | "general_premium_monthly" | "general_premium_annual";
export interface StripeProductEvidence {
  id: string;
  livemode: boolean;
  active: boolean;
  name: string;
  metadata: Record<string, string>;
}
export interface StripePriceEvidence {
  id: string;
  livemode: boolean;
  active: boolean;
  productId: string;
  currency: string;
  unitAmount: number | null;
  type: string;
  recurring: null | { interval: string; intervalCount: number };
  taxBehavior: string;
}
export interface CatalogDecision {
  eligibleForTestMapping: boolean;
  planId: GeneralPlan;
  reason: string;
  grantsEntitlement: false;
  enablesCheckout: false;
}
const RULES: Record<GeneralPlan, { amount: number; type: string; interval: string | null }> = {
  general_pass_3d: { amount: 299, type: "one_time", interval: null },
  general_premium_monthly: { amount: 999, type: "recurring", interval: "month" },
  general_premium_annual: { amount: 7999, type: "recurring", interval: "year" },
};
function reject(planId: GeneralPlan, reason: string): CatalogDecision {
  return { eligibleForTestMapping: false, planId, reason,
    grantsEntitlement: false, enablesCheckout: false };
}
export function verifyGeneralTestCatalogItem(
  planId: GeneralPlan,
  product: StripeProductEvidence,
  price: StripePriceEvidence,
): CatalogDecision {
  const expected = RULES[planId];
  if (!expected || !product || !price) return reject(planId, "missing_catalog_evidence");
  if (!/^prod_[a-zA-Z0-9]+$/.test(product.id) ||
      !/^price_[a-zA-Z0-9]+$/.test(price.id) ||
      product.livemode !== false || price.livemode !== false)
    return reject(planId, "invalid_or_live_catalog_identity");
  if (!product.active || !price.active || price.productId !== product.id)
    return reject(planId, "inactive_or_mismatched_catalog");
  // Explicit, fresh metadata is required. Historical "Premium TEST" products
  // without a verified general-only scope MUST NOT be silently re-used.
  const m = product.metadata;
  if (m?.viralquiz_product_scope !== "general_audience_only" ||
      m?.viralquiz_plan_id !== planId ||
      m?.adult_access !== "false" ||
      m?.catalog_version !== "general_v1" ||
      /adult|18\+|sexual|intimate/i.test(product.name))
    return reject(planId, "general_product_ownership_not_verified");
  if (price.currency !== "aud" || price.unitAmount !== expected.amount ||
      price.type !== expected.type)
    return reject(planId, "amount_currency_or_type_mismatch");
  if (expected.interval === null) {
    if (price.recurring !== null) return reject(planId, "three_day_pass_must_not_renew");
  } else if (!price.recurring ||
             price.recurring.interval !== expected.interval ||
             price.recurring.intervalCount !== 1) {
    return reject(planId, "recurring_interval_mismatch");
  }
  // No tax treatment is assumed: a Stripe account tax settings review is
  // required before final price creation or any customer-facing offer.
  if (!["inclusive", "exclusive"].includes(price.taxBehavior))
    return reject(planId, "tax_behavior_not_reviewed");
  return { eligibleForTestMapping: true, planId, reason: "catalog_test_scope_verified",
    grantsEntitlement: false, enablesCheckout: false };
}
