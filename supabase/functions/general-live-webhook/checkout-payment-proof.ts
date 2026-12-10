/** A paid Checkout snapshot cannot prove that its current charge is still eligible.
 * The caller must supply freshly retrieved Stripe objects and the immutable
 * private order owner. Metadata only cross-checks that independent binding.
 */
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const oid=(v:unknown)=>typeof v==="string"?v:row(v).id;
const ident=(v:unknown,prefix:string):v is string=>typeof v==="string"&&
 new RegExp("^"+prefix+"[A-Za-z0-9]+$").test(v);
export function verifiedCheckoutPaymentProof(
 session:unknown,intent:unknown,charge:unknown,
 expectedCheckout:string,expectedCustomer:string,expectedUser:string,expectedCents:number
):boolean{
 const s=row(session),pi=row(intent),ch=row(charge),metadata=row(pi.metadata);
 const intentId=oid(s.payment_intent),chargeId=oid(pi.latest_charge);
 return ident(expectedCheckout,"cs_live_")&&ident(expectedCustomer,"cus_")&&
  typeof expectedUser==="string"&&expectedUser.length>0&&
  Number.isSafeInteger(expectedCents)&&expectedCents>0&&
  s.id===expectedCheckout&&s.object==="checkout.session"&&s.livemode===true&&
  s.mode==="payment"&&s.status==="complete"&&s.payment_status==="paid"&&
  s.client_reference_id===expectedUser&&oid(s.customer)===expectedCustomer&&
  s.currency==="aud"&&s.amount_total===expectedCents&&ident(intentId,"pi_")&&
  pi.id===intentId&&pi.object==="payment_intent"&&pi.livemode===true&&
  pi.status==="succeeded"&&oid(pi.customer)===expectedCustomer&&
  pi.currency==="aud"&&pi.amount===expectedCents&&pi.amount_received===expectedCents&&
  metadata.viralquiz_user_id===expectedUser&&metadata.viralquiz_plan_id==="general_pass_3d"&&
  metadata.content_bank==="general_content"&&metadata.environment==="live"&&
  metadata.adult_access==="false"&&ident(chargeId,"ch_")&&
  ch.id===chargeId&&ch.object==="charge"&&ch.livemode===true&&
  ch.status==="succeeded"&&ch.paid===true&&ch.captured===true&&
  oid(ch.customer)===expectedCustomer&&oid(ch.payment_intent)===intentId&&
  ch.currency==="aud"&&ch.amount===expectedCents&&ch.amount_captured===expectedCents&&
  // A partial refund also suppresses this pass. Missing state is not proof.
  ch.refunded===false&&ch.disputed===false&&ch.amount_refunded===0;
}
