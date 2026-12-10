/**
 * Ordinary Premium LIVE read eligibility — pure SERVER-ONLY pre-release contract.
 *
 * IMPORTANT: No caller may construct these snapshots from an HTTP request.
 * A production integration must independently fetch fresh facts from Supabase
 * Auth, ordinary private DB, signed Stripe LIVE events and revocation ledger.
 * This is NOT imported by the deployed Edge handler. That handler denies all.
 * An eligible result is NOT a payment token or content delivery authorization.
 * No private question text or hints are handled here.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const QUESTION=/^gq-[a-z0-9][a-z0-9-]{6,63}$/;
const ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
const CATALOG={
 general_pass_3d:{
  product:"prod_VmIBZ66BrEcaJe",
  price:"price_1Ukjbl6Y3OnFo1tHua6zVpMY",
  amount:299,interval:"one_time",state:"paid",
 },
 general_premium_monthly:{
  product:"prod_VmIBKMsCRI59Iw",
  price:"price_1Ukjbn6Y3OnFo1tHtILgD77t",
  amount:999,interval:"month",state:"active",
 },
 general_premium_annual:{
  product:"prod_VmICF9hA8gtdYN",
  price:"price_1Ukjbp6Y3OnFo1tHLn93KS8w",
  amount:7999,interval:"year",state:"active",
 },
} as const;
type PlanId=keyof typeof CATALOG;
type PlanInterval="one_time"|"month"|"year";
export interface ReadinessSnapshot{
 provenance:"private_release_control_db";
 ordinaryContentEnabled:unknown;
 ordinaryBillingEnabled:unknown;
 adultEnabled:unknown;
 productionLaunchReviewed:unknown;
}
export interface PrivateQuestionSnapshot{
 provenance:"private_general_content_db";
 questionId:unknown;
 audience:unknown;
 editorialStatus:unknown;
 isPublished:unknown;
 reviewedAt:unknown;
 publishedAt:unknown;
}
export interface VerifiedLiveMembership{
 provenance:"server_signed_stripe_live_and_private_ledger";
 providerMode:unknown;
 stripeAccount:unknown;
 ownerUserId:unknown;
 verifiedCustomerOwner:unknown;
 ledgerOwnershipVerified:unknown;
 signedEventVerified:unknown;
 receiptId:unknown;
 customerId:unknown;
 planId:unknown;
 productId:unknown;
 priceId:unknown;
 amountMinor:unknown;
 currency:unknown;
 interval:unknown;
 paymentState:unknown;
 periodStartMs:unknown;
 periodEndMs:unknown;
 refunded:unknown;
 disputed:unknown;
 suppressed:unknown;
 canceledOrExpired:unknown;
}
export interface ServerOnlyReadEvidence{
 authProvenance:"supabase_auth_user_verified";
 verifiedUserId:unknown;
 release:ReadinessSnapshot|null|undefined;
 question:PrivateQuestionSnapshot|null|undefined;
 membership:VerifiedLiveMembership|null|undefined;
 nowMs:number;
}
export type EligibilityResult={
 eligible:boolean;
 reason:string;
 mode:"offline_server_contract";
 contentDelivered:false;
 entitlementGranted:false;
 adultAccess:false;
};
function deny(reason:string):EligibilityResult{
 return {eligible:false,reason,mode:"offline_server_contract",
  contentDelivered:false,entitlementGranted:false,adultAccess:false};
}
function validId(id:unknown):id is string{
 return typeof id==="string" && UUID.test(id);
}
function validInstant(value:unknown):value is number{
 return typeof value==="number" && Number.isSafeInteger(value) && value>=0;
}
/**
 * Called only from a trusted server after fresh provider+DB verification.
 * Payer identity must be checked against the authenticated user, never
 * supplied by the browser or its mutable JWT metadata.
 */
export function evaluateLivePremiumRead(evidence:ServerOnlyReadEvidence):EligibilityResult{
 if(!evidence||evidence.authProvenance!=="supabase_auth_user_verified"||
    !validId(evidence.verifiedUserId))return deny("unverified_principal");
 const userId=evidence.verifiedUserId.toLowerCase();
 if(!validInstant(evidence.nowMs))return deny("invalid_clock");
 const release=evidence.release;
 if(!release||release.provenance!=="private_release_control_db"||
    release.ordinaryContentEnabled!==true||release.ordinaryBillingEnabled!==true||
    release.adultEnabled!==false||release.productionLaunchReviewed!==true)
   return deny("release_not_verified");
 const q=evidence.question;
 if(!q||q.provenance!=="private_general_content_db"||
    typeof q.questionId!=="string"||!QUESTION.test(q.questionId)||
    q.audience!=="general"||q.editorialStatus!=="approved"||
    q.isPublished!==true||!validInstant(q.reviewedAt)||!validInstant(q.publishedAt)||
    q.reviewedAt>q.publishedAt||q.publishedAt>evidence.nowMs)
   return deny("question_not_reviewed_and_released");
 const p=evidence.membership;
 if(!p||p.provenance!=="server_signed_stripe_live_and_private_ledger"||
    p.providerMode!=="live"||p.stripeAccount!==ACCOUNT||
    !validId(p.ownerUserId)||p.ownerUserId.toLowerCase()!==userId||
    p.verifiedCustomerOwner!==true||p.ledgerOwnershipVerified!==true||
    p.signedEventVerified!==true||typeof p.customerId!=="string"||
    !/^cus_[A-Za-z0-9]+$/.test(p.customerId)||
    typeof p.receiptId!=="string"||
    !/^(?:in_|pi_|cs_)[A-Za-z0-9]+$/.test(p.receiptId))
   return deny("live_payment_identity_unverified");
 if(typeof p.planId!=="string"||!Object.prototype.hasOwnProperty.call(CATALOG,p.planId))
   return deny("unsupported_plan");
 const plan=CATALOG[p.planId as PlanId];
 if(p.productId!==plan.product||p.priceId!==plan.price||
    p.amountMinor!==plan.amount||p.currency!=="aud"||
    p.interval!==plan.interval||p.paymentState!==plan.state)
   return deny("wrong_live_product_or_payment_state");
 if(p.refunded!==false||p.disputed!==false||p.suppressed!==false||
    p.canceledOrExpired!==false)
   return deny("payment_revoked_or_suppressed");
 if(!validInstant(p.periodStartMs)||!validInstant(p.periodEndMs)||
    p.periodStartMs>evidence.nowMs||evidence.nowMs>=p.periodEndMs||
    p.periodEndMs<=p.periodStartMs)
   return deny("inactive_payment_period");
 if(p.planId==="general_pass_3d"&&p.periodEndMs-p.periodStartMs!==72*60*60*1000)
   return deny("invalid_three_day_duration");
 // Return an offline eligibility decision only. Production delivery must
 // independently perform content projection and check revocations atomically.
 return {eligible:true,reason:"server_preconditions_pass_offline_only",
  mode:"offline_server_contract",contentDelivered:false,
  entitlementGranted:false,adultAccess:false};
}
export const REQUIRED_PRODUCTION_BOUNDARIES=[
 "auth_get_user_not_jwt_claim_only",
 "stripe_signed_event_and_live_api_reconciliation",
 "immutable_customer_user_binding",
 "private_db_release_and_editor_signoff",
 "fresh_revocation_refund_dispute_state",
 "atomic_read_in_one_server_request",
 "no_test_payment_receipt",
 "never_adult_schema",
] as const;
