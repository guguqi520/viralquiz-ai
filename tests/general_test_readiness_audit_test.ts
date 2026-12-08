import { auditGeneralTestPrice as audit, type CatalogPlan,
  type ProductSnapshot, type PriceSnapshot }
  from "../supabase/functions/general-billing-test-readiness/audit.ts";
import catalog from "../supabase/general-test-catalog.json" with { type:"json" };

const fail=(condition:unknown,msg:string)=>{if(!condition)throw Error(msg);};
const priceFor=(row:CatalogPlan): PriceSnapshot=>({
 id:row.price_id,product:row.product_id,active:true,livemode:false,
 currency:"aud",unit_amount:row.amount_minor,type:row.billing,
 tax_behavior:"unspecified",recurring:row.interval
  ? {interval:row.interval,interval_count:1}:null,
 metadata:{viralquiz_plan_id:row.plan_id,adult_access:"false",
  billing_status:"test_not_for_sale"},
});
const productFor=(row:CatalogPlan):ProductSnapshot=>({
 id:row.product_id,active:true,livemode:false,
 metadata:{viralquiz_plan_id:row.plan_id,adult_access:"false",
  catalog_version:"general_v1",viralquiz_product_scope:"general_audience_only",
  billing_status:"test_not_for_sale"},
});
Deno.test("three actual catalog entries validate only while active in TEST and never grant access",()=>{
 fail(catalog.plans.length===3,"3 plans");
 for(const raw of catalog.plans){
  const row=raw as CatalogPlan;
  const result=audit(row,productFor(row),priceFor(row));
  fail(result.scopedTestCatalogValid,row.plan_id+" catalog mismatch");
  fail(result.checkoutReady===false&&result.membershipAccessGranted===false,"never unlock");
 }
});
Deno.test("mismatched price, tax and unapproved inactive states reject",()=>{
 for(const raw of catalog.plans){
  const row=raw as CatalogPlan;
  for(const change of [
   {active:false},{livemode:true},{currency:"usd"},
   {unit_amount:1},{type:"metered"},{tax_behavior:"inclusive"},
   {product:"prod_WRONG"},{id:"price_WRONG"},
   {metadata:{...priceFor(row).metadata,adult_access:"true"}},
  ]){
   const result=audit(row,productFor(row),{...priceFor(row),...change});
   fail(!result.scopedTestCatalogValid,row.plan_id+" "+JSON.stringify(change));
   fail(!result.checkoutReady&&!result.membershipAccessGranted,"no grant");
  }
  const wrong:ProductSnapshot={...productFor(row),metadata:{}};
  fail(!audit(row,wrong,priceFor(row)).scopedTestCatalogValid,"unknown product scope");
  fail(!audit(row,{...productFor(row),active:false},priceFor(row)).scopedTestCatalogValid,"inactive TEST product");
 }
});
Deno.test("historical legacy TEST Premium price is not accepted",()=>{
 const row=catalog.plans[1] as CatalogPlan;
 const product={...productFor(row),id:"prod_VlOn16RNZxNTe8",metadata:{}};
 const price={...priceFor(row),id:"price_1UjrzR6Y3OnFo1tHqECFKaAc",product:product.id,active:true};
 fail(!audit(row,product,price).scopedTestCatalogValid,"legacy accepted");
});
Deno.test("month, year and one-time pass must have expected billing recurrence",()=>{
 for(const raw of catalog.plans){
  const row=raw as CatalogPlan;
  const badPrice={...priceFor(row),recurring:{interval:"day",interval_count:3}};
  fail(!audit(row,productFor(row),badPrice).scopedTestCatalogValid,"unexpected interval");
 }
});
