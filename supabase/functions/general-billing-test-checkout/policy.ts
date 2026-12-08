/**
 * Pure, offline policy for opening a one-time Stripe TEST Checkout.
 * Calling code must provide independently retrieved TEST Stripe objects.
 * This module never charges, writes a receipt or grants access.
 */
export type PlanId = "general_pass_3d" | "general_premium_monthly" |
  "general_premium_annual";
export type CheckoutMode = "payment" | "subscription";
export interface TestPlan {
  plan_id: PlanId; product_id: string; price_id: string;
  amount_minor: number; currency: string;
  billing: string; interval?: string; adult_access: false;
}
export interface ProductView {
  id: string; active: boolean; livemode: boolean;
  metadata: Record<string,string>;
}
export interface PriceView {
  id: string; active: boolean; livemode: boolean;
  product_id: string; currency: string; unit_amount: number|null;
  type: string; tax_behavior: string;
  recurring: null|{interval:string;interval_count:number};
  metadata: Record<string,string>;
}
export interface CustomerView {
  id: string; livemode: boolean; deleted: boolean;
  metadata: Record<string,string>;
}
export type TestCheckoutDecision = {
  allowed: boolean; mode: CheckoutMode|null; reason: string;
  grantsMembership: false; grantsAdultAccess: false;
};
const blocked=(reason:string):TestCheckoutDecision=>({
  allowed:false, mode:null, reason, grantsMembership:false, grantsAdultAccess:false
});
export function verifyTestCheckoutCatalog(
  plan: TestPlan|null,
  product: ProductView|null,price:PriceView|null,
):TestCheckoutDecision {
  if (!plan || !product || !price) return blocked("missing_stripe_evidence");
  if (![ "general_pass_3d", "general_premium_monthly",
         "general_premium_annual" ].includes(plan.plan_id))
    return blocked("unknown_general_plan");
  if (plan.adult_access!==false ||
      product.livemode!==false || price.livemode!==false ||
      product.active!==true || price.active!==true ||
      product.id!==plan.product_id || price.id!==plan.price_id ||
      price.product_id!==plan.product_id)
    return blocked("inactive_live_or_foreign_product");
  if (product.metadata?.viralquiz_product_scope!=="general_audience_only" ||
      product.metadata?.viralquiz_plan_id!==plan.plan_id ||
      product.metadata?.adult_access!=="false" ||
      product.metadata?.catalog_version!=="general_v1" ||
      price.metadata?.viralquiz_plan_id!==plan.plan_id ||
      price.metadata?.adult_access!=="false")
    return blocked("general_product_scope_invalid");
  if (price.currency!=="aud" || plan.currency!=="aud" ||
      price.unit_amount!==plan.amount_minor || price.type!==plan.billing ||
      price.tax_behavior!=="unspecified")
    return blocked("amount_type_or_tax_mismatch");
  if (plan.plan_id==="general_pass_3d") {
    if (plan.amount_minor!==299 || plan.billing!=="one_time" ||
        price.recurring!==null) return blocked("three_day_pass_mismatch");
  } else {
    const annual=plan.plan_id==="general_premium_annual";
    const amount=annual?7999:999,interval=annual?"year":"month";
    if (plan.amount_minor!==amount ||
        plan.billing!=="recurring" || plan.interval!==interval ||
        price.recurring?.interval!==interval ||
        price.recurring?.interval_count!==1)
      return blocked("subscription_interval_mismatch");
  }
  return {allowed:true,
    mode:plan.plan_id==="general_pass_3d"?"payment":"subscription",
    reason:"eligible_for_one_shot_test_checkout",
    grantsMembership:false,grantsAdultAccess:false};
}
export function verifyBoundTestCustomer(
  userId:string, expectedId:string, customer:CustomerView|null,
):boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId) &&
    /^cus_[A-Za-z0-9]+$/.test(expectedId) &&
    customer?.id===expectedId && customer.deleted===false &&
    customer.livemode===false &&
    customer.metadata?.viralquiz_user_id===userId &&
    customer.metadata?.viralquiz_scope==="general_audience_only" &&
    customer.metadata?.adult_access==="false" &&
    customer.metadata?.environment==="test";
}
export function noExistingTestPurchases(
  subscriptions:{data:readonly unknown[];has_more:boolean},
  sessions:{data:readonly unknown[];has_more:boolean}
):boolean {
  // Conservative ONE checkout total. No second checkout until reconciled.
  return Array.isArray(subscriptions?.data) &&
    Array.isArray(sessions?.data) &&
    subscriptions.has_more===false && sessions.has_more===false &&
    subscriptions.data.length===0 && sessions.data.length===0;
}
