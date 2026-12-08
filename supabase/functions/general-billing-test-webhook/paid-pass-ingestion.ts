/**
 * General-audience three-day Stripe TEST payment receipt validation.
 * Input event MUST first pass Stripe's raw-body signature verification.
 * All payment facts are independently read from Stripe API. The only
 * persistent output is a private TEST ledger receipt; NEVER an entitlement.
 *
 * No HTTP handler or sensitive keys are present here; inject gateways for
 * offline denial, failure, duplicate, and concurrency tests.
 */
export interface PassSession {
  id:string; status:string|null; livemode:boolean; mode:string;
  paymentStatus:string; customerId:string|null; paymentIntentId:string|null;
  clientReferenceId:string|null; metadata:Record<string,string>;
  currency:string|null; amountSubtotal:number|null; amountTotal:number|null;
  discount:number; tax:number; shipping:number;
}
export interface PassLine {
  priceId:string; quantity:number; currency:string; amount:number;
}
export interface PassIntent {
  id:string; livemode:boolean; customerId:string|null;
  status:string; amountReceived:number; currency:string;
  chargeId:string|null;
}
export interface PassCharge {
  id:string; livemode:boolean; status:string; paid:boolean;
  refunded:boolean; disputed:boolean; amount:number;
  amountRefunded:number; currency:string; intentId:string|null;
  createdSeconds:number;
}
export interface PassCustomer {
  id:string; livemode:boolean; deleted:boolean; metadata:Record<string,string>;
}
export interface PassPrice {
  id:string; productId:string; livemode:boolean; type:string;
  currency:string; amount:number|null; taxBehavior:string;
  metadata:Record<string,string>;
}
export interface PassProduct {
  id:string; livemode:boolean; metadata:Record<string,string>;
}
export interface VerifiedPassReads {
  accountId():Promise<string>;
  session(id:string):Promise<PassSession>;
  lines(sessionId:string):Promise<PassLine[]>;
  intent(id:string):Promise<PassIntent>;
  charge(id:string):Promise<PassCharge>;
  customer(id:string):Promise<PassCustomer>;
  price(id:string):Promise<PassPrice>;
  product(id:string):Promise<PassProduct>;
}
export interface PaidPassLedger {
  userForCustomer(customerId:string):Promise<string|null>;
  reservationValid(userId:string,sessionId:string):Promise<boolean>;
  record(input:{
    eventId:string;userId:string;customerId:string;sessionId:string;
    periodStartsAt:string;periodEndsAt:string;
  }):Promise<"recorded"|"already_recorded">;
}
export interface SignedSessionEvent {
  id:string;type:string;livemode:boolean;sessionId:string;
}
export type ReceiptDecision = {
  status:"recorded"|"already_recorded"|"blocked";
  reason:string; acknowledge:boolean; grantAccess:false; adultAccess:false;
};
const ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
const PRICE="price_1UkMG96Y3OnFo1tH4LEWPqpE";
const PRODUCT="prod_Vlu3UZcYijI6NF";
const ID_USER=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID_SESSION=/^cs_test_[A-Za-z0-9]+$/;
const ID_CUS=/^cus_[A-Za-z0-9]+$/;
const id=(val:unknown,prefix:string)=>typeof val==="string"&&
  new RegExp("^"+prefix+"[A-Za-z0-9]+$").test(val);
