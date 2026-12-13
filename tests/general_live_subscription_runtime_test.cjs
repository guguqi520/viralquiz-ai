/* Execute monthly/yearly invoice fulfillment through the real handler.
 * All provider data is isolated offline fixture data, never Live acceptance.
 */
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve,dirname}=require('node:path');
const vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const ROOT=resolve(__dirname,'../supabase/functions/general-live-webhook');
const USER='11111111-1111-4111-8111-111111111111';
const FULFILL='vq_live_public_fulfill_subscription_v1';
const previews=JSON.parse(readFileSync(resolve(ROOT,'inclusive-tax-provider-fixtures.json'),'utf8'));
async function scenario(options={}){
 const plan=options.plan??'general_premium_monthly',gross=plan==='general_premium_monthly'?999:7999;
 const trace=[],body=structuredClone(previews.AU[plan]),line=body.lines.data[0];
 line.period={start:1796910000,end:1796910000+(plan==='general_premium_monthly'?30:365)*86400};
 const price=line.pricing.price_details.price,product=line.pricing.price_details.product;
 const metadata={viralquiz_user_id:USER,viralquiz_plan_id:plan,content_bank:'general_content',adult_access:'false',environment:'live'};
 const fixtures={
  invoice:{...body,id:'in_Fixture',object:'invoice',livemode:true,status:'paid',customer:'cus_Fixture',
   parent:{subscription_details:{subscription:'sub_Fixture'}},amount_due:gross,amount_paid:gross,amount_remaining:0,
   collection_method:'charge_automatically',billing_reason:options.renewal?'subscription_cycle':'subscription_create',paid_out_of_band:false},
  payment:{id:'inpay_Fixture',object:'invoice_payment',livemode:true,invoice:'in_Fixture',status:'paid',currency:'aud',
   amount_paid:gross,payment:{type:'payment_intent',payment_intent:'pi_Fixture'}},
  intent:{id:'pi_Fixture',object:'payment_intent',livemode:true,status:'succeeded',customer:'cus_Fixture',
   currency:'aud',amount:gross,amount_received:gross,latest_charge:'ch_Fixture'},
  charge:{id:'ch_Fixture',object:'charge',livemode:true,status:'succeeded',customer:'cus_Fixture',
   payment_intent:'pi_Fixture',paid:true,captured:true,currency:'aud',amount:gross,amount_captured:gross,
   refunded:false,disputed:false,amount_refunded:0},
  session:{id:'cs_live_Fixture',livemode:true,mode:'subscription',status:'complete',payment_status:'paid',
   customer:'cus_Fixture',subscription:'sub_Fixture',client_reference_id:USER,metadata,
   automatic_tax:{enabled:true,status:'complete',liability:{type:'self'},disabled_reason:null},
   consent_collection:{terms_of_service:'required'},consent:{terms_of_service:'accepted'}},
  subscription:{id:'sub_Fixture',object:'subscription',livemode:true,customer:'cus_Fixture',status:'active',metadata},
  customer:{id:'cus_Fixture',object:'customer',livemode:true,metadata},
 };
 const promotion={version:1,promotion_id:'promo_Fixture',coupon_id:'fixture_coupon',code_fingerprint:'a'.repeat(64),gross,kind:'amount',value:100,duration:'forever',duration_months:null,...options.selection};
 if(options.promotion){
  const paid=gross-100,tax=Math.round(paid/11),d={id:'di_Fixture',object:'discount',source:{type:'coupon',coupon:'fixture_coupon'},
   promotion_code:'promo_Fixture',customer:'cus_Fixture',subscription:'sub_Fixture',checkout_session:null,invoice_item:null,subscription_item:null,customer_account:null};
  Object.assign(fixtures.invoice,{total:paid,amount_due:paid,amount_paid:paid,total_excluding_tax:paid-tax,discounts:[d],
   total_discount_amounts:[{amount:100,discount:d.id}],total_pretax_credit_amounts:[{amount:100,discount:d.id,type:'discount'}]});
  for(const t of fixtures.invoice.total_taxes)t.amount=tax;
  for(const t of fixtures.invoice.lines.data[0].taxes)t.amount=tax;
  Object.assign(fixtures.invoice.lines.data[0],{discounts:[],discount_amounts:[{amount:100,discount:d.id}],pretax_credit_amounts:[{amount:100,discount:d.id,type:'discount'}]});
  fixtures.payment.amount_paid=paid;fixtures.intent.amount=paid;fixtures.intent.amount_received=paid;
  fixtures.charge.amount=paid;fixtures.charge.amount_captured=paid;
 }
 for(const [key,value] of Object.entries(options.change??{}))Object.assign(fixtures[key],value);
 const event={id:'evt_Fixture',livemode:true,type:'invoice.paid',created:1796910001,data:{object:fixtures.invoice}};
 let reads=0;
 const provider={
  webhooks:{constructEventAsync:async()=>event},
  accounts:{retrieve:async()=>({id:'acct_1Ujciy6Y3OnFo1tH'})},
  prices:{retrieve:async()=>({id:price,product,livemode:true,currency:'aud',unit_amount:gross,tax_behavior:'inclusive'})},
  invoices:{retrieve:async()=>{trace.push('invoice.read');return structuredClone(fixtures.invoice);}},
  invoicePayments:{list:async()=>({has_more:false,data:options.noPayment?[]:[structuredClone(fixtures.payment)]})},
  paymentIntents:{retrieve:async()=>{trace.push('intent.read');return structuredClone(fixtures.intent);}},
  charges:{retrieve:async()=>{trace.push('charge.read');reads++;return structuredClone({...fixtures.charge,...(reads>1?options.laterCharge:{})});}},
  subscriptions:{retrieve:async()=>structuredClone(fixtures.subscription)},
  customers:{retrieve:async()=>structuredClone(fixtures.customer)},
  checkout:{sessions:{
   list:async()=>({has_more:false,data:[structuredClone(fixtures.session)]}),
   retrieve:async()=>structuredClone(fixtures.session),
  }},
 };
 function FakeStripe(){return provider;}
 FakeStripe.createSubtleCryptoProvider=()=>({});
 let handler;
 const env={GENERAL_STRIPE_LIVE_WEBHOOK_SECRET:'whsec_offline_fixture',GENERAL_STRIPE_LIVE_SECRET_KEY:'sk_live_offline_fixture',
  GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED:'true',SUPABASE_SECRET_KEYS:'{"default":"sb_secret_offline_fixture"}'};
 const context=vm.createContext({console:{error(){}},URL,Request,Response,Headers,TextDecoder,TextEncoder,Uint8Array,structuredClone,
  Deno:{env:{get:key=>env[key]},serve:fn=>{handler=fn;}},
  fetch:async(url,request)=>{
   const name=url.split('/').pop();trace.push(name);
   if(name==='vq_live_public_launch_status_v1')return Response.json({ok:true,operator_launch_authorized:true,
    fulfillment_authorized:true,live_e2e_verified:false,...options.authorization});
   if(name==='vq_live_pending_order_lookup_v1')return Response.json({ok:true,adult_access:false,plan_id:plan,
    price_id:price,user_id:USER,checkout_id:'cs_live_Fixture',...options.binding});
   if(name==='vq_live_promotion_lookup_v1')return Response.json(options.promotion&&!options.unboundPromotion?{ok:true,user_id:USER,
    customer_id:'cus_Fixture',checkout_id:'cs_live_Fixture',plan_id:plan,price_id:price,selection:promotion}:{ok:false});
   assert.equal(name,FULFILL,'Invoice must use the atomic public wrapper');
   const data=JSON.parse(request.body);
   assert.equal(data.p_user_id,USER);assert.equal(data.p_invoice,'in_Fixture');
   assert.equal(data.p_subscription,'sub_Fixture');assert.equal(data.p_checkout,'cs_live_Fixture');
   assert.equal(data.p_period_start,new Date(line.period.start*1000).toISOString());
   assert.equal(data.p_period_end,new Date(line.period.end*1000).toISOString());
   return Response.json({ok:true,fulfilled:true,adult_access:false});
  }});
 const stripe=new vm.SyntheticModule(['default'],function(){this.setExport('default',FakeStripe);},{context});
 const modules=new Map();
 async function load(file){
  if(modules.has(file))return modules.get(file);
  assert.ok((file.startsWith(ROOT+'/')||file===resolve(ROOT,'../general-live-checkout/promotion.ts')));
  const mod=new vm.SourceTextModule(stripTypeScriptTypes(readFileSync(file,'utf8'),{mode:'strip'}),{context,identifier:file});
  modules.set(file,mod);
  await mod.link((spec,parent)=>spec==='npm:stripe@22.0.0'?stripe:load(resolve(dirname(parent.identifier),spec)));
  return mod;
 }
 await(await load(resolve(ROOT,'index.ts'))).evaluate();
 const r=await handler(new Request('https://offline.invalid',{method:'POST',headers:{'stripe-signature':'offline'},body:'offline signed fixture'}));
 return {status:r.status,message:await r.text(),trace};
}
async function run(){
 let count=0;
 for(const plan of ['general_premium_monthly','general_premium_annual'])for(const renewal of [false,true]){
  const r=await scenario({plan,renewal});
  assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.trace.filter(x=>x===FULFILL).length,1);
  assert.equal(r.trace.filter(x=>x==='charge.read').length,2);
  assert.ok(r.trace.lastIndexOf('charge.read')<r.trace.indexOf(FULFILL));count++;
 }
 const cases={
  'no captured payment':{noPayment:true},
  'manually paid invoice':{change:{invoice:{paid_out_of_band:true}}},
  'partial refund':{change:{charge:{amount_refunded:1}}},
  'full refund':{change:{charge:{refunded:true,amount_refunded:999}}},
  'dispute':{change:{charge:{disputed:true}}},
  'wrong charge customer':{change:{charge:{customer:'cus_Other'}}},
  'wrong private owner':{binding:{user_id:'00000000-0000-4000-8000-000000000000'}},
  'wrong subscription owner':{change:{subscription:{metadata:{viralquiz_user_id:'other'}}}},
  'missing original consent':{change:{session:{consent:null}}},
  'incomplete original tax':{change:{session:{automatic_tax:{enabled:true,status:'requires_location_inputs'}}}},
  'unapproved launch':{authorization:{operator_launch_authorized:false}},
  'paused fulfillment':{authorization:{fulfillment_authorized:false}},
  'refund while owner is checked':{laterCharge:{refunded:true,amount_refunded:999}},
  'dispute while owner is checked':{laterCharge:{disputed:true}},
 };
 for(const [name,options] of Object.entries(cases)){
  const r=await scenario(options);assert.equal(r.status,503,name+': '+JSON.stringify(r));
  assert.ok(!r.trace.includes(FULFILL),name);count++;
 }
 for(const plan of ['general_premium_monthly','general_premium_annual'])for(const renewal of [false,true]){
  const r=await scenario({plan,renewal,promotion:true});assert.equal(r.status,200,JSON.stringify(r));assert.ok(r.trace.includes(FULFILL));count++;
 }
 for(const [label,options] of Object.entries({
  'missing private promotion':{unboundPromotion:true},
  'another promotion ID':{selection:{promotion_id:'promo_Other'}},
  'another coupon ID':{selection:{coupon_id:'other_coupon'}},
  'altered discount amount':{selection:{value:101}},
  'post-read partial refund':{laterCharge:{amount_refunded:1}},
  'post-read dispute':{laterCharge:{disputed:true}},
  'unpaid discounted balance':{change:{invoice:{amount_paid:1}}},
  'foreign invoice owner':{change:{invoice:{customer:'cus_Other'}}},
  'unexpanded provider discount':{change:{invoice:{discounts:['di_Fixture']}}},
  'unexpected extra discount':{change:{invoice:{total_discount_amounts:[{amount:50,discount:'di_Fixture'},{amount:50,discount:'di_Other'}]}}},
 })){
  const r=await scenario({promotion:true,...options});assert.equal(r.status,503,label+JSON.stringify(r));assert.ok(!r.trace.includes(FULFILL),label);count++;
 }
 console.log('PASS '+count+' subscription invoice handler scenarios (offline only; no payment evidence)');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
