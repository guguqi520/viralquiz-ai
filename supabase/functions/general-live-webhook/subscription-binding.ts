/** Original recurring Checkout ownership evidence. Server-only, read-only.
 * Candidate for an immutable private binding, NOT paid-period evidence.
 * HMAC verification is the caller's responsibility. No DB writes or grants.
 */
import type Stripe from "npm:stripe@22.0.0";
import {directLiveEvent,LIVE_ACCOUNT} from "./transport.ts";
import type {PrivatePassOwnership} from "./pass-evidence.ts";
import type {PrivateInvoiceOwnership} from "./subscription-evidence.ts";
const rules={
 general_premium_monthly:{price:"price_1Ukjbn6Y3OnFo1tHtILgD77t",product:"prod_VmIBKMsCRI59Iw",amount:999,interval:"month"},
 general_premium_annual:{price:"price_1Ukjbp6Y3OnFo1tHLn93KS8w",product:"prod_VmICF9hA8gtdYN",amount:7999,interval:"year"},
} as const;
type Plan=keyof typeof rules;
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const oid=(v:unknown)=>typeof v==="string"?v:row(v).id;
const id=(v:unknown,p:string):v is string=>typeof v==="string"&&new RegExp("^"+p+"[A-Za-z0-9]+$").test(v);
const epoch=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0&&v<253402041600;
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const plan=(v:unknown):v is Plan=>typeof v==="string"&&Object.hasOwn(rules,v);
const scope=(v:unknown)=>row(v).content_bank==="general_content"&&row(v).adult_access==="false";
const metadata=(v:unknown,user:string,p?:Plan)=>scope(v)&&row(v).environment==="live"&&row(v).viralquiz_user_id===user&&(p===undefined||row(v).viralquiz_plan_id===p);
const single=(v:unknown):Row=>{const r=row(v);return r.has_more===false&&Array.isArray(r.data)&&r.data.length===1?row(r.data[0]):{};};
export interface BindingReads{
 account():Promise<unknown>;
 session(id:string):Promise<unknown>;
 lines(id:string):Promise<unknown>;
 subscription(id:string):Promise<unknown>;
 customer(id:string):Promise<unknown>;
 price(id:string):Promise<unknown>;
 product(id:string):Promise<unknown>;
}
export function makeBindingReads(s:Stripe):BindingReads{
 return {account:()=>s.accounts.retrieve(null),session:id=>s.checkout.sessions.retrieve(id),
 lines:id=>s.checkout.sessions.listLineItems(id,{limit:10}),subscription:id=>s.subscriptions.retrieve(id),
 customer:id=>s.customers.retrieve(id),price:id=>s.prices.retrieve(id),product:id=>s.products.retrieve(id)};
}
type Binding={user_id:string;stripe_customer_id:string;stripe_subscription_id:string;
 stripe_checkout_id:string;stripe_price_id:string;plan_id:Plan;adult_access:false};
type Decision={status:"blocked";reason:string;acknowledge:false;grantAccess:false;adultAccess:false}|
 {status:"binding_evidence_only";binding:Binding;acknowledge:false;grantAccess:false;adultAccess:false};