const blocked=(reason:string):ReceiptDecision=>({
  status:"blocked",reason,acknowledge:false,grantAccess:false,adultAccess:false,
});
export async function recordSignedThreeDayTestReceipt(
  signed:SignedSessionEvent,provider:VerifiedPassReads,
  db:PaidPassLedger,nowMs:number,
):Promise<ReceiptDecision> {
  if (!signed||signed.livemode!==false||
      signed.type!=="checkout.session.completed"||
      !id(signed.id,"evt_")||!ID_SESSION.test(signed.sessionId)||
      !Number.isSafeInteger(nowMs))
    return blocked("unexpected_or_live_event");
  try {
    if (await provider.accountId()!==ACCOUNT)
      return blocked("stripe_account_mismatch");
    const s=await provider.session(signed.sessionId);
    if (s.id!==signed.sessionId||s.livemode!==false||s.status!=="complete"||
        s.mode!=="payment"||s.paymentStatus!=="paid"||
        !ID_CUS.test(s.customerId??"")||
        !id(s.paymentIntentId,"pi_")||
        !ID_USER.test(s.clientReferenceId??"")||
        s.amountSubtotal!==299||s.amountTotal!==299||
        s.currency!=="aud"||s.discount!==0||s.tax!==0||s.shipping!==0||
        s.metadata?.viralquiz_scope!=="general_audience_only"||
        s.metadata?.viralquiz_plan_id!=="general_pass_3d"||
        s.metadata?.adult_access!=="false"||
        s.metadata?.environment!=="test")
      return blocked("checkout_facts_mismatch");

    const lines=await provider.lines(s.id);
    if (lines.length!==1||lines[0].priceId!==PRICE||
        lines[0].quantity!==1||lines[0].amount!==299||
        lines[0].currency!=="aud")
      return blocked("checkout_items_mismatch");

    const [price,customer,intent]=await Promise.all([
      provider.price(PRICE),provider.customer(s.customerId!),
      provider.intent(s.paymentIntentId!),
    ]);
    if (price.id!==PRICE||price.livemode!==false||
        price.productId!==PRODUCT||price.type!=="one_time"||
        price.amount!==299||price.currency!=="aud"||
        price.taxBehavior!=="unspecified"||
        price.metadata?.viralquiz_plan_id!=="general_pass_3d"||
        price.metadata?.adult_access!=="false")
      return blocked("stripe_price_mismatch");
    const prod=await provider.product(price.productId);
    if(prod.id!==PRODUCT||prod.livemode!==false||
       prod.metadata?.viralquiz_product_scope!=="general_audience_only"||
       prod.metadata?.viralquiz_plan_id!=="general_pass_3d"||
       prod.metadata?.adult_access!=="false"||
       prod.metadata?.catalog_version!=="general_v1")
      return blocked("stripe_product_scope_mismatch");

    if (customer.id!==s.customerId||customer.deleted!==false||
        customer.livemode!==false||
        customer.metadata?.viralquiz_user_id!==s.clientReferenceId||
        customer.metadata?.viralquiz_scope!=="general_audience_only"||
        customer.metadata?.environment!=="test"||
        customer.metadata?.adult_access!=="false")
      return blocked("stripe_customer_mismatch");

    if (intent.id!==s.paymentIntentId||intent.livemode!==false||
        intent.customerId!==customer.id||intent.status!=="succeeded"||
        intent.amountReceived!==299||intent.currency!=="aud"||
        !id(intent.chargeId,"ch_"))
      return blocked("stripe_payment_intent_mismatch");
    const c=await provider.charge(intent.chargeId!);
    if (c.id!==intent.chargeId||c.livemode!==false||
        c.status!=="succeeded"||c.paid!==true||
        c.refunded!==false||c.disputed!==false||c.amountRefunded!==0||
        c.amount!==299||c.currency!=="aud"||c.intentId!==intent.id||
        !Number.isSafeInteger(c.createdSeconds))
      return blocked("stripe_charge_or_refund_mismatch");

    const start=c.createdSeconds*1000,end=start+3*86400000;
    if (!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||
        start>nowMs||end<=nowMs)
      return blocked("pass_period_not_current");

    // Client IDs from Stripe are only assertions. Map to a pre-existing
    // independently verified private Supabase customer identity.
    const userId=await db.userForCustomer(customer.id);
    if(!userId||!ID_USER.test(userId)||userId!==s.clientReferenceId)
      return blocked("private_user_binding_mismatch");
    if(await db.reservationValid(userId,s.id)!==true)
      return blocked("unknown_or_unrecorded_checkout");
    const outcome=await db.record({
      eventId:signed.id,userId,customerId:customer.id,sessionId:s.id,
      periodStartsAt:new Date(start).toISOString(),
      periodEndsAt:new Date(end).toISOString(),
    });
    if(outcome!=="recorded"&&outcome!=="already_recorded")
      return blocked("unconfirmed_ledger_write");
    // Returning 200 is permitted only after a committed verified receipt.
    // Entitlement release is ALWAYS false even for paid TEST events.
    return {status:outcome,reason:"test_receipt_committed",acknowledge:true,
      grantAccess:false,adultAccess:false};
  }catch{
    // Stripe/API/DB errors must be retryable; never claim a paid receipt.
    return blocked("verification_or_storage_unavailable");
  }
}
