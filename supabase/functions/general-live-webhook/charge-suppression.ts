/** Refund/dispute evidence only. Never acknowledges, writes, or grants.
 * A trusted worker must locate the original private checkout or invoice.
 * Provider metadata alone cannot identify an entitlement to suppress.
 */
import type Stripe from "npm:stripe@22.0.0";
import {directLiveEvent,LIVE_ACCOUNT} from "./transport.ts";
import {PASS_PLAN,PASS_PRICE,PASS_PRODUCT} from "./pass-evidence.ts";
import type {PrivatePassOwnership} from "./pass-evidence.ts";
import type {PrivateInvoiceOwnership} from "./subscription-evidence.ts";
const plans={
 [PASS_PLAN]:{price:PASS_PRICE,product:PASS_PRODUCT,amount:299},
 general_premium_monthly:{price:"price_1Ukjbn6Y3OnFo1tHtILgD77t",product:"prod_VmIBKMsCRI59Iw",amount:999},
 general_premium_annual:{price:"price_1Ukjbp6Y3OnFo1tHLn93KS8w",product:"prod_VmICF9hA8gtdYN",amount:7999},
} as const;
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const oid=(v:unknown)=>typeof v==="string"?v:row(v).id;
const id=(v:unknown,p:string):v is string=>typeof v==="string"&&new RegExp("^"+p+"[A-Za-z0-9]+$").test(v);
const epoch=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0&&v<253402041600;
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const one=(v:unknown):Row=>{const p=row(v);return p.has_more===false&&Array.isArray(p.data)&&p.data.length===1?row(p.data[0]):{};};
const scope=(v:unknown,user:string)=>row(v).content_bank==="general_content"&&row(v).adult_access==="false"&&row(v).environment==="live"&&row(v).viralquiz_user_id===user;
type Locator={checkout:string;invoice?:never}|{invoice:string;checkout?:never};
export interface ChargeNegativeReads{
 account():Promise<unknown>;
 charge(id:string):Promise<unknown>;
 dispute(id:string):Promise<unknown>;
 intent(id:string):Promise<unknown>;
 customer(id:string):Promise<unknown>;
 session(id:string):Promise<unknown>;
 sessionLines(id:string):Promise<unknown>;
 invoice(id:string):Promise<unknown>;
 invoiceLines(id:string):Promise<unknown>;
 invoicePayments(id:string):Promise<unknown>;
}
export function makeChargeNegativeReads(s:Stripe):ChargeNegativeReads{
 return {account:()=>s.accounts.retrieve(null),charge:id=>s.charges.retrieve(id),
 dispute:id=>s.disputes.retrieve(id),intent:id=>s.paymentIntents.retrieve(id),
 customer:id=>s.customers.retrieve(id),session:id=>s.checkout.sessions.retrieve(id),
 sessionLines:id=>s.checkout.sessions.listLineItems(id,{limit:10}),
 invoice:id=>s.invoices.retrieve(id),invoiceLines:id=>s.invoices.listLineItems(id,{limit:10}),
 invoicePayments:id=>s.invoicePayments.list({invoice:id,limit:10})};
}
type Args={p_event_id:string;p_event_type:"charge.refunded"|"charge.dispute.created";
 p_created_at:string;p_user_id:string;p_customer:string;p_plan:null;p_price:null;
 p_checkout:string|null;p_subscription:null;p_invoice:string|null;
 p_start:null;p_end:null;p_reason:"refund"|"dispute"};
type Decision={status:"blocked";reason:string;acknowledge:false;grantAccess:false;adultAccess:false}|
 {status:"suppression_evidence_only";args:Args;acknowledge:false;grantAccess:false;adultAccess:false};
