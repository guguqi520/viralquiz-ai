/** Server-only, read-only verification for an ordinary LIVE three-day pass.
 * Input must come from the already HMAC-verified direct-account webhook.
 * No HTTP endpoint, checkout creation, acknowledgement, database write or grant.
 * The private ownership reader must not be implemented using browser assertions.
 */
import type Stripe from "npm:stripe@22.0.0";
import {directLiveEvent,LIVE_ACCOUNT} from "./transport.ts";

export const PASS_PLAN="general_pass_3d";
export const PASS_PRICE="price_1Ukjbl6Y3OnFo1tHua6zVpMY";
export const PASS_PRODUCT="prod_VmIBZ66BrEcaJe";
const AMOUNT=299;
const DAY=86400;
type Row=Record<string,unknown>;
const row=(x:unknown):Row=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Row:{};
const id=(x:unknown,prefix:string):x is string=>typeof x==="string"&&new RegExp("^"+prefix+"[A-Za-z0-9]+$").test(x);
const objectId=(x:unknown):unknown=>typeof x==="string"?x:row(x).id;
const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const epoch=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>0&&x<253402041600-3*DAY;
const same=(x:unknown,expected:unknown)=>objectId(x)===expected;
const scope=(x:unknown)=>{const m=row(x);return m.content_bank==="general_content"&&m.adult_access==="false";};
const planScope=(x:unknown)=>scope(x)&&row(x).viralquiz_plan_id===PASS_PLAN;
export interface LivePassReads {
 account():Promise<unknown>;
 session(id:string):Promise<unknown>;
 lines(id:string):Promise<unknown>;
 price(id:string):Promise<unknown>;
 product(id:string):Promise<unknown>;
 customer(id:string):Promise<unknown>;
 intent(id:string):Promise<unknown>;
 charge(id:string):Promise<unknown>;
}
/** Direct Stripe SDK GETs; no mutation methods exposed. */
export function makeLivePassReads(stripe:Stripe):LivePassReads{
 return {
  account:()=>stripe.accounts.retrieve(null),
  session:id=>stripe.checkout.sessions.retrieve(id),
  lines:id=>stripe.checkout.sessions.listLineItems(id,{limit:10}),
  price:id=>stripe.prices.retrieve(id),
  product:id=>stripe.products.retrieve(id),
  customer:id=>stripe.customers.retrieve(id),
  intent:id=>stripe.paymentIntents.retrieve(id),
  charge:id=>stripe.charges.retrieve(id),
 };
}
export interface PrivatePassOwnership {
 binding(customerId:string):Promise<unknown>;
 reservation(sessionId:string):Promise<unknown>;
}
export type StagingArgs={
 p_event_id:string;p_event_type:string;p_created_at:string;
 p_user_id:string;p_customer:string;p_plan:typeof PASS_PLAN;p_price:typeof PASS_PRICE;
 p_checkout:string;p_subscription:null;p_invoice:null;p_start:string;p_end:string;p_reason:null;
};
type Decision={status:"blocked";reason:string;acknowledge:false;grantAccess:false;adultAccess:false}|
 {status:"evidence_only";args:StagingArgs;acknowledge:false;grantAccess:false;adultAccess:false};
const blocked=(reason:string):Decision=>({status:"blocked",reason,acknowledge:false,grantAccess:false,adultAccess:false});

/** Only immediately paid, automatically captured card Checkout is supported.
 * Delayed payment and manually captured orders deliberately remain retryable.
 * The 72 hours start at the captured card charge creation, never delivery time.
 * This yields candidate staging args only; the owner-only atomic writer and
 * suppression ledger MUST independently reconcile before any future grant.
 */
