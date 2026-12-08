import {
  prepareGeneralTestCustomer as setup, type BindingRepository,
  type CustomerGateway, type GeneralTestCustomer,
} from "../supabase/functions/general-billing-test-webhook/general-test-customer.ts";

const uid="8521b7ea-0e23-4b89-ae5c-97636b31ad42";
const account="acct_1Ujciy6Y3OnFo1tH";
const customer: GeneralTestCustomer={id:"cus_TESTGENERAL1234",livemode:false,metadata:{
  viralquiz_user_id:uid,viralquiz_scope:"general_audience_only",adult_access:"false",environment:"test",
}};
const assert=(value:unknown,reason:string)=>{if(!value)throw Error(reason);};
function fixture(options:{
  reserve?:"reserved"|"already_bound"|"requires_review";
  lookup?:string|null;
  newCustomer?:Partial<GeneralTestCustomer>;
  retrieved?:Partial<GeneralTestCustomer>;
  fail?:string;
}={}){
  const calls={reserve:0,lookup:0,create:0,retrieve:0,complete:0};
  const repo:BindingRepository={
    async reserve(){calls.reserve++;return options.reserve??"reserved";},
    async lookup(){calls.lookup++;return options.lookup??customer.id;},
    async complete(){calls.complete++;if(options.fail==="complete")throw Error();return "completed";},
  };
  const stripe:CustomerGateway={
    async create(metadata, key){
      calls.create++;
      if(options.fail==="create")throw Error();
      assert(key==="viralquiz-general-test-customer-v1-"+uid,"wrong key");
      assert(metadata.viralquiz_scope==="general_audience_only"&&metadata.adult_access==="false","scope");
      return {...customer,...options.newCustomer};
    },
    async retrieve(){
      calls.retrieve++;
      if(options.fail==="retrieve")throw Error();
      return {...customer,...options.retrieved};
    },
  };
  return {repo,stripe,calls};
}
Deno.test("success only after DB reservation, Stripe create and independent re-read",async()=>{
  const f=fixture();
  const r=await setup(f.repo,f.stripe,uid,account,true);
  assert(r.status==="bound"&&r.customerCreated===true,"expected bound");
  assert(!r.checkoutCreated&&!r.entitlementGranted,"must remain locked");
  assert(f.calls.reserve===1&&f.calls.create===1&&f.calls.retrieve===1&&f.calls.complete===1,"flow");
});
Deno.test("retries of pending reservation never create another Stripe customer",async()=>{
  for(const reserve of ["requires_review","already_bound"] as const){
    const f=fixture({reserve});
    const r=await setup(f.repo,f.stripe,uid,account,true);
    assert(f.calls.create===0,"duplicate customer attempted");
    assert(r.checkoutCreated===false&&r.entitlementGranted===false,"unlock");
    if(reserve==="already_bound")assert(r.status==="bound"&&f.calls.retrieve===1,"bound reuse");
    else assert(r.status==="manual_review_required","pending must remain pending");
  }
});
Deno.test("missing feature flag and forged user/account fail before DB/Stripe",async()=>{
  for(const [user,acc,enabled] of [
    [uid,account,false],["bogus",account,true],[uid,"acct_OTHER",true]
  ] as const){
    const f=fixture(); const r=await setup(f.repo,f.stripe,user,acc,enabled);
    assert(r.status==="blocked"&&f.calls.reserve===0&&f.calls.create===0,"preflight");
  }
});
Deno.test("Stripe live, missing metadata and changed identity reject binding",async()=>{
  const cases=[
    {newCustomer:{livemode:true}},
    {newCustomer:{metadata:{...customer.metadata,adult_access:"true"}}},
    {newCustomer:{metadata:{...customer.metadata,viralquiz_user_id:"other"}}},
    {retrieved:{livemode:true}},
    {retrieved:{metadata:{...customer.metadata,viralquiz_scope:"adult"}}},
    {retrieved:{id:"cus_OTHER"}},
  ];
  for(const patch of cases){
    const f=fixture(patch);
    const r=await setup(f.repo,f.stripe,uid,account,true);
    assert(r.status==="manual_review_required"&&f.calls.complete===0,"invalid Stripe evidence");
    assert(!r.entitlementGranted,"content unlocked");
  }
});
Deno.test("Stripe API or DB failure cannot be recovered by automatic create retry",async()=>{
  for(const fail of ["create","retrieve","complete"]){
    const f=fixture({fail});const r=await setup(f.repo,f.stripe,uid,account,true);
    assert(r.status==="manual_review_required","failure "+fail);
    assert(f.calls.create===1&&r.customerCreated===false,"retry or false confirmation");
  }
});
Deno.test("already-bound mapping requires independent Stripe read",async()=>{
  const f=fixture({reserve:"already_bound",retrieved:{livemode:true}});
  const r=await setup(f.repo,f.stripe,uid,account,true);
  assert(r.status==="manual_review_required"&&f.calls.create===0&&f.calls.complete===0,"bad binding");
});
