/** Signed-event callers supply fresh Stripe reads plus a private immutable
 * promotion selection. No client code, metadata-only identity or grants here.
 */
import {type PromotionSelection,row,oid,validSelection,discountMatches,openPromotionAmount} from '../general-live-checkout/promotion.ts';
import {completedAutomaticTax} from './inclusive-tax.ts';
const cents=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
function taxTotal(value:unknown):number|null{
 if(!Array.isArray(value))return null;
 let total=0;
 for(const entry of value){const t=row(entry);if(!cents(t.amount)||t.tax_behavior!=='inclusive')return null;total+=t.amount;}
 return Number.isSafeInteger(total)?total:null;
}
export function verifiedPromotionCheckout(session:unknown,lineItem:unknown,selection:PromotionSelection):number|null{
 const s=row(session),line=row(lineItem),paid=openPromotionAmount(s,selection),totals=row(s.total_details);
 if(paid===null||!completedAutomaticTax(s.automatic_tax)||line.currency!=='aud'||line.quantity!==1||
  line.amount_total!==paid||line.amount_subtotal!==selection.gross||line.amount_discount!==totals.amount_discount||line.amount_tax!==totals.amount_tax)return null;
 return paid;
}
function discountRecord(value:unknown,selection:PromotionSelection,customer:string,subscription:string):boolean{
 const d=row(value),source=row(d.source);
 return d.object==='discount'&&typeof d.id==='string'&&/^di_[A-Za-z0-9]+$/.test(d.id)&&
  oid(d.promotion_code)===selection.promotion_id&&source.type==='coupon'&&oid(source.coupon)===selection.coupon_id&&
  oid(d.customer)===customer&&d.customer_account==null&&d.subscription===subscription&&
  d.checkout_session==null&&d.invoice_item==null&&d.subscription_item==null;
}
export function verifiedPromotionInvoice(invoice:unknown,lineItem:unknown,selection:PromotionSelection,customer:string,subscription:string):number|null{
 const inv=row(invoice),line=row(lineItem),discounts=inv.discounts;
 if(!validSelection(selection,selection.gross)||!Array.isArray(discounts)||discounts.length!==1||
  !discountRecord(discounts[0],selection,customer,subscription))return null;
 const discountId=row(discounts[0]).id,totalDiscounts=inv.total_discount_amounts,lineDiscounts=line.discount_amounts;
 if(!Array.isArray(totalDiscounts)||totalDiscounts.length!==1||!Array.isArray(lineDiscounts)||lineDiscounts.length!==1)return null;
 const amount=row(totalDiscounts[0]).amount;
 if(!discountMatches(selection,amount)||oid(row(totalDiscounts[0]).discount)!==discountId||
  oid(row(lineDiscounts[0]).discount)!==discountId||row(lineDiscounts[0]).amount!==amount)return null;
 const paid=selection.gross-amount,tax=taxTotal(inv.total_taxes),lineTax=taxTotal(line.taxes);
 if(!completedAutomaticTax(inv.automatic_tax)||inv.currency!=='aud'||inv.subtotal!==selection.gross||inv.total!==paid||
  (inv.amount_shipping!=null&&inv.amount_shipping!==0)||inv.shipping_cost!=null||
  line.currency!=='aud'||line.quantity!==1||line.amount!==selection.gross||tax===null||tax!==lineTax||tax>paid||
  inv.total_excluding_tax!==paid-tax||!cents(inv.subtotal_excluding_tax)||inv.subtotal_excluding_tax>selection.gross||
  line.subtotal!==inv.subtotal_excluding_tax)return null;
 // A coupon cannot hide a credit grant, proration, shipping or another discount.
 if(!Array.isArray(line.discounts)||line.discounts.length!==0)return null;
 for(const creditList of [inv.total_pretax_credit_amounts,line.pretax_credit_amounts]){
  if(creditList==null)continue;
  if(!Array.isArray(creditList)||creditList.length!==1||row(creditList[0]).type!=='discount'||
   row(creditList[0]).amount!==amount||oid(row(creditList[0]).discount)!==discountId||row(creditList[0]).credit_balance_transaction!=null)return null;
 }
 for(const key of ['starting_balance','ending_balance','pre_payment_credit_notes_amount','post_payment_credit_notes_amount'])
  if(inv[key]!=null&&inv[key]!==0)return null;
 return paid;
}
