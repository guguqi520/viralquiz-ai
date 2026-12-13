import {discountMatches,openPromotionAmount,resolvePromotion,validSelection,type PromotionSelection} from './promotion.ts';
const assert=(value:unknown,message='assertion failed')=>{if(!value)throw Error(message);};
const selection=(extra:Partial<PromotionSelection>={}):PromotionSelection=>({version:1,promotion_id:'promo_fixture',
 coupon_id:'fixture_coupon',code_fingerprint:'a'.repeat(64),gross:299,kind:'amount',value:100,duration:'once',duration_months:null,...extra});
function provider(p:Record<string,unknown>={},c:Record<string,unknown>={}){
 return {list:()=>Promise.resolve({has_more:false,data:[{id:'promo_fixture',object:'promotion_code',code:'FIXTURE-CODE',active:true,
  livemode:true,customer:null,expires_at:null,max_redemptions:null,times_redeemed:0,promotion:{type:'coupon',coupon:'fixture_coupon'},
  restrictions:{first_time_transaction:true},...p}]}),
  coupon:()=>Promise.resolve({id:'fixture_coupon',object:'coupon',livemode:true,valid:true,duration:'once',duration_in_months:null,
   amount_off:100,percent_off:null,currency:'aud',times_redeemed:0,max_redemptions:null,redeem_by:null,...c})};
}
Deno.test('fixed and percent offers leave at least AUD 50 cents under either integer rounding',()=>{
 for(const gross of [299,999,7999]){
  assert(validSelection(selection({gross,value:gross-50}),gross));
  assert(!validSelection(selection({gross,value:gross-49}),gross));
  assert(!validSelection(selection({gross,value:gross}),gross));
 }
 assert(validSelection(selection({gross:1000,kind:'percent',value:95}),1000));
 assert(!validSelection(selection({gross:1000,kind:'percent',value:95.01}),1000));
 assert(!validSelection(selection({kind:'percent',value:0.1}),299));
 assert(discountMatches(selection({kind:'percent',value:25}),74));
 assert(discountMatches(selection({kind:'percent',value:25}),75));
 assert(!discountMatches(selection({kind:'percent',value:25}),73));
 assert(!discountMatches(selection({value:250}),250));
});
Deno.test('only a provider-bound exact promotion and net amount yield an unpaid URL quote',()=>{
 const choice=selection(),s={currency:'aud',amount_subtotal:299,amount_total:199,allow_promotion_codes:false,
  discounts:[{promotion_code:'promo_fixture'}],total_details:{amount_discount:100,amount_tax:18,amount_shipping:0}};
 assert(openPromotionAmount(s,choice)===199);
 for(const override of [{amount_total:200},{amount_subtotal:181},{allow_promotion_codes:true},
  {discounts:[{promotion_code:'promo_other'}]},
  {total_details:{amount_discount:100,amount_tax:18,amount_shipping:1}},
  {discounts:[{promotion_code:'promo_fixture'},{promotion_code:'promo_other'}]}])
  assert(openPromotionAmount({...s,...override},choice)===null);
});
Deno.test('existing provider selection is fingerprinted and remains a preliminary eligibility check',async()=>{
 const result=await resolvePromotion(provider(),'  fixture-code ','cus_owner','prod_plan',299,100);
 assert(validSelection(result,299));assert(result.promotion_id==='promo_fixture');
 assert(result.code_fingerprint.length===64&&!JSON.stringify(result).includes('FIXTURE-CODE'));
});
Deno.test('provider limits, expiry, customer, product and AUD minimum constrain eligible codes',async()=>{
 const cases:[Record<string,unknown>,Record<string,unknown>,string][]=[
  [{customer:'cus_other'},{},'promotion_code_invalid'],
  [{expires_at:99},{},'promotion_code_expired'],
  [{max_redemptions:1,times_redeemed:1},{},'promotion_code_invalid'],
  [{},{max_redemptions:1,times_redeemed:1},'promotion_code_invalid'],
  [{},{redeem_by:100},'promotion_code_expired'],
  [{},{applies_to:{products:['prod_other']}},'promotion_code_not_applicable'],
  [{restrictions:{minimum_amount:300,minimum_amount_currency:'aud'}},{},'promotion_code_not_applicable'],
  [{},{currency:'usd'},'promotion_code_not_applicable'],
  [{},{amount_off:250},'promotion_code_not_applicable'],
 ];
 for(const [p,c,reason] of cases){
  let caught=false;try{await resolvePromotion(provider(p,c),'FIXTURE-CODE','cus_owner','prod_plan',299,100);}
  catch(error){caught=error instanceof Error&&error.message===reason;}
  assert(caught,reason);
 }
});
