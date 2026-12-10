/**
 * ViralQuiz LIVE subscription self-service guards; never a payment or access grant.
 * A portal session is only considered after private verified owner binding,
 * GoTrue authentication, provider customer/subscription checks and explicit
 * separate LIVE self-service cutover. Public Checkout may remain closed.
 */
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const oid=(v:unknown):unknown=>typeof v==="string"?v:row(v).id;
const id=(v:unknown,p:string):v is string=>typeof v==="string"&&new RegExp("^"+p+"[A-Za-z0-9]+$").test(v);
export const ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
export const ORIGIN="https://playviralquiz.com";
const PRICE_MAP:Record<string,{plan:string;product:string;amount:number}>={
 "price_1Ukjbn6Y3OnFo1tHtILgD77t":{plan:"general_premium_monthly",product:"prod_VmIBKMsCRI59Iw",amount:999},
 "price_1Ukjbp6Y3OnFo1tHLn93KS8w":{plan:"general_premium_annual",product:"prod_VmICF9hA8gtdYN",amount:7999}
};
const owned=(metadata:unknown,user:string)=> {
 const m=row(metadata);
 return m.viralquiz_user_id===user&&m.content_bank==="general_content"&&
 m.environment==="live"&&m.adult_access==="false";
};
export function validOwnerCustomer(v:unknown,wanted:string,user:string):boolean{
 const c=row(v);
 return id(wanted,"cus_")&&c.object==="customer"&&c.id===wanted&&
   c.livemode===true&&c.deleted!==true&&owned(c.metadata,user);
}
export function validAccount(v:unknown):boolean{
 const a=row(v);
 // Subscribers must be able to cancel when new sales are suspended.
 return a.id===ACCOUNT&&a.country==="AU";
}
export function validPortalConfig(v:unknown,configuredId:string):boolean{
 const c=row(v),f=row(c.features),cancel=row(f.subscription_cancel);
 return id(configuredId,"bpc_")&&c.id===configuredId&&
  c.object==="billing_portal.configuration"&&c.livemode===true&&c.active===true&&
  c.default_return_url===ORIGIN+"/member-login.html"&&
  row(c.business_profile).privacy_policy_url===ORIGIN+"/privacy.html"&&
  row(c.business_profile).terms_of_service_url===ORIGIN+"/premium-billing-terms.html"&&
  row(f.invoice_history).enabled===true&&
  row(f.payment_method_update).enabled===true&&
  cancel.enabled===true&&cancel.mode==="at_period_end"&&
  row(f.subscription_update).enabled===false;
}
export function validOwnerSubscriptions(v:unknown,customer:string,user:string):boolean{
 const list=row(v),data=list.data;
 if(list.object!=="list"||list.has_more!==false||!Array.isArray(data)||
   data.length===0||data.length>100)return false;
 return data.every(raw=>{
  const sub=row(raw),items=row(sub.items),m=row(sub.metadata);
  if(!id(sub.id,"sub_")||sub.object!=="subscription"||sub.livemode!==true||
    oid(sub.customer)!==customer||!owned(m,user)||
    !["active","past_due","unpaid","canceled"].includes(String(sub.status))||
    items.has_more!==false||!Array.isArray(items.data)||items.data.length!==1)
   return false;
  const line=row(items.data[0]),price=row(line.price),info=PRICE_MAP[String(price.id)];
  return !!info&&line.quantity===1&&
    oid(price.product)===info.product&&
    price.currency==="aud"&&price.unit_amount===info.amount&&
    m.viralquiz_plan_id===info.plan;
 });
}
export function validPortalUrl(v:unknown,customer:string,configId:string):string|null{
 const s=row(v);
 if(s.object!=="billing_portal.session"||s.livemode!==true||
    s.customer!==customer||s.configuration!==configId||
    typeof s.url!=="string")return null;
 try{
  const u=new URL(s.url);
  if(u.protocol!=="https:"||u.hostname!=="billing.stripe.com"||
     !u.pathname.startsWith("/p/session/live_")||
     u.username||u.password||u.search||u.hash)return null;
  return u.href;
 }catch{return null}
}
