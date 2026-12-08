/** Stripe TEST recurring invoice evidence (no entitlement authority).
 * Invoice, subscription, customer, invoice payment and charge are fetched
 * independently from Stripe after webhook signature verification.
 * Invoice ID and billing period are independently de-duplicated in Postgres.
 */
export interface SubscriptionInvoice {
 id:string; livemode:boolean; status:string|null; paid:boolean;
 paidOutOfBand:boolean; customerId:string|null; subscriptionId:string|null;
 collectionMethod:string; billingReason:string|null; currency:string;
 amountDue:number; amountPaid:number; amountRemaining:number;
 amountOverpaid:number; amountPaidOutOfBand:number;
 subtotal:number; total:number; totalTax:number; totalDiscount:number;
 automaticTaxEnabled:boolean;
}
export interface RecurringLine {
 priceId:string; productId:string; currency:string; amount:number;
 quantity:number; periodStart:number; periodEnd:number;
 subscriptionId:string|null; proration:boolean; livemode:boolean;
}
export interface RecurringSubscription {
 id:string; livemode:boolean; status:string; customerId:string|null;
 canceledAt:number|null; cancelAtPeriodEnd:boolean; pauseCollection:boolean;
 metadata:Record<string,string>;
 items:Array<{ priceId:string; productId:string; quantity:number;
  periodStart:number; periodEnd:number }>;
}
export interface InvoicePayment {
 invoiceId:string; status:string; amountPaid:number;
 paymentIntentId:string|null;
}
export interface RecurringCustomer {
 id:string; livemode:boolean; deleted:boolean; metadata:Record<string,string>;
}
export interface RecurringIntent {
 id:string; livemode:boolean; status:string; customerId:string|null;
 amountReceived:number; currency:string; chargeId:string|null;
}
export interface RecurringCharge {
 id:string; livemode:boolean; status:string; paid:boolean;
 refunded:boolean; disputed:boolean; amount:number;
 amountRefunded:number; currency:string; intentId:string|null;
}
export interface RecurringPrice {
 id:string; productId:string; livemode:boolean; type:string;
 currency:string; amount:number|null; taxBehavior:string;
 interval:string|null; intervalCount:number|null;
 metadata:Record<string,string>;
}
export interface RecurringProduct {
 id:string; livemode:boolean; metadata:Record<string,string>;
}
export interface RecurringTestStripeReader {
 accountId():Promise<string>;
 invoice(id:string):Promise<SubscriptionInvoice>;
 invoiceLines(id:string):Promise<RecurringLine[]>;
 invoicePayments(id:string):Promise<InvoicePayment[]>;
 subscription(id:string):Promise<RecurringSubscription>;
 customer(id:string):Promise<RecurringCustomer>;
 intent(id:string):Promise<RecurringIntent>;
 charge(id:string):Promise<RecurringCharge>;
 price(id:string):Promise<RecurringPrice>;
 product(id:string):Promise<RecurringProduct>;
}
export interface RecurringTestLedger {
 boundUser(customerId:string):Promise<string|null>;
 record(row:{
   eventId:string;invoiceId:string;userId:string;
   customerId:string;subscriptionId:string;chargeId:string;
   planId:"general_premium_monthly"|"general_premium_annual";
   amountMinor:number;periodStart:string;periodEnd:string;
 }):Promise<"recorded"|"already_recorded">;
}
export interface SignedInvoiceEvent {
 eventId:string;eventType:string;livemode:boolean;invoiceId:string;
}
export interface RecurringReceipt {
 status:"recorded"|"already_recorded"|"blocked";
 reason:string;acknowledge:boolean;grantAccess:false;adultAccess:false;
}
const ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
const RULES={
 general_premium_monthly:{price:"price_1UkMGB6Y3OnFo1tHOvAEd9sB",
  product:"prod_Vlu48jLEtwEKfp",minor:999,interval:"month",
  minDays:27,maxDays:33},
 general_premium_annual:{price:"price_1UkMGD6Y3OnFo1tHq0iZDVBn",
  product:"prod_Vlu4V8z0z2f5Dm",minor:7999,interval:"year",
  minDays:363,maxDays:368},
} as const;
const test=(v:unknown,prefix:string)=>typeof v==="string"&&
 new RegExp("^"+prefix+"[A-Za-z0-9]+$").test(v);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const deny=(reason:string):RecurringReceipt=>({
  status:"blocked",reason,acknowledge:false,grantAccess:false,adultAccess:false,
});
export async function recordSignedRecurringTestInvoice(
 event:SignedInvoiceEvent,stripe:RecurringTestStripeReader,db:RecurringTestLedger,
 nowMs:number,
):Promise<RecurringReceipt>{
 if (!event||event.livemode!==false||event.eventType!=="invoice.paid"||
     !test(event.eventId,"evt_")||!test(event.invoiceId,"in_")||
     !Number.isSafeInteger(nowMs)) return deny("invalid_signed_event");
 try{
  if(await stripe.accountId()!==ACCOUNT)return deny("wrong_stripe_test_account");
  const inv=await stripe.invoice(event.invoiceId);
  if(inv.id!==event.invoiceId||inv.livemode!==false||
     inv.status!=="paid"||inv.paid!==true||inv.paidOutOfBand!==false||
     inv.collectionMethod!=="charge_automatically"||
     !["subscription_create","subscription_cycle"].includes(inv.billingReason??"")||
     !test(inv.customerId,"cus_")||!test(inv.subscriptionId,"sub_")||
     inv.currency!=="aud"||inv.automaticTaxEnabled!==false||
     inv.amountDue<=0||inv.amountDue!==inv.amountPaid||
     inv.amountRemaining!==0||inv.amountOverpaid!==0||
     inv.amountPaidOutOfBand!==0||
     inv.subtotal!==inv.total||inv.total!==inv.amountPaid||
     inv.totalTax!==0||inv.totalDiscount!==0)
    return deny("invoice_paid_amount_or_origin_mismatch");

  const [lines,payments,sub,cust]=await Promise.all([
    stripe.invoiceLines(inv.id),stripe.invoicePayments(inv.id),
    stripe.subscription(inv.subscriptionId!),stripe.customer(inv.customerId!),
  ]);
  if(lines.length!==1||payments.length!==1)return deny("complex_invoice_items_or_payments");
  const line=lines[0],payment=payments[0];
  const planId=line.priceId===RULES.general_premium_monthly.price
    ?"general_premium_monthly":
    line.priceId===RULES.general_premium_annual.price
    ?"general_premium_annual":null;
  if(!planId)return deny("invoice_wrong_general_price");
  const rule=RULES[planId];
  const start=line.periodStart*1000,end=line.periodEnd*1000;
  const days=(end-start)/86400000;
  if(line.livemode!==false||line.productId!==rule.product||
     line.quantity!==1||line.amount!==rule.minor||
     line.currency!=="aud"||line.subscriptionId!==sub.id||
     line.proration!==false||!Number.isSafeInteger(start)||
     !Number.isSafeInteger(end)||start>nowMs||end<=nowMs||
     days<=rule.minDays||days>=rule.maxDays||
     inv.amountDue!==rule.minor)
    return deny("invoice_line_period_or_price_mismatch");

  if(sub.id!==inv.subscriptionId||sub.livemode!==false||
     sub.status!=="active"||sub.customerId!==inv.customerId||
     sub.canceledAt!==null||sub.cancelAtPeriodEnd!==false||
     sub.pauseCollection!==false||sub.items.length!==1||
     sub.metadata?.viralquiz_scope!=="general_audience_only"||
     sub.metadata?.viralquiz_plan_id!==planId||
     sub.metadata?.adult_access!=="false"||
     sub.metadata?.viralquiz_user_id===undefined)
    return deny("subscription_inactive_or_not_scoped");
  const i=sub.items[0];
  if(i.priceId!==rule.price||i.productId!==rule.product||
     i.quantity!==1||i.periodStart!==line.periodStart||
     i.periodEnd!==line.periodEnd)
    return deny("subscription_item_period_mismatch");

  if(cust.id!==inv.customerId||cust.deleted!==false||
     cust.livemode!==false||
     cust.metadata?.viralquiz_scope!=="general_audience_only"||
     cust.metadata?.adult_access!=="false"||
     cust.metadata?.environment!=="test"||
     cust.metadata?.viralquiz_user_id!==sub.metadata.viralquiz_user_id)
    return deny("unverified_stripe_customer");

  if(payment.invoiceId!==inv.id||payment.status!=="paid"||
     payment.amountPaid!==rule.minor||
     !test(payment.paymentIntentId,"pi_"))
    return deny("no_verified_card_payment");

  const [intent,price]=await Promise.all([
    stripe.intent(payment.paymentIntentId!),stripe.price(rule.price),
  ]);
  if(intent.id!==payment.paymentIntentId||intent.livemode!==false||
     intent.status!=="succeeded"||intent.customerId!==cust.id||
     intent.amountReceived!==rule.minor||intent.currency!=="aud"||
     !test(intent.chargeId,"ch_"))
    return deny("invoice_intent_not_paid");
  const [charge,prod]=await Promise.all([
    stripe.charge(intent.chargeId!),stripe.product(rule.product),
  ]);
  if(charge.id!==intent.chargeId||charge.livemode!==false||
     charge.status!=="succeeded"||charge.paid!==true||
     charge.refunded!==false||charge.disputed!==false||
     charge.amountRefunded!==0||charge.amount!==rule.minor||
     charge.currency!=="aud"||charge.intentId!==intent.id)
    return deny("invoice_payment_refunded_or_disputed");
  if(price.id!==rule.price||price.livemode!==false||
     price.productId!==rule.product||price.type!=="recurring"||
     price.currency!=="aud"||price.amount!==rule.minor||
     price.interval!==rule.interval||price.intervalCount!==1||
     price.taxBehavior!=="unspecified"||
     price.metadata?.adult_access!=="false"||
     price.metadata?.viralquiz_plan_id!==planId||
     prod.id!==rule.product||prod.livemode!==false||
     prod.metadata?.viralquiz_product_scope!=="general_audience_only"||
     prod.metadata?.adult_access!=="false"||
     prod.metadata?.viralquiz_plan_id!==planId)
    return deny("invoice_price_product_not_general");

  const userId=await db.boundUser(cust.id);
  if(!userId||!UUID.test(userId)||
     userId!==cust.metadata.viralquiz_user_id||
     userId!==sub.metadata.viralquiz_user_id)
    return deny("private_customer_user_mismatch");

  const committed=await db.record({eventId:event.eventId,invoiceId:inv.id,
    userId,customerId:cust.id,subscriptionId:sub.id,chargeId:charge.id,
    planId,amountMinor:rule.minor,
    periodStart:new Date(start).toISOString(),periodEnd:new Date(end).toISOString(),
  });
  if(committed!=="recorded"&&committed!=="already_recorded")
    return deny("receipt_not_committed");
  return {status:committed,reason:"private_test_invoice_receipt_committed",
    acknowledge:true,grantAccess:false,adultAccess:false};
 }catch{
   // API failures, stale invoices, DB exceptions and ambiguous payment state
   // must remain retryable; no 2xx or membership entitlement.
   return deny("stripe_or_database_evidence_unavailable");
 }
}
