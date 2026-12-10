/** Strict TEST-only Stripe Customer Portal policy.
 * The browser can never supply a Stripe customer or subscription identifier.
 * No production membership or Checkout permission is conferred here.
 */
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const id=(v:unknown,p:string)=>typeof v==="string"&&new RegExp("^"+p+"[A-Za-z0-9]+$").test(v);
const customerId=(v:unknown):unknown=>typeof v==="string"?v:row(v).id;
export const TEST_ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
export const PORTAL_CONFIG="bpc_1Ul5pE6Y3OnFo1tH8K4UhtGf";
export const TEST_MONTH_PRICE="price_1UkMGB6Y3OnFo1tHOvAEd9sB";
export const TEST_YEAR_PRICE="price_1UkMGD6Y3OnFo1tHq0iZDVBn";
const plans=new Set([TEST_MONTH_PRICE,TEST_YEAR_PRICE]);

export function verifiedPortalCustomer(v:unknown,wantedId:string,user:string):boolean{
 const c=row(v),m=row(c.metadata);
 return id(wantedId,"cus_")&&c.id===wantedId&&c.object==="customer"&&
  c.livemode===false&&c.deleted!==true&&
  m.viralquiz_user_id===user&&m.viralquiz_scope==="general_audience_only"&&
  m.adult_access==="false"&&m.environment==="test";
}
export function verifiedPortalConfig(v:unknown):boolean{
 const c=row(v),f=row(c.features),x=row(f.subscription_cancel);
 return c.id===PORTAL_CONFIG&&c.object==="billing_portal.configuration"&&
  c.livemode===false&&c.active===true&&
  row(f.invoice_history).enabled===true&&
  row(f.payment_method_update).enabled===true&&
  x.enabled===true&&x.mode==="at_period_end"&&
  row(f.subscription_update).enabled===false;
}
export function verifiedPortalSubscriptions(v:unknown,customer:string,user:string):boolean{
 const result=row(v),entries=result.data;
 if(result.object!=="list"||result.has_more!==false||
    !Array.isArray(entries)||entries.length===0||entries.length>100)return false;
 return entries.every(raw=>{
  const sub=row(raw),items=row(sub.items),m=row(sub.metadata);
  if(!id(sub.id,"sub_")||sub.object!=="subscription"||
    sub.livemode!==false||customerId(sub.customer)!==customer||
    m.viralquiz_user_id!==user||m.viralquiz_scope!=="general_audience_only"||
    m.adult_access!=="false"||items.has_more!==false||
    !Array.isArray(items.data)||items.data.length!==1)return false;
  const line=row(items.data[0]),price=row(line.price);
  return plans.has(String(price.id))&&line.quantity===1&&
    sub.status!=="incomplete"&&sub.status!=="incomplete_expired";
 });
}
export function verifiedPortalSessionUrl(v:unknown,customer:string):string|null{
 const s=row(v);
 if(s.object!=="billing_portal.session"||
    s.livemode!==false||s.customer!==customer||
    s.configuration!==PORTAL_CONFIG||typeof s.url!=="string")return null;
 try{
  const url=new URL(s.url);
  if(url.protocol!=="https:"||url.hostname!=="billing.stripe.com"||
     url.username||url.password||url.search||url.hash)return null;
  return s.url;
 }catch{return null}
}