const blocked=(reason:string):Decision=>({status:"blocked",reason,acknowledge:false,grantAccess:false,adultAccess:false});
export async function reconcileLiveChargeNegative(
 signed:unknown,api:ChargeNegativeReads,owner:PrivatePassOwnership&PrivateInvoiceOwnership,
 locator:Locator,now:number
):Promise<Decision>{
 const e=row(signed),snap=row(row(e.data).object),type=e.type,refund=type==="charge.refunded";
 if(!directLiveEvent(signed)||!id(e.id,"evt_")||!epoch(e.created)||!epoch(now)||e.created>now||
  (!refund&&type!=="charge.dispute.created")||snap.livemode!==true||
  (refund?snap.object!=="charge":snap.object!=="dispute"))return blocked("event_mismatch");
 const chargeId=refund?snap.id:oid(snap.charge);
 if(!id(chargeId,"ch_")||(!refund&&!id(snap.id,"dp_")))return blocked("charge_id_mismatch");
 const target=row(locator),checkout=target.checkout,invoice=target.invoice;
 if(!(id(checkout,"cs_live_")&&invoice===undefined)&&!(id(invoice,"in_")&&checkout===undefined))
  return blocked("private_locator_missing");
 try{
  if(row(await api.account()).id!==LIVE_ACCOUNT)return blocked("merchant_mismatch");
  const ch=row(await api.charge(chargeId)),pi=oid(ch.payment_intent),customer=oid(ch.customer);
  if(ch.id!==chargeId||ch.object!=="charge"||ch.livemode!==true||ch.status!=="succeeded"||
   ch.paid!==true||ch.captured!==true||!id(pi,"pi_")||!id(customer,"cus_")||
   ch.currency!=="aud"||row(ch.payment_method_details).type!=="card"||
   !epoch(ch.created)||ch.created>e.created||
   (refund&&(oid(snap.customer)!==customer||oid(snap.payment_intent)!==pi||
    typeof snap.amount_refunded!=="number"||snap.amount_refunded<=0||
    typeof ch.amount_refunded!=="number"||ch.amount_refunded<snap.amount_refunded||!Number.isSafeInteger(ch.amount_refunded))))
   return blocked("charge_mismatch");
  if(!refund){
   const d=row(await api.dispute(snap.id as string));
   if(d.id!==snap.id||d.object!=="dispute"||d.livemode!==true||oid(d.charge)!==chargeId||
    oid(d.payment_intent)!==pi||d.currency!=="aud"||!epoch(d.created)||d.created>e.created||
    !["needs_response","under_review","lost"].includes(String(d.status))||ch.disputed!==true||
    typeof d.amount!=="number"||!Number.isSafeInteger(d.amount)||d.amount<=0||
    typeof ch.amount!=="number"||d.amount>ch.amount)return blocked("dispute_not_confirmed");
  }
  const [iRaw,cRaw,bRaw]=await Promise.all([api.intent(pi),api.customer(customer),owner.binding(customer)]);
  const i=row(iRaw),c=row(cRaw),b=row(bRaw),user=b.user_id;
  if(!uuid(user)||b.stripe_customer_id!==customer||b.stripe_account_id!==LIVE_ACCOUNT||
   c.id!==customer||c.object!=="customer"||c.livemode!==true||c.deleted===true||!scope(c.metadata,user)||
   i.id!==pi||i.object!=="payment_intent"||i.livemode!==true||oid(i.customer)!==customer||
   oid(i.latest_charge)!==chargeId||i.status!=="succeeded"||i.currency!=="aud"||
   i.amount!==ch.amount||i.amount_received!==ch.amount||ch.amount_captured!==ch.amount||
   (refund&&Number(ch.amount_refunded)>Number(ch.amount)))return blocked("payment_owner_mismatch");
  if(id(checkout,"cs_live_")){
   const [sr,lr,rr]=await Promise.all([api.session(checkout),api.sessionLines(checkout),owner.reservation(checkout)]);
   const s=row(sr),line=one(lr),r=row(rr),rule=plans[PASS_PLAN];
   if(r.user_id!==user||r.stripe_customer_id!==customer||r.stripe_checkout_id!==checkout||
    r.plan_id!==PASS_PLAN||r.stripe_price_id!==rule.price||r.adult_access!==false||
    s.id!==checkout||s.object!=="checkout.session"||s.livemode!==true||s.mode!=="payment"||
    s.status!=="complete"||oid(s.customer)!==customer||oid(s.payment_intent)!==pi||
    s.client_reference_id!==user||row(s.metadata).content_bank!=="general_content"||
    row(s.metadata).adult_access!=="false"||row(s.metadata).environment!=="live"||
    row(s.metadata).viralquiz_plan_id!==PASS_PLAN||s.currency!=="aud"||s.amount_total!==rule.amount||
    ch.amount!==rule.amount||row(line.price).id!==rule.price||oid(row(line.price).product)!==rule.product||
    line.quantity!==1||line.amount_total!==rule.amount)return blocked("checkout_scope_mismatch");
  }else if(id(invoice,"in_")){
   const [ir,lr,pr]=await Promise.all([api.invoice(invoice),api.invoiceLines(invoice),api.invoicePayments(invoice)]);
   const inv=row(ir),line=one(lr),pay=one(pr),parent=row(inv.parent);
   const sub=oid(row(parent.subscription_details).subscription);
   if(parent.type!=="subscription_details"||!id(sub,"sub_"))return blocked("invoice_subscription_missing");
   const sb=row(await owner.subscriptionBinding(sub)),p=sb.plan_id;
   if(p!=="general_premium_monthly"&&p!=="general_premium_annual")return blocked("subscription_plan_mismatch");
   const rule=plans[p],pricing=row(row(line.pricing).price_details),detail=row(row(line.parent).subscription_item_details);
   if(sb.user_id!==user||sb.stripe_customer_id!==customer||sb.stripe_subscription_id!==sub||
    sb.stripe_price_id!==rule.price||sb.adult_access!==false||!id(sb.stripe_checkout_id,"cs_live_")||
    inv.id!==invoice||inv.object!=="invoice"||inv.livemode!==true||inv.status!=="paid"||
    oid(inv.customer)!==customer||inv.currency!=="aud"||inv.amount_paid!==rule.amount||ch.amount!==rule.amount||
    line.livemode!==true||row(line.parent).type!=="subscription_item_details"||
    oid(detail.subscription)!==sub||detail.proration!==false||pricing.price!==rule.price||
    pricing.product!==rule.product||line.quantity!==1||line.amount!==rule.amount||
    pay.livemode!==true||oid(pay.invoice)!==invoice||pay.status!=="paid"||pay.currency!=="aud"||
    pay.amount_paid!==rule.amount||row(pay.payment).type!=="payment_intent"||
    oid(row(pay.payment).payment_intent)!==pi)return blocked("invoice_scope_mismatch");
  }else return blocked("private_locator_missing");
  return {status:"suppression_evidence_only",acknowledge:false,grantAccess:false,adultAccess:false,args:{
   p_event_id:e.id,p_event_type:type,p_created_at:new Date(e.created*1000).toISOString(),
   p_user_id:user,p_customer:customer,p_plan:null,p_price:null,p_checkout:typeof checkout==="string"?checkout:null,
   p_subscription:null,p_invoice:typeof invoice==="string"?invoice:null,p_start:null,p_end:null,p_reason:refund?"refund":"dispute"}};
 }catch{return blocked("provider_or_private_read_unavailable");}
}
