/**
 * General-audience PREMIUM CONTENT read gate — pure, offline-only design.
 * Not wired to any public Edge Function and MUST NOT be used to grant access
 * until the separate general_content schema, verified receipts, and controlled
 * release have been independently approved and deployed.
 *
 * Never accept browser-provided payment evidence, user ids or an adult claim.
 */
import {safeTestEntitlementPreview} from "../functions/general-billing-test-access/policy.ts";

export interface GeneralReadPolicyInput {
  verifiedUserId:unknown;
  requestedUserId:unknown;
  // Subject of the server-side ledger lookup, never supplied by the browser.
  verifiedBillingSubjectId:unknown;
  ordinaryBillingPreview:unknown;
  contentBank:unknown;
  questionAudience:unknown;
  questionEditorialStatus:unknown;
  questionPublished:unknown;
  generalReleaseEnabled:unknown;
  generalContentReleaseEnabled:unknown;
  separateOrdinaryAuthorizationApproved:unknown;
  nowMs:number;
}
export interface GeneralReadPolicyResult {
  canRead:false;
  prerequisitesSatisfied:boolean;
  contentDelivered:false;
  adultAccess:false;
  entitlementGranted:false;
  reason:"not_authorized";
  mode:"design_only";
}
const denied=():GeneralReadPolicyResult=>({
  canRead:false,prerequisitesSatisfied:false,contentDelivered:false,adultAccess:false,
  entitlementGranted:false,reason:"not_authorized",mode:"design_only",
});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/**
 * This intentionally NEVER grants access, including when all inputs are true.
 * It proves that billing TEST candidates are NOT authorization and cannot be
 * promoted by setting flags in a request. The production policy must live in
 * independently reviewed server-only code, not in this simulation.
 */
export function evaluateGeneralPremiumRead(input:GeneralReadPolicyInput):GeneralReadPolicyResult {
  if (!input || typeof input!=="object") return denied();
  const {verifiedUserId,requestedUserId}=input;
  if(typeof verifiedUserId!=="string" || !UUID.test(verifiedUserId) ||
     typeof requestedUserId!=="string" ||
     requestedUserId.toLowerCase()!==verifiedUserId.toLowerCase() ||
     typeof input.verifiedBillingSubjectId!=="string" ||
     !UUID.test(input.verifiedBillingSubjectId) ||
     input.verifiedBillingSubjectId.toLowerCase()!==verifiedUserId.toLowerCase())
    return denied();
  if(input.contentBank!=="general_content" ||
     input.questionAudience!=="general" ||
     input.questionEditorialStatus!=="approved" ||
     input.questionPublished!==true)
    return denied();
  const preview=safeTestEntitlementPreview(input.ordinaryBillingPreview,input.nowMs);
  if(preview.billingTestCandidate!==true || preview.adultAccess!==false ||
     preview.entitlementGranted!==false)
    return denied();
  // Both release switches remain OFF in the installed TEST environment.
  // Even deliberately forged TRUE booleans must never unlock this design.
  if(input.generalReleaseEnabled!==true ||
     input.generalContentReleaseEnabled!==true ||
     input.separateOrdinaryAuthorizationApproved!==true)
    return denied();
  return {...denied(),prerequisitesSatisfied:true};
}
