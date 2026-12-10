import {verifiedInvoicePaymentProof} from "./invoice-payment-proof.ts";
function valid(reason="subscription_cycle"){
 const invoice={object:"invoice",id:"in_Fixture",livemode:true,customer:"cus_Fixture",
 status:"paid",paid_out_of_band:false,collection_method:"charge_automatically",
 billing_reason:reason,currency:"aud",amount_due:999,amount_paid:999,amount_remaining:0};
 const payment={object:"invoice_payment",livemode:true,invoice:"in_Fixture",status:"paid",
 currency:"aud",amount_paid:999,payment:{type:"payment_intent",payment_intent:"pi_Fixture"}};
 const intent={object:"payment_intent",id:"pi_Fixture",livemode:true,status:"succeeded",
 customer:"cus_Fixture",currency:"aud",amount:999,amount_received:999,latest_charge:"ch_Fixture"};
 const charge={object:"charge",id:"ch_Fixture",livemode:true,status:"succeeded",paid:true,
 captured:true,customer:"cus_Fixture",payment_intent:"pi_Fixture",
 currency:"aud",amount:999,amount_captured:999,refunded:false,disputed:false,amount_refunded:0};
 return {invoice,payment,intent,charge};
}
function assert(f:ReturnType<typeof valid>,expected:boolean){
 const actual=verifiedInvoicePaymentProof(f.invoice,f.payment,f.intent,f.charge,"in_Fixture","cus_Fixture",999);
 if(actual!==expected)throw Error("Mismatch: "+actual);
}
Deno.test("first invoice and monthly renewal have independent real-money proof",()=>{
 assert(valid("subscription_create"),true);assert(valid("subscription_cycle"),true);
});
Deno.test("manual paid and uncaptured invoice never authorize",()=>{
 const bad:[string,Record<string,unknown>][]=[
 ["invoice",{paid_out_of_band:true}],["invoice",{collection_method:"send_invoice"}],
 ["invoice",{billing_reason:"manual"}],["invoice",{amount_due:0}],
 ["invoice",{amount_remaining:200}],["payment",{status:"open"}],
 ["payment",{amount_paid:0}],["payment",{payment:{type:"credit_balance"}}],
 ["intent",{status:"requires_payment_method"}],["intent",{amount_received:0}],
 ["charge",{captured:false}],["charge",{paid:false}],["charge",{status:"failed"}],
 ["charge",{amount_captured:0}],["charge",{payment_intent:"pi_Other"}],
 ["invoice",{customer:"cus_Other"}],["payment",{invoice:"in_Other"}],
 ["intent",{customer:"cus_Other"}],["charge",{customer:"cus_Other"}],
 ["charge",{livemode:false}],["intent",{livemode:false}],
 ];
 for(const [scope,change] of bad){
  const f=valid();
  Object.assign(f[scope as keyof typeof f],change);
  assert(f,false);
 }
});
Deno.test("a delayed paid invoice never grants from current refunded disputed or unknown charge state",()=>{
 for(const change of [
  {refunded:true,amount_refunded:999},
  {refunded:false,amount_refunded:1},
  {disputed:true},
  {refunded:undefined},{disputed:undefined},{amount_refunded:undefined},
  {refunded:null},{disputed:null},{amount_refunded:null},
 ]){
  const f=valid();Object.assign(f.charge,change);assert(f,false);
 }
});
