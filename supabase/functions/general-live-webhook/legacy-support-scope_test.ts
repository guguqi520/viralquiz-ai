import {isIndependentlyVerifiedLegacySupportCheckout as verify,
 SUPPORT_LINK,SUPPORT_PRICE,SUPPORT_PRODUCT} from "./legacy-support-scope.ts";
const session={
 object:"checkout.session",id:"cs_live_Support123",livemode:true,
 mode:"payment",status:"complete",payment_status:"paid",currency:"aud",
 amount_total:500,payment_link:SUPPORT_LINK,client_reference_id:null,
 subscription:null
};
const items={
 object:"list",has_more:false,data:[{quantity:1,price:{
  id:SUPPORT_PRICE,product:SUPPORT_PRODUCT,currency:"aud",unit_amount:500,
  livemode:true
 }}]
};
function check(t:boolean,msg:string){if(!t)throw Error(msg)}
Deno.test("exact reverified Live A$5 support Checkout is unrelated to Premium",()=>{
 check(verify(session,items),"verified historical support session blocked");
});
Deno.test("same customer or signed event cannot repurpose monthly/three-day price",()=>{
 for(const bad of [
  {...items,data:[{quantity:1,price:{id:"price_1Ukjbl6Y3OnFo1tHua6zVpMY",product:"prod_VmIBZ66BrEcaJe",unit_amount:299,currency:"aud",livemode:true}}]},
  {...items,data:[{quantity:1,price:{...items.data[0].price,unit_amount:299}}]},
  {...items,data:[{quantity:1,price:{...items.data[0].price,product:"prod_VmIBZ66BrEcaJe"}}]},
  {...items,has_more:true},
  {...items,data:[...items.data,...items.data]},
 ]){
  check(!verify(session,bad),"unrelated Premium or ambiguous support amount acknowledged");
 }
});
Deno.test("support link must be direct, paid and exact merchant livemode",()=>{
 for(const bad of [
  {...session,mode:"subscription"},
  {...session,livemode:false},
  {...session,payment_link:"plink_Other"},
  {...session,client_reference_id:"user-id"},
  {...session,subscription:"sub_X"},
  {...session,payment_status:"unpaid"},
  {...session,status:"open"},
  {...session,currency:"usd"},
  {...session,amount_total:299},
  {...session,amount_total:999},
  {...session,amount_total:7999},
 ]){
  check(!verify(bad,items),"unsupported support session acknowledged");
 }
});
Deno.test("legacy support must not claim a Premium membership or refund",()=>{
 check(!verify({},items),"missing provider context accepted");
 check(!verify(session,{}),"missing independent line item context accepted");
 check(!verify(session,{...items,data:[]}),"empty line items accepted");
});
