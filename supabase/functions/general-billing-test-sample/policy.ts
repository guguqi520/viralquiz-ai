/**
 * Pure decision policy for isolated, original general-audience TEST sample.
 * Never grant Premium course access or adult access. This output is not a
 * production entitlement; private billing evidence must be fetched server-side.
 */
import {safeTestEntitlementPreview} from "../general-billing-test-access/policy.ts";
export interface SampleDecision {
  sampleAvailable:boolean;
  planId:string|null;
  entitlementGranted:false;
  adultAccess:false;
  mode:"stripe_test";
}
const denied=():SampleDecision=>({
  sampleAvailable:false,planId:null,
  entitlementGranted:false,adultAccess:false,mode:"stripe_test",
});
export function decideSandboxSample(
  raw:unknown,nowMs:number,
  opts:{featureEnabled:boolean;allowedUser:boolean},
):SampleDecision {
  if(opts.featureEnabled!==true||opts.allowedUser!==true)return denied();
  const state=safeTestEntitlementPreview(raw,nowMs);
  if(state.billingTestCandidate!==true||
     state.entitlementGranted!==false||state.adultAccess!==false||
     !state.planId)return denied();
  return {sampleAvailable:true,planId:state.planId,
    entitlementGranted:false,adultAccess:false,mode:"stripe_test"};
}
