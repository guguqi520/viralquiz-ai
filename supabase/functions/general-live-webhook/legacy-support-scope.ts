/**
 * Independent scope filter for the historical A$5 optional *support* link.
 *
 * A signed Stripe Live event for the unrelated support product must never be
 * mistaken for a paid ViralQuiz Premium membership. Returning a 2xx for this
 * exact fully re-verified nonmembership Checkout only means "not ours".
 * No customer, invoice, membership, billing, dispute or entitlement writes.
 */
export const SUPPORT_LINK="plink_1UjdH76Y3OnFo1tHnm6Lt1IY";
export const SUPPORT_PRICE="price_1Ujd9O6Y3OnFo1tHzdsd0hbg";
export const SUPPORT_PRODUCT="prod_Vl9SKj5Y0nrsUH";
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const oid=(v:unknown):unknown=>typeof v==="string"?v:row(v).id;
export function isIndependentlyVerifiedLegacySupportCheckout(
  latestSession:unknown,providerLineItems:unknown,
):boolean{
 const s=row(latestSession),l=row(providerLineItems);
 if(s.object!=="checkout.session"||s.livemode!==true||
    s.mode!=="payment"||s.status!=="complete"||
    s.payment_status!=="paid"||s.currency!=="aud"||
    s.amount_total!==500||oid(s.payment_link)!==SUPPORT_LINK||
    (s.client_reference_id!==null&&s.client_reference_id!==undefined)||
    s.subscription!==null&&s.subscription!==undefined||
    l.object!=="list"||l.has_more!==false||
    !Array.isArray(l.data)||l.data.length!==1)return false;
 const line=row(l.data[0]),price=row(line.price);
 return line.quantity===1&&price.id===SUPPORT_PRICE&&
   oid(price.product)===SUPPORT_PRODUCT&&price.currency==="aud"&&
   price.unit_amount===500&&price.livemode===true;
}
