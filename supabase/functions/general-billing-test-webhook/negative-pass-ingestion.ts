/**
 * Stripe TEST 3-day pass negative-event reconciliation.
 * Not wired to the webhook yet. An independently signed Stripe event is only
 * a locator: every financial and ownership fact must be re-read from Stripe
 * TEST and the private database before a restricted suppression RPC may run.
 *
 * Even a successfully committed suppression is NOT an entitlement change:
 * all general and adult content release flags stay disabled.
 */
export type NegativePassType = "charge.refunded" | "charge.dispute.created";
export interface SignedNegativePassEvent {
  id: string;
  type: string;
  livemode: boolean;
  chargeId: string;
}
export interface VerifiedNegativeCharge {
  id: string;
  livemode: boolean;
  paid: boolean;
  status: string;
  customerId: string | null;
  paymentIntentId: string | null;
  currency: string;
  amount: number;
  amountRefunded: number;
  refunded: boolean;
  disputed: boolean;
}
export interface VerifiedNegativeIntent {
  id: string;
  livemode: boolean;
  customerId: string | null;
  latestChargeId: string | null;
  currency: string;
  amountReceived: number;
}
export interface VerifiedNegativeSession {
  id: string;
  livemode: boolean;
  mode: string;
  status: string | null;
  paymentStatus: string;
  customerId: string | null;
  paymentIntentId: string | null;
  clientReferenceId: string | null;
  currency: string | null;
  amountTotal: number | null;
  metadata: Record<string,string>;
}
export interface NegativePassReadGateway {
  accountId(): Promise<string>;
  charge(id:string): Promise<VerifiedNegativeCharge>;
  intent(id:string): Promise<VerifiedNegativeIntent>;
  // Reject ambiguity (0, 2+, or paginated sessions) rather than choosing one.
  sessionsForIntent(id:string): Promise<VerifiedNegativeSession[]>;
}
export interface NegativePassLedger {
  // All results must be from private, server-authenticated records.
  userForCustomer(id:string): Promise<string|null>;
  reservationValid(userId:string,sessionId:string): Promise<boolean>;
  verifiedPaidReceipt(userId:string,sessionId:string,customerId:string): Promise<boolean>;
  record(input:{
    eventId:string;userId:string;customerId:string;sessionId:string;
    chargeId:string;sourceType:NegativePassType;
  }): Promise<"recorded"|"already_recorded">;
}
export type NegativePassResult = {
  status:"recorded"|"already_recorded"|"blocked";
  acknowledge:boolean;grantAccess:false;adultAccess:false;reason:string;
};
const ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
const ID=(prefix:string)=>new RegExp("^"+prefix+"[A-Za-z0-9]+$");
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const denied=(reason:string):NegativePassResult=>({
  status:"blocked",reason,acknowledge:false,grantAccess:false,adultAccess:false,
});
export async function recordVerifiedNegativeTestPass(
  signed:SignedNegativePassEvent,
  stripe:NegativePassReadGateway,
  db:NegativePassLedger,
):Promise<NegativePassResult>{
  if(!signed||signed.livemode!==false||
     (signed.type!=="charge.refunded"&&signed.type!=="charge.dispute.created")||
     typeof signed.id!=="string"||!/^evt_[A-Za-z0-9]{8,}$/.test(signed.id)||
     typeof signed.chargeId!=="string"||!ID("ch_").test(signed.chargeId))
    return denied("invalid_signed_test_event");
  try{
    if(await stripe.accountId()!==ACCOUNT)return denied("wrong_test_account");
    const charge=await stripe.charge(signed.chargeId);
    if(charge.id!==signed.chargeId||charge.livemode!==false||
       charge.paid!==true||charge.status!=="succeeded"||
       !ID("cus_").test(charge.customerId??"")||
       !ID("pi_").test(charge.paymentIntentId??"")||
       charge.currency!=="aud"||charge.amount!==299)
      return denied("charge_not_original_general_test_payment");

    // Partial refunds suppress the entire TEST pass until a separate review.
    if(signed.type==="charge.refunded"&&
       (charge.amountRefunded<=0||charge.amountRefunded>charge.amount||
        !Number.isSafeInteger(charge.amountRefunded)))
      return denied("refund_not_confirmed");
    if(signed.type==="charge.dispute.created"&&charge.disputed!==true)
      return denied("dispute_not_confirmed");

    const intent=await stripe.intent(charge.paymentIntentId!);
    if(intent.id!==charge.paymentIntentId||intent.livemode!==false||
       intent.customerId!==charge.customerId||
       intent.latestChargeId!==charge.id||intent.currency!=="aud"||
       intent.amountReceived!==299)
      return denied("payment_intent_mismatch");

    const sessions=await stripe.sessionsForIntent(intent.id);
    if(sessions.length!==1)return denied("ambiguous_original_checkout");
    const session=sessions[0];
    if(!ID("cs_test_").test(session.id)||session.livemode!==false||
       session.mode!=="payment"||session.status!=="complete"||
       session.paymentStatus!=="paid"||
       session.customerId!==charge.customerId||
       session.paymentIntentId!==intent.id||
       session.currency!=="aud"||session.amountTotal!==299||
       !UUID.test(session.clientReferenceId??"")||
       session.metadata?.viralquiz_scope!=="general_audience_only"||
       session.metadata?.viralquiz_plan_id!=="general_pass_3d"||
       session.metadata?.adult_access!=="false"||
       session.metadata?.environment!=="test")
      return denied("session_scope_or_identity_mismatch");

    const userId=await db.userForCustomer(charge.customerId!);
    if(!userId||!UUID.test(userId)||userId!==session.clientReferenceId)
      return denied("verified_customer_binding_mismatch");
    if(await db.reservationValid(userId,session.id)!==true ||
       await db.verifiedPaidReceipt(userId,session.id,charge.customerId!)!==true)
      return denied("no_independently_verified_prior_payment");

    const committed=await db.record({
      eventId:signed.id,userId,customerId:charge.customerId!,
      sessionId:session.id,chargeId:charge.id,
      sourceType:signed.type,
    });
    if(committed!=="recorded"&&committed!=="already_recorded")
      return denied("suppression_not_committed");
    return {status:committed,reason:"private_test_pass_suppression_committed",
      acknowledge:true,grantAccess:false,adultAccess:false};
  }catch{
    return denied("stripe_or_private_database_unavailable");
  }
}
