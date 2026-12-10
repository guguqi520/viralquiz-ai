import {completedAutomaticTax,verifiedInclusiveCheckoutTax,verifiedInclusiveInvoiceTax} from "./inclusive-tax.ts";
import previews from "./inclusive-tax-provider-fixtures.json" with {type:"json"};
function assert(v:unknown,message="assertion failed"):asserts v{if(!v)throw Error(message);}
function checkout(gross=299,tax=27,netSubtotal=false){
 const subtotal=netSubtotal?gross-tax:gross;
 return {
  session:{currency:"aud",amount_total:gross,amount_subtotal:subtotal,
   total_details:{amount_discount:0,amount_shipping:0,amount_tax:tax},
   automatic_tax:{enabled:true,status:"complete",liability:{type:"self"},disabled_reason:null as string|null}},
  line:{currency:"aud",quantity:1,amount_total:gross,amount_subtotal:subtotal,amount_discount:0,amount_tax:tax},
 };
}
Deno.test("actual sanitized Stripe invoice previews reconcile AU included GST and NZ zero tax",()=>{
 // These are provider previews, not paid invoices or payment acceptance evidence.
 for(const region of [previews.AU,previews.NZ])for(const inv of Object.values(region)){
  assert(verifiedInclusiveInvoiceTax(inv,inv.lines.data[0],inv.total),"provider preview rejected");
 }
});
Deno.test("inclusive Checkout preserves exact gross for taxable, zero-tax and different local-tax results",()=>{
 for(const [gross,tax] of [[299,27],[999,91],[7999,727],[299,0],[999,0],[7999,0],[299,50]]){
  for(const net of [false,true]){
   const f=checkout(gross,tax,net);
   assert(verifiedInclusiveCheckoutTax(f.session,f.line,gross));
  }
 }
});
Deno.test("missing, failed, disabled, location-incomplete or foreign-liability tax is rejected",()=>{
 for(const automatic of [null,{}, {enabled:false,status:"complete"},
  {enabled:true,status:null},{enabled:true,status:"failed"},
  {enabled:true,status:"requires_location_inputs"},
  {enabled:true,status:"complete",disabled_reason:"finalization_requires_location_inputs"},
  {enabled:true,status:"complete",liability:{type:"account",account:"acct_Other"}}]){
  assert(!completedAutomaticTax(automatic));
  const f=checkout();
  assert(!verifiedInclusiveCheckoutTax({...f.session,automatic_tax:automatic},f.line,299));
  const inv=previews.AU.general_premium_monthly;
  assert(!verifiedInclusiveInvoiceTax({...inv,automatic_tax:automatic},inv.lines.data[0],999));
 }
});
Deno.test("Checkout tax cannot inflate gross, introduce discounts/shipping, or contradict its only line",()=>{
 const bad:Array<(f:ReturnType<typeof checkout>)=>void>=[
  f=>{f.session.amount_total=326},f=>{f.line.amount_total=326},
  f=>{f.session.total_details.amount_shipping=1},f=>{f.session.total_details.amount_discount=1},
  f=>{f.line.amount_discount=1},f=>{f.line.amount_tax=26},
  f=>{f.session.total_details.amount_tax=-1},f=>{f.session.total_details.amount_tax=27.5},
  f=>{f.session.total_details.amount_tax=300;f.line.amount_tax=300},
  f=>{f.line.quantity=2},f=>{f.line.currency="usd"},
  f=>{f.line.amount_subtotal=1},
  f=>{f.line.amount_subtotal=1;f.session.amount_subtotal=1},
 ];
 for(const change of bad){const f=checkout();change(f);assert(!verifiedInclusiveCheckoutTax(f.session,f.line,299));}
});
Deno.test("invoice included tax must match line totals, net amounts and exact gross without discounts or shipping",()=>{
 const original=previews.AU.general_premium_monthly;
 const bad:Array<(i:typeof original)=>void>=[
  i=>{i.total=1090},i=>{i.lines.data[0].amount=908},
  i=>{i.total_taxes[0].amount=92},i=>{i.lines.data[0].taxes[0].amount=92},
  i=>{i.total_taxes[0].tax_behavior="exclusive"},
  i=>{i.lines.data[0].taxes[0].tax_behavior="exclusive"},
  i=>{i.total_excluding_tax=999},i=>{i.subtotal_excluding_tax=999},
  i=>{i.lines.data[0].subtotal=999},i=>{i.lines.data[0].quantity=2},
  i=>{Object.assign(i,{total_discount_amounts:[{amount:1}]})},
  i=>{Object.assign(i.lines.data[0],{discount_amounts:[{amount:1}]})},
  i=>{Object.assign(i,{amount_shipping:1})},
  i=>{Object.assign(i,{total_taxes:null})},
  i=>{Object.assign(i.lines.data[0],{taxes:null})},
 ];
 for(const change of bad){const inv=structuredClone(original);change(inv);assert(!verifiedInclusiveInvoiceTax(inv,inv.lines.data[0],999));}
});
