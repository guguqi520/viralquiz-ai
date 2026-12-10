import {
 TEST_ACCOUNT,PORTAL_CONFIG,TEST_MONTH_PRICE,TEST_YEAR_PRICE,
 verifiedPortalCustomer,verifiedPortalConfig,
 verifiedPortalSubscriptions,verifiedPortalSessionUrl,
} from "./portal-policy.ts";
const uid="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const customer="cus_EXAMPLE123";
const metadata={
 viralquiz_user_id:uid,
 viralquiz_scope:"general_audience_only",
 adult_access:"false",
 environment:"test",
};
const cust={id:customer,object:"customer",livemode:false,deleted:false,metadata};
const configuration={
 id:PORTAL_CONFIG,object:"billing_portal.configuration",livemode:false,active:true,
 features:{invoice_history:{enabled:true},payment_method_update:{enabled:true},
  subscription_cancel:{enabled:true,mode:"at_period_end"},
  subscription_update:{enabled:false}},
};
const subs={object:"list",has_more:false,data:[
 {id:"sub_TEST123",object:"subscription",customer,livemode:false,
  status:"active",metadata:{...metadata},
  items:{has_more:false,data:[{quantity:1,price:{id:TEST_MONTH_PRICE}}]}},
 {id:"sub_TEST456",object:"subscription",customer,livemode:false,
  status:"canceled",metadata:{...metadata},
  items:{has_more:false,data:[{quantity:1,price:{id:TEST_YEAR_PRICE}}]}}
]};
const session={
 object:"billing_portal.session",customer,configuration:PORTAL_CONFIG,
 livemode:false,url:"https://billing.stripe.com/p/session/test_EXAMPLE123",
};
function check(condition:boolean,reason:string){if(!condition)throw Error(reason)}
Deno.test("verified TEST customer and exact portal config permit at-period-end only",()=>{
 check(verifiedPortalCustomer(cust,customer,uid),"good customer rejected");
 check(verifiedPortalConfig(configuration),"good cancellation config rejected");
 check(verifiedPortalSubscriptions(subs,customer,uid),"good subscriptions rejected");
 check(verifiedPortalSessionUrl(session,customer)===session.url,"valid portal URL rejected");
 check(TEST_ACCOUNT==="acct_1Ujciy6Y3OnFo1tH","wrong account scope");
});
Deno.test("forged customer claims, deleted and Live customers are denied",()=>{
 for(const value of [
  {...cust,livemode:true},{...cust,deleted:true},
  {...cust,metadata:{...metadata,viralquiz_user_id:"forged"}},
  {...cust,metadata:{...metadata,environment:"live"}},
  {...cust,metadata:{...metadata,viralquiz_scope:"other"}},
 ]){
  check(!verifiedPortalCustomer(value,customer,uid),"unsafe customer accepted");
 }
});
Deno.test("portal must not permit immediate cancel or subscription upgrades",()=>{
 for(const value of [
  {...configuration,livemode:true},
  {...configuration,active:false},
  {...configuration,features:{...configuration.features,
    subscription_cancel:{enabled:true,mode:"immediately"}}},
  {...configuration,features:{...configuration.features,subscription_update:{enabled:true}}},
  {...configuration,features:{...configuration.features,invoice_history:{enabled:false}}},
 ]){
  check(!verifiedPortalConfig(value),"unsafe portal config accepted");
 }
});
Deno.test("no cross-user, mixed-catalog, partial subscription pages",()=>{
 for(const value of [
  {...subs,has_more:true},
  {...subs,data:[]},
  {...subs,data:[{...subs.data[0],customer:"cus_OTHER123"}]},
  {...subs,data:[{...subs.data[0],metadata:{...metadata,viralquiz_user_id:"forged"}}]},
  {...subs,data:[{...subs.data[0],items:{has_more:false,data:[{quantity:1,price:{id:"price_OTHER123"}}]}}]},
  {...subs,data:[{...subs.data[0],livemode:true}]},
  {...subs,data:[{...subs.data[0],status:"incomplete"}]},
 ]){
  check(!verifiedPortalSubscriptions(value,customer,uid),"unverified subscription accepted");
 }
});
Deno.test("wrong portal merchant, Live or off-domain URL is never returned",()=>{
 for(const value of [
  {...session,livemode:true},
  {...session,customer:"cus_OTHER123"},
  {...session,configuration:"bpc_OTHER123"},
  {...session,url:"https://evil.example/p/session/test_EXAMPLE123"},
  {...session,url:"http://billing.stripe.com/p/session/test_EXAMPLE123"},
  {...session,url:"https://billing.stripe.com/p/session/test_EXAMPLE123?redirect=evil"},
 ]){
  check(verifiedPortalSessionUrl(value,customer)===null,"unsafe portal URL accepted");
 }
});