export async function reconcileLivePassEvidence(
 signed:unknown,provider:LivePassReads,ownership:PrivatePassOwnership,nowSeconds:number,
):Promise<Decision>{
 const event=row(signed),snapshot=row(row(event.data).object);
 if(!directLiveEvent(signed)||!id(event.id,"evt_")||
    event.type!=="checkout.session.completed"||!epoch(event.created)||
    !epoch(nowSeconds)||event.created>nowSeconds||
    snapshot.object!=="checkout.session"||snapshot.livemode!==true||
    snapshot.mode!=="payment"||snapshot.payment_status!=="paid"||
    !id(snapshot.id,"cs_live_"))return blocked("unsupported_or_unpaid_signed_event");
 try{
  if(row(await provider.account()).id!==LIVE_ACCOUNT)return blocked("merchant_mismatch");
  const s=row(await provider.session(snapshot.id));
  const customerId=objectId(s.customer),intentId=objectId(s.payment_intent),userId=s.client_reference_id;
  const totals=row(s.total_details);
  if(s.id!==snapshot.id||s.object!=="checkout.session"||s.livemode!==true||
     s.status!=="complete"||s.mode!=="payment"||s.payment_status!=="paid"||
     !id(customerId,"cus_")||!id(intentId,"pi_")||!uuid(userId)||
     !same(snapshot.customer,customerId)||!same(snapshot.payment_intent,intentId)||
     !planScope(s.metadata)||row(s.metadata).environment!=="live"||
     s.amount_subtotal!==AMOUNT||s.amount_total!==AMOUNT||s.currency!=="aud"||
     totals.amount_discount!==0||totals.amount_shipping!==0||totals.amount_tax!==0||
     row(s.automatic_tax).enabled!==false)return blocked("checkout_mismatch");
  const [bindingValue,reservationValue]=await Promise.all([
   ownership.binding(customerId),ownership.reservation(snapshot.id)]);
  const binding=row(bindingValue),reservation=row(reservationValue);
  if(binding.user_id!==userId||binding.stripe_customer_id!==customerId||
     binding.stripe_account_id!==LIVE_ACCOUNT||
     reservation.user_id!==userId||reservation.stripe_customer_id!==customerId||
     reservation.stripe_checkout_id!==s.id||reservation.plan_id!==PASS_PLAN||
     reservation.stripe_price_id!==PASS_PRICE||reservation.adult_access!==false)
   return blocked("private_ownership_mismatch");
  const [lineValue,priceValue,productValue,customerValue,intentValue]=await Promise.all([
   provider.lines(snapshot.id),provider.price(PASS_PRICE),provider.product(PASS_PRODUCT),
   provider.customer(customerId),provider.intent(intentId)]);
  const page=row(lineValue),p=row(priceValue),product=row(productValue),c=row(customerValue),intent=row(intentValue);
  if(page.has_more!==false||!Array.isArray(page.data)||page.data.length!==1)
   return blocked("checkout_line_count");
  const line=row(page.data[0]);
  if(row(line.price).id!==PASS_PRICE||!same(row(line.price).product,PASS_PRODUCT)||
     line.quantity!==1||line.currency!=="aud"||line.amount_subtotal!==AMOUNT||line.amount_total!==AMOUNT||
     line.amount_discount!==0||line.amount_tax!==0)return blocked("checkout_line_mismatch");
  if(p.id!==PASS_PRICE||p.livemode!==true||p.active!==true||
     !same(p.product,PASS_PRODUCT)||p.type!=="one_time"||p.recurring!==null||
     p.billing_scheme!=="per_unit"||p.tax_behavior!=="unspecified"||p.currency!=="aud"||
     p.unit_amount!==AMOUNT||!planScope(p.metadata)||
     product.id!==PASS_PRODUCT||product.livemode!==true||product.active!==true||!planScope(product.metadata))
   return blocked("catalog_mismatch");
  if(c.id!==customerId||c.livemode!==true||c.deleted===true||!scope(c.metadata)||
     row(c.metadata).environment!=="live"||row(c.metadata).viralquiz_user_id!==userId)
   return blocked("provider_customer_mismatch");
  const chargeId=objectId(intent.latest_charge);
  if(intent.id!==intentId||intent.livemode!==true||intent.status!=="succeeded"||
     !same(intent.customer,customerId)||intent.capture_method!=="automatic"||
     intent.amount!==AMOUNT||intent.amount_received!==AMOUNT||intent.currency!=="aud"||
     !id(chargeId,"ch_"))return blocked("payment_intent_mismatch");
  const charge=row(await provider.charge(chargeId));
  if(charge.id!==chargeId||charge.livemode!==true||charge.status!=="succeeded"||
     charge.paid!==true||charge.captured!==true||charge.refunded!==false||
     charge.disputed!==false||charge.amount_refunded!==0||charge.amount!==AMOUNT||
     charge.amount_captured!==AMOUNT||charge.currency!=="aud"||
     !same(charge.customer,customerId)||!same(charge.payment_intent,intentId)||
     row(charge.payment_method_details).type!=="card"||!epoch(charge.created)||
     charge.created>event.created||charge.created>nowSeconds)
   return blocked("charge_or_suppression_mismatch");
  // An expired receipt remains historical evidence. It must never reset time.
  const iso=(t:number)=>new Date(t*1000).toISOString();
  return {status:"evidence_only",acknowledge:false,grantAccess:false,adultAccess:false,args:{
   p_event_id:event.id,p_event_type:"checkout.session.completed",p_created_at:iso(event.created),
   p_user_id:userId,p_customer:customerId,p_plan:PASS_PLAN,p_price:PASS_PRICE,
   p_checkout:snapshot.id,p_subscription:null,p_invoice:null,
   p_start:iso(charge.created),p_end:iso(charge.created+3*DAY),p_reason:null,
  }};
 }catch{return blocked("provider_or_private_read_unavailable");}
}
