/** Existing Stripe promotion codes only. No coupon creation, price changes or grants.
 * This module accepts provider reads, never a client-supplied discount amount.
 */
type Row=Record<string,unknown>;
export const row=(v:unknown):Row=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
export const oid=(v:unknown):unknown=>typeof v==='string'?v:row(v).id;
const cents=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
// This flow requires a captured AUD card payment; Stripe's AUD minimum is 50c.
// A smaller subscription invoice can be settled through customer balance and
// therefore has no supported capture evidence in this application.
export const MINIMUM_PAID_AUD=50;
const providerId=(v:unknown,prefix:string):v is string=>typeof v==='string'&&new RegExp('^'+prefix+'[A-Za-z0-9]+$').test(v);
export const normalizePromotionCode=(v:unknown):string|null=>typeof v==='string'&&/^[A-Za-z0-9-]{1,80}$/.test(v.trim())?v.trim().toUpperCase():null;
export interface PromotionSelection {
 version:1;promotion_id:string;coupon_id:string;code_fingerprint:string;
 gross:number;kind:'amount'|'percent';value:number;
 duration:'once'|'forever'|'repeating';duration_months:number|null;
}
export function validSelection(v:unknown,gross:number):v is PromotionSelection{
 const s=row(v);
 return s.version===1&&providerId(s.promotion_id,'promo_')&&typeof s.coupon_id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s.coupon_id)&&
  typeof s.code_fingerprint==='string'&&/^[0-9a-f]{64}$/.test(s.code_fingerprint)&&cents(gross)&&gross>0&&s.gross===gross&&
  ((s.kind==='amount'&&cents(s.value)&&s.value>0&&gross-s.value>=MINIMUM_PAID_AUD)||
   (s.kind==='percent'&&typeof s.value==='number'&&Number.isFinite(s.value)&&s.value>0&&s.value<100&&
    Math.floor(gross*s.value/100)>=1&&gross-Math.ceil(gross*s.value/100)>=MINIMUM_PAID_AUD))&&
  (s.duration==='once'||s.duration==='forever'||s.duration==='repeating')&&
  (s.duration==='repeating'?cents(s.duration_months)&&s.duration_months>0:s.duration_months===null);
}
export interface PromotionReads {
 list(code:string):Promise<unknown>;
 coupon(id:string):Promise<unknown>;
}
const problem=(reason:string):never=>{throw Error(reason);};
export async function promotionFingerprint(code:string):Promise<string>{
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
/** Stripe still enforces redemption limits/first-purchase rules atomically when
 * Checkout is created. A successful read is not a redemption or final quote.
 */
export async function resolvePromotion(api:PromotionReads,rawCode:unknown,customer:string,product:string,gross:number,now:number):Promise<PromotionSelection>{
 const code=normalizePromotionCode(rawCode);
 if(!code)problem('promotion_code_invalid');
 const page=row(await api.list(code!));
 if(page.has_more!==false||!Array.isArray(page.data))problem('promotion_code_unavailable');
 const codes=(page.data as unknown[]).map(row).filter(p=>normalizePromotionCode(p.code)===code&&
  (p.customer==null||oid(p.customer)===customer));
 if(codes.length===0)problem('promotion_code_invalid');
 const usable=codes.filter(p=>p.active===true);
 const selected=usable.length===1?usable[0]:codes.length===1?codes[0]:null;
 if(!selected)problem('promotion_code_unavailable');
 const p=selected!;
 if(p.expires_at!=null&&(!cents(p.expires_at)||p.expires_at<=now))problem('promotion_code_expired');
 if(p.object!=='promotion_code'||p.livemode!==true||p.active!==true||!providerId(p.id,'promo_')||p.customer_account!=null)
  problem('promotion_code_invalid');
 const promotion=row(p.promotion),couponId=oid(promotion.coupon);
 if(promotion.type!=='coupon'||typeof couponId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(couponId))problem('promotion_code_unavailable');
 const c=row(await api.coupon(couponId as string)),r=row(p.restrictions);
 if(c.redeem_by!=null&&(!cents(c.redeem_by)||c.redeem_by<=now))problem('promotion_code_expired');
 if(c.object!=='coupon'||c.id!==couponId||c.livemode!==true||c.valid!==true)problem('promotion_code_invalid');
 for(const record of [p,c]){
  if(!cents(record.times_redeemed)||(record.max_redemptions!=null&&(!cents(record.max_redemptions)||record.times_redeemed>=record.max_redemptions)))
   problem('promotion_code_invalid');
 }
 const products=row(c.applies_to).products;
 if(c.applies_to!=null&&(!Array.isArray(products)||!products.includes(product)))problem('promotion_code_not_applicable');
 const minimum=row(row(r.currency_options).aud).minimum_amount??r.minimum_amount;
 if(minimum!=null&&(!cents(minimum)||minimum>gross||(!row(r.currency_options).aud&&r.minimum_amount_currency!=='aud')))
  problem('promotion_code_not_applicable');
 const amount=row(row(c.currency_options).aud).amount_off??c.amount_off;
 const percent=c.percent_off;
 const value=percent!=null?percent:amount,kind=percent!=null?'percent':'amount';
 if(percent!=null&&amount!=null)problem('promotion_code_unavailable');
 if(kind==='amount'&&!row(c.currency_options).aud&&c.currency!=='aud')problem('promotion_code_not_applicable');
 const selection={version:1,promotion_id:p.id,coupon_id:couponId,
  code_fingerprint:await promotionFingerprint(code!),gross,kind,value,
  duration:c.duration,duration_months:c.duration==='repeating'?c.duration_in_months:null};
 // Reject zero-cost, sub-minimum and percentage rounding cases before creation.
 if(!validSelection(selection,gross))problem('promotion_code_not_applicable');
 return selection as PromotionSelection;
}
/** Provider minor-unit rounding can differ by a fraction of one cent. We never
 * display a locally calculated price; the exact paid cents come from Stripe.
 */
export function discountMatches(selection:PromotionSelection,discount:unknown):discount is number{
 if(!cents(discount)||discount<=0||selection.gross-discount<MINIMUM_PAID_AUD)return false;
 return selection.kind==='amount'?discount===selection.value:Math.abs(discount-selection.gross*selection.value/100)<1;
}
export function appliedCheckoutPromotion(session:unknown,selection:PromotionSelection):boolean{
 const s=row(session),discounts=s.discounts;
 if(s.allow_promotion_codes===true||!Array.isArray(discounts)||discounts.length!==1)return false;
 const d=row(discounts[0]);
 return oid(d.promotion_code)===selection.promotion_id&&(d.coupon==null||oid(d.coupon)===selection.coupon_id);
}
/** Used before handing an unpaid URL to a buyer; complete tax comes later. */
export function openPromotionAmount(session:unknown,selection:PromotionSelection):number|null{
 const s=row(session),totals=row(s.total_details),discount=totals.amount_discount;
 if(!validSelection(selection,selection.gross)||!appliedCheckoutPromotion(s,selection)||!discountMatches(selection,discount)||
  s.currency!=='aud'||s.amount_subtotal!==selection.gross||s.amount_total!==selection.gross-discount||
  totals.amount_shipping!==0||!cents(totals.amount_tax)||totals.amount_tax>s.amount_total)return null;
 return s.amount_total as number;
}
