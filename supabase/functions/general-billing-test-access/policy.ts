/**
 * Validate private general-only Stripe TEST membership-preview RPC output.
 * This is never an authorization token, access entitlement or real charge.
 * Misconfigured database output, expired periods or adult flags fail closed.
 */
export interface PrivateTestPreview {
  environment?:unknown;
  billing_test_candidate?:unknown;
  plan_id?:unknown;
  expires_at?:unknown;
  membership_access_allowed?:unknown;
  adult_access_allowed?:unknown;
  release_enabled?:unknown;
  paid_receipt_source?:unknown;
}
export interface TestPreviewResult {
  billingTestCandidate:boolean;
  planId:"general_pass_3d"|"general_premium_monthly"|"general_premium_annual"|null;
  expiresAt:string|null;
  entitlementGranted:false;
  adultAccess:false;
  mode:"stripe_test";
}
const blocked=():TestPreviewResult=>({
  billingTestCandidate:false,planId:null,expiresAt:null,
  entitlementGranted:false,adultAccess:false,mode:"stripe_test",
});
const PLANS=new Set(["general_pass_3d","general_premium_monthly",
                     "general_premium_annual"]);
export function safeTestEntitlementPreview(
  raw:unknown,nowMs:number,
):TestPreviewResult {
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||
     !Number.isSafeInteger(nowMs))return blocked();
  const p=raw as PrivateTestPreview;
  if(p.environment!=="stripe_test"||
     p.release_enabled!==false||
     p.membership_access_allowed!==false||
     p.adult_access_allowed!==false||
     p.paid_receipt_source!=="private_verified_test_ledger_only"||
     typeof p.billing_test_candidate!=="boolean")return blocked();

  if(p.billing_test_candidate===false){
    if(p.plan_id!==null||p.expires_at!==null)return blocked();
    return blocked();
  }
  if(typeof p.plan_id!=="string"||!PLANS.has(p.plan_id)||
     typeof p.expires_at!=="string")return blocked();
  const expiry=Date.parse(p.expires_at);
  if(!Number.isFinite(expiry)||expiry<=nowMs)return blocked();
  return {
    billingTestCandidate:true,
    planId:p.plan_id as Exclude<TestPreviewResult["planId"],null>,
    expiresAt:new Date(expiry).toISOString(),
    entitlementGranted:false,adultAccess:false,mode:"stripe_test",
  };
}
