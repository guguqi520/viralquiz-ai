import {
 verifyTestCheckoutCatalog,verifyBoundTestCustomer,noExistingTestPurchases,
 type TestPlan,type ProductView,type PriceView,
} from "../supabase/functions/general-billing-test-checkout/policy.ts";
import catalog from "../supabase/general-test-catalog.json" with {type:"json"};

const assert=(ok:unknown,msg:string)=>{if(!ok)throw Error(msg);};
const user="4b33830a-157c-454b-9cf9-ac580dca9e93";
function pView(item:TestPlan):ProductView{return {
 id:item.product_id,active:true,livemode:false,
 metadata:{viralquiz_product_scope:"general_audience_only",
 viralquiz_plan_id:item.plan_id,adult_access:"false",
 catalog_version:"general_v1"},
}}
function priceView(item:TestPlan):PriceView{return {
 id:item.price_id,active:true,livemode:false,
 product_id:item.product_id,currency:"aud",unit_amount:item.amount_minor,
 type:item.billing,tax_behavior:"unspecified",
 recurring:item.billing==="recurring"?{interval:item.interval!,interval_count:1}:null,
 metadata:{viralquiz_plan_id:item.plan_id,adult_access:"false"},
}}
Deno.test("all three exact TEST prices map to correct Checkout mode without granting access",()=>{
  const expected=["payment","subscription","subscription"];
  for(let i=0;i<catalog.plans.length;i++){
   const item=catalog.plans[i] as TestPlan;
   const d=verifyTestCheckoutCatalog(item,pView(item),priceView(item));
   assert(d.allowed,d.reason);
   assert(d.mode===expected[i],item.plan_id+" mode");
   assert(!d.grantsMembership&&!d.grantsAdultAccess,"course unlock");
  }
});
Deno.test("every plan rejects inactive, live, foreign and adult-associated items",()=>{
 for(const item of catalog.plans as TestPlan[]){
  for(const wrong of [
    {p:{active:false}},
    {p:{livemode:true}},
    {p:{id:"prod_OTHER"}},
    {p:{metadata:{...pView(item).metadata,adult_access:"true"}}},
    {q:{active:false}},
    {q:{livemode:true}},
    {q:{product_id:"prod_FOREIGN"}},
    {q:{id:"price_OTHER"}},
    {q:{unit_amount:item.amount_minor+1}},
    {q:{currency:"usd"}},
    {q:{tax_behavior:"inclusive"}},
    {q:{metadata:{...priceView(item).metadata,adult_access:"true"}}},
  ]){
    const result=verifyTestCheckoutCatalog(item,{...pView(item),...wrong.p},
      {...priceView(item),...wrong.q});
    assert(!result.allowed,JSON.stringify(wrong));
    assert(!result.grantsMembership&&!result.grantsAdultAccess,"unlock");
  }
 }
});
Deno.test("wrong plan duration or recurring interval always blocks checkout",()=>{
 for(const item of catalog.plans as TestPlan[]){
   let q:PriceView={...priceView(item),recurring:{interval:"day",interval_count:3}};
   assert(!verifyTestCheckoutCatalog(item,pView(item),q).allowed,"bad recurring");
 }
});
Deno.test("only independently verified same-user TEST customer is accepted",()=>{
 const id="cus_TESTGENERAL";
 const c={id,livemode:false,deleted:false,
   metadata:{viralquiz_user_id:user,viralquiz_scope:"general_audience_only",
     adult_access:"false",environment:"test"}};
 assert(verifyBoundTestCustomer(user,id,c),"valid binding");
 for(const bad of [
   {...c,livemode:true},{...c,deleted:true},
   {...c,id:"cus_OTHER"},
   {...c,metadata:{...c.metadata,viralquiz_user_id:"another-user"}},
   {...c,metadata:{...c.metadata,adult_access:"true"}},
   {...c,metadata:{...c.metadata,viralquiz_scope:"adult"}},
   {...c,metadata:{...c.metadata,environment:"live"}},
 ]){
   assert(!verifyBoundTestCustomer(user,id,bad),JSON.stringify(bad));
 }
 assert(!verifyBoundTestCustomer("unknown",id,c),"user id format");
});
Deno.test("missing or paginated purchase histories require manual review",()=>{
 assert(noExistingTestPurchases({data:[],has_more:false},{data:[],has_more:false}),"empty");
 for(const pair of [
   [{data:[{id:"sub_existing"}],has_more:false},{data:[],has_more:false}],
   [{data:[],has_more:true},{data:[],has_more:false}],
   [{data:[],has_more:false},{data:[{id:"cs_test_existing"}],has_more:false}],
   [{data:[],has_more:false},{data:[],has_more:true}],
 ] as const){
   assert(!noExistingTestPurchases(pair[0],pair[1]),"existing / paginated");
 }
});
