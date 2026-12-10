import {privateServerKey} from "./private-server-key.ts";
import Stripe from "npm:stripe@22.0.0";
import {verifySubscriptionNegative} from "./subscription-negative-policy.ts";
const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
const ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
const id=(v:unknown):string|null=>{
 if(typeof v==="string")return v;
 return v&&typeof v==="object"&&"id" in v&&typeof (v as {id?:unknown}).id==="string"?
  (v as {id:string}).id:null;
};
const field=(v:unknown,key:string):unknown=>
 v&&typeof v==="object"?(v as Record<string,unknown>)[key]:undefined;
const number=(v:unknown):number=>typeof v==="number"?v:-1;
async function rpc(fn:string,args:Record<string,unknown>):Promise<unknown>{
 const root=Deno.env.get("SUPABASE_URL")??"";
 const key=privateServerKey();
 if(root!==BASE||key.length<24)throw Error("Private TEST ledger unavailable");
 const res=await fetch(BASE+"/rest/v1/rpc/"+fn,{
  method:"POST",cache:"no-store",
  headers:{"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"},
  body:JSON.stringify(args)
 });
 if(!res.ok)throw Error("Private TEST ledger not verified");
 return res.json();
}
/** This handler is called only AFTER Stripe's signed event verification.
 * No new Checkout or subscription is ever created here.
 */
export async function reconcileSubscriptionNegative(
 event:{id:string;type:string;livemode:boolean;chargeId:string},
 stripe:Stripe
):Promise<"recorded"|"already_recorded"|"blocked">{
 if(event.livemode!==false||
    !["charge.refunded","charge.dispute.created"].includes(event.type)||
    !/^ch_[A-Za-z0-9]+$/.test(event.chargeId)||
    !/^evt_[A-Za-z0-9]{8,}$/.test(event.id))return "blocked";
 try{
  const account=await stripe.accounts.retrieve(null);
  if(account.id!==ACCOUNT)return "blocked";
  const charge=await stripe.charges.retrieve(event.chargeId);
  if(charge.livemode!==false||![999,7999].includes(charge.amount))return "blocked";
  const intentId=id(charge.payment_intent),customerId=id(charge.customer);
  if(!intentId||!customerId)return "blocked";
  const [intent,payments]=await Promise.all([
   stripe.paymentIntents.retrieve(intentId),
   stripe.invoicePayments.list({
    payment:{type:"payment_intent",payment_intent:intentId},limit:2
   })
  ]);
  if(payments.has_more||payments.data.length!==1)return "blocked";
  const payment=payments.data[0];
  const invoiceId=id(payment.invoice);
  if(!invoiceId||payment.status!=="paid"||payment.amount_paid!==charge.amount)return "blocked";
  const invoice=await stripe.invoices.retrieve(invoiceId);
  const subId=id(field(field(invoice.parent,"subscription_details"),"subscription"));
  if(!subId)return "blocked";
  const [sub,customer]=await Promise.all([
   stripe.subscriptions.retrieve(subId),stripe.customers.retrieve(customerId)
  ]);
  if(customer.deleted||sub.items.has_more||sub.items.data.length!==1)return "blocked";
  const item=sub.items.data[0];
  const boundUser=await rpc("general_test_bound_user_for_customer",{
    p_customer_id:customerId
  });
  const user=typeof boundUser==="string"?boundUser:null;
  if(!user)return "blocked";
  const existing=await rpc("vq_general_test_invoice_charge_matches_v1",{
    p_user_id:user,p_invoice_id:invoiceId,p_customer_id:customerId,
    p_subscription_id:subId,p_charge_id:charge.id
  });
  const result=verifySubscriptionNegative({
   eventId:event.id,eventType:event.type as "charge.refunded"|"charge.dispute.created",
   eventLive:event.livemode,chargeId:charge.id,chargeLive:charge.livemode,
   chargePaid:charge.paid,chargeStatus:charge.status,chargeAmount:charge.amount,
   chargeCurrency:charge.currency,chargeRefundedAmount:charge.amount_refunded,
   chargeDisputed:charge.disputed,chargeIntent:intentId,chargeCustomer:customerId,
   intentId:intent.id,intentLive:intent.livemode,intentStatus:intent.status,
   intentAmount:intent.amount_received,intentCustomer:id(intent.customer),
   intentCharge:id(intent.latest_charge),
   invoiceId:invoice.id,invoiceLive:invoice.livemode,invoiceStatus:invoice.status??"",
   invoiceAmountPaid:invoice.amount_paid,invoiceCurrency:invoice.currency,
   invoiceCustomer:id(invoice.customer),invoiceSubscription:subId,
   invoicePaymentStatus:payment.status,
   subscriptionId:sub.id,subscriptionLive:sub.livemode,
   subscriptionCustomer:id(sub.customer),subscriptionPrice:item.price.id,
   subscriptionProduct:id(item.price.product)??"",subscriptionQuantity:item.quantity??0,
   subscriptionMetadata:sub.metadata,
   customerId:customer.id,customerLive:customer.livemode,customerMetadata:customer.metadata,
   boundUserId:user,priorVerifiedInvoice:existing===true
  });
  if(!result.ok)return "blocked";
  const saved=await rpc("general_test_record_membership_suppression",{
   p_event_id:event.id,p_user_id:result.userId,p_customer_id:customerId,
   p_subscription_id:subId,p_source_type:result.sourceType,
   p_source_object_id:charge.id
  });
  return saved==="recorded"||saved==="already_recorded"?saved:"blocked";
 }catch{return "blocked";}
}
