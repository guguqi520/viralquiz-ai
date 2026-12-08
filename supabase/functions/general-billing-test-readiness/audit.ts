/**
 * Audits exactly scoped ACTIVE Stripe TEST products/prices, not public Checkout.
 * This is a readiness diagnostic, not eligibility, Checkout or authorization.
 */
export interface CatalogPlan {
  plan_id: "general_pass_3d" | "general_premium_monthly" | "general_premium_annual";
  product_id: string;
  price_id: string;
  amount_minor: number;
  currency: "aud";
  billing: "one_time" | "recurring";
  interval?: "month" | "year";
  product_active: true;
  price_active: true;
  adult_access: false;
}
export interface ProductSnapshot {
  id: string; active: boolean; livemode: boolean; metadata: Record<string,string>;
}
export interface PriceSnapshot {
  id: string; product: string; active: boolean; livemode: boolean;
  currency: string; unit_amount: number | null; type: string;
  tax_behavior: string; recurring: null | { interval: string; interval_count: number };
  metadata: Record<string,string>;
}
export type AuditResult = { scopedTestCatalogValid: boolean; checkoutReady: false;
  membershipAccessGranted: false; reason: string; planId: CatalogPlan["plan_id"] };
const bad = (planId: CatalogPlan["plan_id"],reason:string):AuditResult => ({
  scopedTestCatalogValid:false, checkoutReady:false,membershipAccessGranted:false,reason,planId
});
export function auditGeneralTestPrice(
  plan: CatalogPlan, product: ProductSnapshot, price: PriceSnapshot,
): AuditResult {
  if (!plan || !product || !price || !/^prod_[A-Za-z0-9]+$/.test(plan.product_id) ||
      !/^price_[A-Za-z0-9]+$/.test(plan.price_id))
    return bad(plan.plan_id,"invalid_catalog");
  if (plan.product_active !== true || plan.price_active !== true ||
      plan.adult_access !== false || product.active !== true || price.active !== true ||
      product.livemode !== false || price.livemode !== false ||
      product.id !== plan.product_id || price.id !== plan.price_id ||
      price.product !== plan.product_id)
    return bad(plan.plan_id,"unexpected_test_product_state");
  if (product.metadata?.viralquiz_product_scope !== "general_audience_only" ||
      product.metadata?.viralquiz_plan_id !== plan.plan_id ||
      product.metadata?.adult_access !== "false" ||
      product.metadata?.catalog_version !== "general_v1" ||
      product.metadata?.billing_status !== "test_not_for_sale" ||
      price.metadata?.viralquiz_plan_id !== plan.plan_id ||
      price.metadata?.adult_access !== "false" ||
      price.metadata?.billing_status !== "test_not_for_sale")
    return bad(plan.plan_id,"missing_or_inconsistent_scope");
  if (price.currency !== "aud" || price.unit_amount !== plan.amount_minor ||
      plan.currency !== "aud" || price.type !== plan.billing ||
      price.tax_behavior !== "unspecified")
    return bad(plan.plan_id,"price_or_tax_state_changed");
  if (plan.billing === "one_time") {
    if (plan.plan_id !== "general_pass_3d" || plan.amount_minor !== 299 ||
        price.recurring !== null) return bad(plan.plan_id,"invalid_three_day_pass");
  } else {
    const interval = plan.plan_id === "general_premium_monthly" ? "month" :
      plan.plan_id === "general_premium_annual" ? "year" : null;
    const expectedAmount = interval === "month" ? 999 : 7999;
    if (!interval || plan.interval !== interval ||
        price.recurring?.interval !== interval ||
        price.recurring?.interval_count !== 1 ||
        plan.amount_minor !== expectedAmount)
      return bad(plan.plan_id,"recurring_price_invalid");
  }
  return {scopedTestCatalogValid:true,checkoutReady:false,
    membershipAccessGranted:false,reason:"active_private_test_catalog_verified",planId:plan.plan_id};
}
