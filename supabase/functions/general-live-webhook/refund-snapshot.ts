/** Stripe charge.refunded also fires for partial refunds. The Charge.refunded
 * field is true only after full refund. Compare signed snapshot to current Charge.
 * Pure verifier; no authorization, Stripe calls or DB writes. */
const row=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const oid=(v:unknown)=>typeof v==="string"?v:row(v).id;
const isId=(v:unknown,p:string)=>typeof v==="string"&&new RegExp("^"+p+"[A-Za-z0-9]+$").test(v);
const positive=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0;
export function matchingRefundSnapshot(signed:unknown,current:unknown):boolean{
 const s=row(signed),c=row(current);
 const sc=oid(s.customer),cc=oid(c.customer),si=oid(s.payment_intent),ci=oid(c.payment_intent);
 const a=s.amount_refunded,b=c.amount_refunded,total=s.amount;
 if(s.object!=="charge"||c.object!=="charge"||s.livemode!==true||c.livemode!==true||
    !isId(s.id,"ch_")||s.id!==c.id||!isId(sc,"cus_")||sc!==cc||
    !isId(si,"pi_")||si!==ci||s.currency!=="aud"||c.currency!=="aud"||
    !positive(total)||total!==c.amount||!positive(a)||
    typeof b!=="number"||!Number.isSafeInteger(b)||b<a||b>total||a>total||
    typeof s.refunded!=="boolean"||typeof c.refunded!=="boolean")return false;
 return s.refunded===(a===total)&&c.refunded===(b===total);
}
