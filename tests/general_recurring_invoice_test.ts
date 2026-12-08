import {
 recordSignedRecurringTestInvoice as assess,
 type SubscriptionInvoice,type RecurringLine,type InvoicePayment,
 type RecurringSubscription,type RecurringCustomer,type RecurringIntent,
 type RecurringCharge,type RecurringPrice,type RecurringProduct,
 type RecurringTestStripeReader,type RecurringTestLedger,
} from "../supabase/functions/general-billing-test-webhook/recurring-invoice-ingestion.ts";
import {paidPassHttpResponse} from
 "../supabase/functions/general-billing-test-webhook/paid-pass-http.ts";

const now=Date.parse("2026-12-08T11:00:00Z");
const userId="167a3ab7-6b29-41e4-a837-75408e70807b";
const customerId="cus_GeneralTest001",subId="sub_GeneralTest001",
 invoiceId="in_GeneralTest001",intentId="pi_GeneralTest001",chargeId="ch_GeneralTest001";
const event={eventId:"evt_GeneralTest001",eventType:"invoice.paid",livemode:false,invoiceId};
const rule={
 monthly:{id:"general_premium_monthly",price:"price_1UkMGB6Y3OnFo1tHOvAEd9sB",
  product:"prod_Vlu48jLEtwEKfp",amount:999,
  periodStart:Date.parse("2026-12-01T00:00:00Z")/1000,
  periodEnd:Date.parse("2027-01-01T00:00:00Z")/1000},
 annual:{id:"general_premium_annual",price:"price_1UkMGD6Y3OnFo1tHq0iZDVBn",
  product:"prod_Vlu4V8z0z2f5Dm",amount:7999,
  periodStart:Date.parse("2026-12-01T00:00:00Z")/1000,
  periodEnd:Date.parse("2027-12-01T00:00:00Z")/1000},
};
type Variant=keyof typeof rule;
type Changes={
 account?:string;invoice?:Partial<SubscriptionInvoice>;
 lines?:RecurringLine[]; payments?:InvoicePayment[];
 sub?:Partial<RecurringSubscription>; cust?:Partial<RecurringCustomer>;
 intent?:Partial<RecurringIntent>;charge?:Partial<RecurringCharge>;
 price?:Partial<RecurringPrice>;product?:Partial<RecurringProduct>;
 user?:string|null; result?:"recorded"|"already_recorded";
 fail?:string;
};
const ensure=(value:unknown,msg:string)=>{if(!value)throw Error(msg);};
function fixture(variant:Variant="monthly",x:Changes={}){
 const r=rule[variant],apiCalls={invoice:0,payment:0,record:0};
 const inv:SubscriptionInvoice={
  id:invoiceId,livemode:false,status:"paid",paid:true,paidOutOfBand:false,
  customerId,subscriptionId:subId,collectionMethod:"charge_automatically",
  billingReason:"subscription_cycle",currency:"aud",amountDue:r.amount,
  amountPaid:r.amount,amountRemaining:0,amountOverpaid:0,
  amountPaidOutOfBand:0,subtotal:r.amount,total:r.amount,totalTax:0,
  totalDiscount:0,automaticTaxEnabled:false,
 };
 const line:RecurringLine={priceId:r.price,productId:r.product,currency:"aud",
  amount:r.amount,quantity:1,periodStart:r.periodStart,periodEnd:r.periodEnd,
  subscriptionId:subId,proration:false,livemode:false};
 const pay:InvoicePayment={invoiceId,status:"paid",amountPaid:r.amount,
  paymentIntentId:intentId};
 const subscription:RecurringSubscription={
  id:subId,livemode:false,status:"active",customerId,
  canceledAt:null,cancelAtPeriodEnd:false,pauseCollection:false,
  metadata:{viralquiz_scope:"general_audience_only",
   viralquiz_plan_id:r.id,adult_access:"false",viralquiz_user_id:userId},
  items:[{priceId:r.price,productId:r.product,quantity:1,
   periodStart:r.periodStart,periodEnd:r.periodEnd}],
 };
 const customer:RecurringCustomer={id:customerId,livemode:false,
  deleted:false,metadata:{viralquiz_scope:"general_audience_only",
   adult_access:"false",environment:"test",viralquiz_user_id:userId}};
 const intent:RecurringIntent={id:intentId,livemode:false,status:"succeeded",
  customerId,amountReceived:r.amount,currency:"aud",chargeId};
 const charge:RecurringCharge={id:chargeId,livemode:false,status:"succeeded",
  paid:true,refunded:false,disputed:false,amount:r.amount,
  amountRefunded:0,currency:"aud",intentId};
 const price:RecurringPrice={id:r.price,productId:r.product,livemode:false,
  type:"recurring",currency:"aud",amount:r.amount,taxBehavior:"unspecified",
  interval:variant==="monthly"?"month":"year",intervalCount:1,
  metadata:{viralquiz_plan_id:r.id,adult_access:"false"}};
 const product:RecurringProduct={id:r.product,livemode:false,metadata:{
   viralquiz_product_scope:"general_audience_only",adult_access:"false",
   viralquiz_plan_id:r.id}};
 const outage=(kind:string)=>{if(x.fail===kind)throw Error("Stripe/DB unavailable");};
 const reader:RecurringTestStripeReader={
  async accountId(){outage("account");return x.account??"acct_1Ujciy6Y3OnFo1tH"},
  async invoice(){apiCalls.invoice++;outage("invoice");return {...inv,...x.invoice}},
  async invoiceLines(){outage("lines");return x.lines??[line]},
  async invoicePayments(){apiCalls.payment++;outage("payments");return x.payments??[pay]},
  async subscription(){outage("subscription");return {...subscription,...x.sub}},
  async customer(){outage("customer");return {...customer,...x.cust}},
  async intent(){outage("intent");return {...intent,...x.intent}},
  async charge(){outage("charge");return {...charge,...x.charge}},
  async price(){outage("price");return {...price,...x.price}},
  async product(){outage("product");return {...product,...x.product}},
 };
 const ledger:RecurringTestLedger={
  async boundUser(){outage("boundUser");return x.user===undefined?userId:x.user},
  async record(record){
   outage("record");apiCalls.record++;
   ensure(record.planId===r.id,"wrong plan stored");
   ensure(record.amountMinor===r.amount,"wrong amount stored");
   ensure(record.invoiceId===invoiceId,"wrong invoice identifier stored");
   ensure(record.periodStart===new Date(r.periodStart*1000).toISOString(),
    "wrong billing period start stored");
   ensure(record.periodEnd===new Date(r.periodEnd*1000).toISOString(),
    "wrong billing period end stored");
   return x.result??"recorded";
  },
 };
 return {reader,ledger,apiCalls,inv,line,pay,subscription,customer,intent,charge,price,product};
}
async function denies(variant:Variant,x:Changes,label:string){
 const f=fixture(variant,x);
 const result=await assess(event,f.reader,f.ledger,now);
 ensure(result.status==="blocked"&&!result.acknowledge&&!result.grantAccess
  &&!result.adultAccess,label+" unexpectedly allowed");
 ensure(f.apiCalls.record===0,label+" wrote an unverified invoice");
 ensure(paidPassHttpResponse(result,{}).status===503,label+" acknowledged");
}
for(const variant of ["monthly","annual"] as Variant[]){
 Deno.test("paid "+variant+" invoice is ID-deduped and never grants access",async()=>{
  const r=fixture(variant);
  const outcome=await assess(event,r.reader,r.ledger,now);
  ensure(outcome.status==="recorded"&&outcome.acknowledge,
   variant+" paid invoice not recorded");
  ensure(r.apiCalls.record===1&&!outcome.grantAccess&&!outcome.adultAccess,
   "unexpected access");
  ensure(paidPassHttpResponse(outcome,{}).status===200,"receipt not acknowledged");
 });
 Deno.test("same "+variant+" invoice with different event ID is idempotent",async()=>{
  const r=fixture(variant,{result:"already_recorded"});
  const out=await assess({...event,eventId:"evt_DifferentInvoiceEvent"},
    r.reader,r.ledger,now);
  ensure(out.status==="already_recorded"&&out.acknowledge,"duplicate invoice");
 });
 Deno.test(variant+" billing origin, amount, tax and discount must be exact",async()=>{
  const f=fixture(variant);
  const inputs:Partial<SubscriptionInvoice>[]=[
   {livemode:true},{status:"open"},{paid:false},{paidOutOfBand:true},
   {billingReason:"manual"},{billingReason:"subscription_update"},
   {customerId:"cus_OTHER"},{subscriptionId:"sub_OTHER"},
   {currency:"usd"},{amountDue:0},{amountPaid:0},{amountRemaining:1},
   {amountOverpaid:1},{amountPaidOutOfBand:1},
   {total:0},{subtotal:0},{totalTax:1},{totalDiscount:1},
   {automaticTaxEnabled:true},{collectionMethod:"send_invoice"},
  ];
  for(const invoice of inputs)await denies(variant,{invoice},
   "bad invoice "+JSON.stringify(invoice));
 });
 Deno.test(variant+" price, billing periods, proration or extra items blocked",async()=>{
  const f=fixture(variant);
  for(const lines of [
   [],[f.line,f.line],[{...f.line,quantity:2}],
   [{...f.line,amount:99}],[{...f.line,proration:true}],
   [{...f.line,livemode:true}],[{...f.line,periodEnd:f.line.periodEnd+86400}],
   [{...f.line,subscriptionId:"sub_OTHER"}],
   [{...f.line,priceId:"price_OTHER"}],
  ])await denies(variant,{lines},"line "+JSON.stringify(lines));
  for(const payments of [
   [],[f.pay,f.pay],[{...f.pay,status:"unpaid"}],
   [{...f.pay,amountPaid:0}],[{...f.pay,paymentIntentId:null}],
  ])await denies(variant,{payments},"payment "+JSON.stringify(payments));
 });
 Deno.test(variant+" canceled, past_due, paused, altered subscription rejected",async()=>{
  const f=fixture(variant);
  for(const sub of [
   {status:"canceled"},{status:"past_due"},{status:"trialing"},
   {livemode:true},{customerId:"cus_OTHER"},{canceledAt:10},
   {cancelAtPeriodEnd:true},{pauseCollection:true},
   {items:[]},{items:[f.subscription.items[0],f.subscription.items[0]]},
   {items:[{...f.subscription.items[0],periodEnd:f.line.periodEnd+1000}]},
   {metadata:{...f.subscription.metadata,adult_access:"true"}},
   {metadata:{...f.subscription.metadata,viralquiz_plan_id:"other"}},
  ] as Partial<RecurringSubscription>[])
   await denies(variant,{sub},"subscription "+JSON.stringify(sub));
 });
 Deno.test(variant+" refund/chargeback and Stripe/customer identity denied",async()=>{
  const f=fixture(variant);
  for(const charge of [
   {livemode:true},{paid:false},{refunded:true},{disputed:true},
   {amountRefunded:1},{amount:0},{status:"failed"},
   {currency:"usd"},{intentId:"pi_OTHER"},
  ] as Partial<RecurringCharge>[])
   await denies(variant,{charge},"charge "+JSON.stringify(charge));
  for(const cust of [
   {livemode:true},{deleted:true},{id:"cus_OTHER"},
   {metadata:{...f.customer.metadata,adult_access:"true"}},
   {metadata:{...f.customer.metadata,viralquiz_user_id:"different"}},
  ] as Partial<RecurringCustomer>[])
   await denies(variant,{cust},"customer "+JSON.stringify(cust));
  await denies(variant,{user:null},"unbound");
  await denies(variant,{user:"dea27442-efab-4eb4-b96e-c374074cfafa"},"cross-user");
  await denies(variant,{account:"acct_OTHER"},"wrong Stripe account");
 });
 Deno.test(variant+" any Stripe/API/DB fault remains retryable",async()=>{
  for(const fail of [
   "account","invoice","lines","payments","subscription","customer",
   "intent","charge","price","product","boundUser","record",
  ])await denies(variant,{fail},fail);
 });
}
Deno.test("live and unexpected invoice events are rejected before Stripe API",async()=>{
 for(const invalid of [
  {...event,livemode:true},{...event,eventType:"invoice.payment_failed"},
  {...event,invoiceId:"in_!"},{...event,eventId:"oops"},
 ]){
  const f=fixture();
  const r=await assess(invalid,f.reader,f.ledger,now);
  ensure(r.status==="blocked"&&!r.acknowledge&&f.apiCalls.invoice===0,
    JSON.stringify(invalid));
 }
});
