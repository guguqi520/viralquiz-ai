import {verifiedCheckoutPaymentProof} from "./checkout-payment-proof.ts";
const USER="11111111-1111-4111-8111-111111111111";
function valid(){
 const session={object:"checkout.session",id:"cs_live_Fixture",livemode:true,
  mode:"payment",status:"complete",payment_status:"paid",customer:"cus_Fixture",
  client_reference_id:USER,currency:"aud",amount_total:299,payment_intent:"pi_Fixture"};
 const intent={object:"payment_intent",id:"pi_Fixture",livemode:true,status:"succeeded",
  customer:"cus_Fixture",currency:"aud",amount:299,amount_received:299,latest_charge:"ch_Fixture",
  metadata:{viralquiz_user_id:USER,viralquiz_plan_id:"general_pass_3d",
   content_bank:"general_content",environment:"live",adult_access:"false"}};
 const charge={object:"charge",id:"ch_Fixture",livemode:true,status:"succeeded",paid:true,
  captured:true,customer:"cus_Fixture",payment_intent:"pi_Fixture",currency:"aud",
  amount:299,amount_captured:299,refunded:false,disputed:false,amount_refunded:0};
 return {session,intent,charge};
}
function assert(f:ReturnType<typeof valid>,expected:boolean,label=""){
 const actual=verifiedCheckoutPaymentProof(f.session,f.intent,f.charge,
  "cs_live_Fixture","cus_Fixture",USER,299);
 if(actual!==expected)throw Error("Checkout payment proof mismatch: "+label);
}
Deno.test("current captured one-time payment proves the exact advertised gross and private owner",()=>{
 assert(valid(),true);
 const f=valid();
 Object.assign(f.session,{customer:{id:"cus_Fixture"},payment_intent:{id:"pi_Fixture"}});
 Object.assign(f.intent,{customer:{id:"cus_Fixture"},latest_charge:{id:"ch_Fixture"}});
 Object.assign(f.charge,{customer:{id:"cus_Fixture"},payment_intent:{id:"pi_Fixture"}});
 assert(f,true,"expanded provider references preserve binding");
});
Deno.test("delayed paid Checkout cannot authorize an already refunded or disputed charge",()=>{
 for(const change of [
  {refunded:true,amount_refunded:299},
  {refunded:false,amount_refunded:1},
  {disputed:true},
  {refunded:undefined},{disputed:undefined},{amount_refunded:undefined},
  {refunded:null},{disputed:null},{amount_refunded:null},
 ]){
  const f=valid();Object.assign(f.charge,change);assert(f,false,JSON.stringify(change));
 }
});
Deno.test("paid Checkout cannot substitute a different user customer intent or charge",()=>{
 const bad:[keyof ReturnType<typeof valid>,Record<string,unknown>][]=[
  ["session",{id:"cs_live_Other"}],["session",{customer:"cus_Other"}],
  ["session",{client_reference_id:"other-user"}],["session",{payment_intent:"pi_Other"}],
  ["intent",{id:"pi_Other"}],["intent",{customer:"cus_Other"}],
  ["intent",{latest_charge:"ch_Other"}],["intent",{metadata:{}}],
  ["charge",{id:"ch_Other"}],["charge",{customer:"cus_Other"}],
  ["charge",{payment_intent:"pi_Other"}],
 ];
 for(const [scope,change] of bad){
  const f=valid();Object.assign(f[scope],change);assert(f,false,scope+JSON.stringify(change));
 }
 for(const [key,value] of Object.entries({viralquiz_user_id:"other-user",
  viralquiz_plan_id:"general_premium_monthly",content_bank:"other",environment:"test",adult_access:"true"})){
  const f=valid();Object.assign(f.intent.metadata,{[key]:value});assert(f,false,key);
 }
});
Deno.test("one-time payment requires current live succeeded captured exact gross funds",()=>{
 const bad:[keyof ReturnType<typeof valid>,Record<string,unknown>][]=[
  ["session",{livemode:false}],["session",{mode:"subscription"}],
  ["session",{status:"open"}],["session",{payment_status:"unpaid"}],
  ["session",{currency:"usd"}],["session",{amount_total:326}],
  ["intent",{livemode:false}],["intent",{status:"requires_capture"}],
  ["intent",{amount:326}],["intent",{amount_received:0}],["intent",{currency:"usd"}],
  ["charge",{livemode:false}],["charge",{status:"failed"}],
  ["charge",{paid:false}],["charge",{captured:false}],
  ["charge",{amount:326}],["charge",{amount_captured:0}],["charge",{currency:"usd"}],
 ];
 for(const [scope,change] of bad){
  const f=valid();Object.assign(f[scope],change);assert(f,false,scope+JSON.stringify(change));
 }
});
