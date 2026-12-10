/** Provider-read inclusive tax evidence. Does not calculate a tax rate or grant access.
 * Exact AUD gross prices stay unchanged; Stripe determines tax from location,
 * product classification and actual registrations. Zero tax can be legitimate.
 */
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const cents=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const zeroAmounts=(v:unknown)=>Array.isArray(v)&&v.every(x=>row(x).amount===0);

export function completedAutomaticTax(value:unknown):boolean{
 const a=row(value),liability=a.liability;
 return a.enabled===true&&a.status==="complete"&&a.disabled_reason==null&&
  (liability==null||row(liability).type==="self");
}

/** One inclusive Checkout line; all monetary values are provider minor units. */
export function verifiedInclusiveCheckoutTax(session:unknown,lineItem:unknown,gross:number):boolean{
 const s=row(session),line=row(lineItem),totals=row(s.total_details),tax=totals.amount_tax;
 const subtotal=s.amount_subtotal;
 return cents(gross)&&gross>0&&completedAutomaticTax(s.automatic_tax)&&
  s.currency==="aud"&&s.amount_total===gross&&cents(subtotal)&&
  totals.amount_discount===0&&totals.amount_shipping===0&&cents(tax)&&tax<=gross&&
  (subtotal===gross||subtotal+tax===gross)&&
  line.currency==="aud"&&line.quantity===1&&line.amount_total===gross&&
  line.amount_subtotal===subtotal&&line.amount_discount===0&&line.amount_tax===tax;
}

function includedTaxTotal(value:unknown):number|null{
 if(!Array.isArray(value))return null;
 let sum=0;
 for(const entry of value){
  const t=row(entry);
  if(!cents(t.amount)||t.tax_behavior!=="inclusive")return null;
  sum+=t.amount;
  if(!Number.isSafeInteger(sum))return null;
 }
 return sum;
}

/** Invoice subtotal already includes inclusive tax. Never add it to gross again. */
export function verifiedInclusiveInvoiceTax(invoice:unknown,lineItem:unknown,gross:number):boolean{
 const inv=row(invoice),line=row(lineItem);
 const tax=includedTaxTotal(inv.total_taxes),lineTax=includedTaxTotal(line.taxes);
 if(!cents(gross)||gross<=0||!completedAutomaticTax(inv.automatic_tax)||
    inv.currency!=="aud"||inv.subtotal!==gross||inv.total!==gross||
    (inv.amount_shipping!=null&&inv.amount_shipping!==0)||inv.shipping_cost!=null||
    !zeroAmounts(inv.total_discount_amounts)||
    line.currency!=="aud"||line.quantity!==1||line.amount!==gross||
    !zeroAmounts(line.discount_amounts)||tax===null||lineTax!==tax||tax>gross)return false;
 // Stripe's nullable net fields must agree whenever returned.
 return (inv.total_excluding_tax==null||inv.total_excluding_tax===gross-tax)&&
  (inv.subtotal_excluding_tax==null||inv.subtotal_excluding_tax===gross-tax)&&
  (line.subtotal==null||line.subtotal===gross-tax);
}
