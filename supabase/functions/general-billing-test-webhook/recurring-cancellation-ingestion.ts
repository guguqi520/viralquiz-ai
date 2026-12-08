/**
 * Verified General TEST subscription cancellation reconciler.
 * No subscription mutation, customer creation, real payments or access grants.
 * Caller must verify the raw Stripe signature before invoking this code.
 * The signed event only supplies an event ID and a subscription locator.
 */
export interface SignedTestCancellation {
  eventId:string; eventType:string; livemode:boolean; subscriptionId:string;
}
export interface TestCancellationSubscription {
  id:string; livemode:boolean; status:string; customerId:string|null;
  canceledAt:number|null; cancelAtPeriodEnd:boolean;
  metadata:Record<string,string>;
  items:Array<{priceId:string;productId:string;quantity:number}>;
}
export interface TestCancellationCustomer {
  id:string;livemode:boolean;deleted:boolean;metadata:Record<string,string>;
}
export interface CancellationStripeReads {
  accountId():Promise<string>;
  subscription(id:string):Promise<TestCancellationSubscription>;
  customer(id:string):Promise<TestCancellationCustomer>;
}
export interface CancellationLedger {
  boundUser(customerId:string):Promise<string|null>;
  record(input:{eventId:string;userId:string;customerId:string;
    subscriptionId:string;sourceType:"subscription_cancelled";
    sourceObjectId:string}):Promise<"recorded"|"already_recorded">;
}
export type CancellationResult={
  status:"recorded"|"already_recorded"|"blocked";
  acknowledge:boolean;grantAccess:false;adultAccess:false;reason:string;
};
const ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RULES=new Map([
 ["general_premium_monthly",{
    price:"price_1UkMGB6Y3OnFo1tHOvAEd9sB",product:"prod_Vlu48jLEtwEKfp"}],
 ["general_premium_annual",{
    price:"price_1UkMGD6Y3OnFo1tHq0iZDVBn",product:"prod_Vlu4V8z0z2f5Dm"}],
]);
const denied=(reason:string):CancellationResult=>({
  status:"blocked",reason,acknowledge:false,grantAccess:false,adultAccess:false,
});
export async function recordVerifiedGeneralTestCancellation(
 signed:SignedTestCancellation,
 stripe:CancellationStripeReads,
 ledger:CancellationLedger,
):Promise<CancellationResult>{
 if(!signed||signed.livemode!==false||
    signed.eventType!=="customer.subscription.deleted"||
    !/^evt_[A-Za-z0-9]{8,}$/.test(signed.eventId)||
    !/^sub_[A-Za-z0-9]+$/.test(signed.subscriptionId))
   return denied("invalid_test_cancellation_event");
 try{
   if(await stripe.accountId()!==ACCOUNT)return denied("wrong_stripe_test_account");
   const sub=await stripe.subscription(signed.subscriptionId);
   if(sub.id!==signed.subscriptionId||sub.livemode!==false||
      sub.status!=="canceled"||sub.canceledAt===null||
      !Number.isSafeInteger(sub.canceledAt)||
      !/^cus_[A-Za-z0-9]+$/.test(sub.customerId??"")||
      !UUID.test(sub.metadata?.viralquiz_user_id??"")||
      sub.metadata?.viralquiz_scope!=="general_audience_only"||
      sub.metadata?.adult_access!=="false"||
      sub.items.length!==1)
     return denied("subscription_not_verified_canceled_general_test");
   const rule=RULES.get(sub.metadata?.viralquiz_plan_id);
   if(!rule||sub.items[0].priceId!==rule.price||
      sub.items[0].productId!==rule.product||
      sub.items[0].quantity!==1)
     return denied("wrong_test_plan_or_original_item");
   const customer=await stripe.customer(sub.customerId!);
   if(customer.id!==sub.customerId||customer.livemode!==false||
      customer.deleted!==false||
      customer.metadata?.environment!=="test"||
      customer.metadata?.viralquiz_scope!=="general_audience_only"||
      customer.metadata?.adult_access!=="false"||
      customer.metadata?.viralquiz_user_id!==sub.metadata.viralquiz_user_id)
     return denied("unverified_test_customer");
   const userId=await ledger.boundUser(customer.id);
   if(!userId||!UUID.test(userId)||
      userId!==sub.metadata.viralquiz_user_id)
     return denied("private_customer_binding_mismatch");
   // This restricted SQL writer independently requires a prior paid invoice,
   // same bound Customer and subscription, and an unreleased test environment.
   const state=await ledger.record({
     eventId:signed.eventId,userId,customerId:customer.id,
     subscriptionId:sub.id,sourceType:"subscription_cancelled",
     sourceObjectId:sub.id,
   });
   if(state!=="recorded"&&state!=="already_recorded")
     return denied("negative_receipt_not_committed");
   return {status:state,reason:"verified_test_cancellation_recorded",
     acknowledge:true,grantAccess:false,adultAccess:false};
 }catch{
   return denied("stripe_or_database_unavailable");
 }
}