const blocked=(reason:string):Decision=>({status:"blocked",reason,acknowledge:false,grantAccess:false,adultAccess:false});
export async function reconcileSubscriptionBinding(signed:unknown,api:BindingReads,
 owner:PrivatePassOwnership&PrivateInvoiceOwnership,now:number):Promise<Decision>{
 const e=row(signed),snap=row(row(e.data).object);
 const checkout=snap.id,customer=oid(snap.customer),sub=oid(snap.subscription);
 if(!directLiveEvent(signed)||e.type!=="checkout.session.completed"||
 !epoch(e.created)||!epoch(now)||e.created>now||snap.object!=="checkout.session"||
 snap.livemode!==true||snap.mode!=="subscription"||snap.status!=="complete"||
 snap.payment_status!=="paid"||!id(checkout,"cs_live_")||!id(customer,"cus_")||!id(sub,"sub_"))
 return blocked("signed_checkout_mismatch");
 try{
  if(row(await api.account()).id!==LIVE_ACCOUNT)return blocked("merchant_mismatch");
  const [sr,lr,ur,cr,br,rr,existing]=await Promise.all([
   api.session(checkout),api.lines(checkout),api.subscription(sub),api.customer(customer),
   owner.binding(customer),owner.reservation(checkout),owner.subscriptionBinding(sub)]);
  const s=row(sr),line=single(lr),u=row(ur),c=row(cr),b=row(br),r=row(rr),user=s.client_reference_id,p=r.plan_id;
  if(!uuid(user)||!plan(p))return blocked("private_owner_or_plan_missing");
  const rule=rules[p];
  if(b.user_id!==user||b.stripe_customer_id!==customer||b.stripe_account_id!==LIVE_ACCOUNT||
   r.user_id!==user||r.stripe_customer_id!==customer||r.stripe_checkout_id!==checkout||
   r.stripe_price_id!==rule.price||r.adult_access!==false)return blocked("private_reservation_mismatch");
  if(s.id!==checkout||s.object!=="checkout.session"||s.livemode!==true||s.mode!=="subscription"||
   s.status!=="complete"||s.payment_status!=="paid"||oid(s.customer)!==customer||oid(s.subscription)!==sub||
   snap.client_reference_id!==user||!metadata(s.metadata,user,p)||s.currency!=="aud"||
   s.amount_subtotal!==rule.amount||s.amount_total!==rule.amount||
   row(s.total_details).amount_discount!==0||row(s.total_details).amount_tax!==0||
   line.quantity!==1||line.currency!=="aud"||line.amount_total!==rule.amount||
   row(line.price).id!==rule.price||oid(row(line.price).product)!==rule.product)
   return blocked("checkout_scope_mismatch");
  const item=single(u.items);
  if(u.id!==sub||u.object!=="subscription"||u.livemode!==true||oid(u.customer)!==customer||
   u.status!=="active"||u.collection_method!=="charge_automatically"||u.pause_collection!==null||
   !metadata(u.metadata,user,p)||!id(item.id,"si_")||item.quantity!==1||
   row(item.price).id!==rule.price||oid(row(item.price).product)!==rule.product||
   c.id!==customer||c.object!=="customer"||c.livemode!==true||c.deleted===true||!metadata(c.metadata,user))
   return blocked("subscription_or_customer_mismatch");
  const [pr,prod]=await Promise.all([api.price(rule.price),api.product(rule.product)]);
  const price=row(pr),product=row(prod),rec=row(price.recurring);
  if(price.id!==rule.price||price.livemode!==true||oid(price.product)!==rule.product||
   price.currency!=="aud"||price.unit_amount!==rule.amount||price.type!=="recurring"||
   price.billing_scheme!=="per_unit"||price.tax_behavior!=="unspecified"||rec.interval!==rule.interval||
   rec.interval_count!==1||rec.usage_type!=="licensed"||!scope(price.metadata)||
   row(price.metadata).viralquiz_plan_id!==p||product.id!==rule.product||product.livemode!==true||
   !scope(product.metadata)||row(product.metadata).viralquiz_plan_id!==p)
   return blocked("catalog_mismatch");
  const binding:Binding={user_id:user,stripe_customer_id:customer,stripe_subscription_id:sub,
   stripe_checkout_id:checkout,stripe_price_id:rule.price,plan_id:p,adult_access:false};
  // Missing must be explicit null from a trusted reader, never a failed read.
  if(existing!==null&&Object.entries(binding).some(([key,value])=>row(existing)[key]!==value))
   return blocked("immutable_binding_conflict");
  return {status:"binding_evidence_only",binding,acknowledge:false,grantAccess:false,adultAccess:false};
 }catch{return blocked("provider_or_private_read_unavailable");}
}
