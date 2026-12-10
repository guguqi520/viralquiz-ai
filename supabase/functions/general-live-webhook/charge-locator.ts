/** Read-only discovery of the exact checkout/invoice behind a signed charge event.
 * A locator is NOT evidence of ownership or entitlement. Always pass it through
 * reconcileLiveChargeNegative with the independent private ownership reader.
 * Never trust metadata, a client locator, or the first item of a paginated list.
 */
import type Stripe from "npm:stripe@22.0.0";
import {directLiveEvent,LIVE_ACCOUNT} from "./transport.ts";
import {reconcileLiveChargeNegative,makeChargeNegativeReads} from "./charge-suppression.ts";
import type {PrivatePassOwnership} from "./pass-evidence.ts";
import type {PrivateInvoiceOwnership} from "./subscription-evidence.ts";

type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const oid=(v:unknown)=>typeof v==="string"?v:row(v).id;
const id=(v:unknown,p:string):v is string=>typeof v==="string"&&new RegExp("^"+p+"[A-Za-z0-9]+$").test(v);
type Locator={checkout:string;invoice?:never}|{invoice:string;checkout?:never};
type Decision={status:"blocked";reason:string;acknowledge:false;grantAccess:false;adultAccess:false}|
 {status:"locator_only";locator:Locator;acknowledge:false;grantAccess:false;adultAccess:false};
const blocked=(reason:string):Decision&{status:"blocked"}=>({status:"blocked",reason,acknowledge:false,grantAccess:false,adultAccess:false});
export interface ChargeLocatorReads{
 account():Promise<unknown>;
 charge(id:string):Promise<unknown>;
 sessions(intent:string):Promise<unknown>;
 invoicePayments(intent:string):Promise<unknown>;
}
export function makeChargeLocatorReads(s:Stripe):ChargeLocatorReads{
 return {account:()=>s.accounts.retrieve(null),charge:id=>s.charges.retrieve(id),
 sessions:intent=>s.checkout.sessions.list({payment_intent:intent,limit:2}),
 invoicePayments:intent=>s.invoicePayments.list({payment:{type:"payment_intent",payment_intent:intent},limit:2})};
}
function completeList(v:unknown):unknown[]|null{
 const r=row(v);
 return r.object==="list"&&r.has_more===false&&Array.isArray(r.data)&&r.data.length<=1?r.data:null;
}
export async function locateLiveCharge(signed:unknown,api:ChargeLocatorReads):Promise<Decision>{
 const e=row(signed),snap=row(row(e.data).object),refund=e.type==="charge.refunded";
 if(!directLiveEvent(signed)||(!refund&&e.type!=="charge.dispute.created")||
  snap.livemode!==true||snap.object!==(refund?"charge":"dispute"))
  return blocked("unsupported_charge_event");
 const chargeId=refund?snap.id:oid(snap.charge);
 if(!id(chargeId,"ch_")||(!refund&&!id(snap.id,"dp_")))return blocked("invalid_charge_reference");
 try{
  if(row(await api.account()).id!==LIVE_ACCOUNT)return blocked("merchant_mismatch");
  const ch=row(await api.charge(chargeId)),pi=oid(ch.payment_intent),customer=oid(ch.customer);
  if(ch.id!==chargeId||ch.object!=="charge"||ch.livemode!==true||
   !id(pi,"pi_")||!id(customer,"cus_")||
   (refund&&(oid(snap.payment_intent)!==pi||oid(snap.customer)!==customer))||
   (!refund&&oid(snap.payment_intent)!==pi))return blocked("charge_reference_mismatch");
  const [sr,ir]=await Promise.all([api.sessions(pi),api.invoicePayments(pi)]);
  const sessions=completeList(sr),payments=completeList(ir);
  if(!sessions||!payments||sessions.length+payments.length!==1)
   return blocked("ambiguous_or_incomplete_payment_location");
  let locator:Locator;
  if(sessions.length===1){
   const s=row(sessions[0]);
   if(s.object!=="checkout.session"||s.livemode!==true||s.mode!=="payment"||
    s.status!=="complete"||s.payment_status!=="paid"||!id(s.id,"cs_live_")||
    oid(s.payment_intent)!==pi||oid(s.customer)!==customer)
    return blocked("checkout_location_mismatch");
   locator={checkout:s.id};
  }else{
   const p=row(payments[0]),payment=row(p.payment),invoice=oid(p.invoice);
   if(p.object!=="invoice_payment"||p.livemode!==true||!id(p.id,"inpay_")||
    p.status!=="paid"||payment.type!=="payment_intent"||oid(payment.payment_intent)!==pi||
    !id(invoice,"in_"))return blocked("invoice_location_mismatch");
   locator={invoice};
  }
  return {status:"locator_only",locator,acknowledge:false,grantAccess:false,adultAccess:false};
 }catch{return blocked("provider_location_unavailable");}
}
/** Trusted server composition. No network write, RPC, grant, or acknowledgment.
 * The signed event must already have passed HMAC transport verification.
 * Private ownership remains independently validated by the existing reconciler.
 */
export async function reconcileLocatedLiveCharge(signed:unknown,stripe:Stripe,
 owner:PrivatePassOwnership&PrivateInvoiceOwnership,now:number){
 const location=await locateLiveCharge(signed,makeChargeLocatorReads(stripe));
 if(location.status==="blocked")return location;
 return reconcileLiveChargeNegative(signed,makeChargeNegativeReads(stripe),owner,location.locator,now);
}
