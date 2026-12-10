import {
 ACCOUNT,validAccount,validOwnerCustomer,validOwnerSubscriptions,
 validPortalConfig,validPortalUrl
} from "./policy.ts";
const uid="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const customer="cus_TestLiveOwner123",configurationId="bpc_LiveTest123";
const meta={viralquiz_user_id:uid,viralquiz_plan_id:"general_premium_monthly",
  content_bank:"general_content",environment:"live",adult_access:"false"};
const customerRow={id:customer,object:"customer",livemode:true,deleted:false,metadata:meta};
const recurring={id:"sub_MyLiveSubscription123",object:"subscription",
 customer,livemode:true,status:"active",metadata:meta,
 items:{has_more:false,data:[{quantity:1,price:{
  id:"price_1Ukjbn6Y3OnFo1tHtILgD77t",product:"prod_VmIBKMsCRI59Iw",
  currency:"aud",unit_amount:999
 }}]}};
const subs={object:"list",has_more:false,data:[recurring]};
const portal={
 id:configurationId,object:"billing_portal.configuration",livemode:true,active:true,
 default_return_url:"https://playviralquiz.com/member-login.html",
 business_profile:{privacy_policy_url:"https://playviralquiz.com/privacy.html",
  terms_of_service_url:"https://playviralquiz.com/premium-billing-terms.html"},
 features:{invoice_history:{enabled:true},payment_method_update:{enabled:true},
 subscription_cancel:{enabled:true,mode:"at_period_end"},
 subscription_update:{enabled:false}}
};
const session={object:"billing_portal.session",livemode:true,customer,
 configuration:configurationId,
 url:"https://billing.stripe.com/p/session/live_EXAMPLE123"};
function check(ok:boolean,reason:string){if(!ok)throw Error(reason)}
Deno.test("existing verified Live customer can access cancel-at-period-end portal",()=>{
 check(ACCOUNT==="acct_1Ujciy6Y3OnFo1tH","wrong merchant");
 check(validAccount({id:ACCOUNT,country:"AU"}),"account refused");
 check(validOwnerCustomer(customerRow,customer,uid),"customer refused");
 check(validOwnerSubscriptions(subs,customer,uid),"subscription refused");
 check(validPortalConfig(portal,configurationId),"portal refused");
 check(validPortalUrl(session,customer,configurationId)===session.url,"url refused");
});
Deno.test("self-service remains possible when new checkout or charges paused",()=>{
 check(validAccount({id:ACCOUNT,country:"AU",charges_enabled:false}),
       "cancellation incorrectly coupled to new payments");
 check(validOwnerSubscriptions({...subs,data:[{...recurring,status:"canceled"}]},customer,uid),
       "canceled existing subscriber cannot inspect billing history");
});
Deno.test("forged or test-mode customer never gains access",()=>{
 for(const row of [
 {...customerRow,livemode:false},
 {...customerRow,deleted:true},
 {...customerRow,metadata:{...meta,viralquiz_user_id:"other"}},
 {...customerRow,metadata:{...meta,environment:"test"}},
 {...customerRow,metadata:{...meta,content_bank:"other"}},
 {...customerRow,metadata:{...meta,adult_access:"true"}},
 ]){
  check(!validOwnerCustomer(row,customer,uid),"unverified Customer accepted");
 }
 check(!validAccount({id:"acct_OTHER123",country:"AU"}),"wrong Stripe account");
});
Deno.test("mixed customer catalogs, extra items and incomplete pages denied",()=>{
 for(const bad of [
 {...subs,has_more:true},{...subs,data:[]},
 {...subs,data:[{...recurring,customer:"cus_Other123"}]},
 {...subs,data:[{...recurring,metadata:{...meta,viralquiz_user_id:"other"}}]},
 {...subs,data:[{...recurring,metadata:{...meta,viralquiz_plan_id:"general_premium_annual"}}]},
 {...subs,data:[{...recurring,livemode:false}]},
 {...subs,data:[{...recurring,status:"incomplete"}]},
 {...subs,data:[{...recurring,items:{has_more:true,data:recurring.items.data}}]},
 {...subs,data:[{...recurring,items:{has_more:false,data:[...recurring.items.data, ...recurring.items.data]}}]},
 {...subs,data:[{...recurring,items:{has_more:false,data:[{quantity:1,price:{
 id:"price_Legacy",product:"prod_Legacy",unit_amount:999,currency:"aud"}}]}}]},
 ]){
  check(!validOwnerSubscriptions(bad,customer,uid),"unsafe subscriptions accepted");
 }
});
Deno.test("portal must reject immediate cancellations and price switching",()=>{
 for(const bad of [
 {...portal,livemode:false},{...portal,active:false},
 {...portal,features:{...portal.features,subscription_update:{enabled:true}}},
 {...portal,features:{...portal.features,subscription_cancel:{enabled:true,mode:"immediately"}}},
 {...portal,features:{...portal.features,invoice_history:{enabled:false}}},
 {...portal,default_return_url:"https://evil.example/"},
 {...portal,business_profile:{privacy_policy_url:"https://evil.example/privacy"}},
 {...portal,business_profile:{...portal.business_profile,terms_of_service_url:"https://evil.example/terms"}},
 ]){
  check(!validPortalConfig(bad,configurationId),"unsafe portal accepted");
 }
});
Deno.test("no offsite URLs, test sessions or cross-owner redirects",()=>{
 for(const bad of [
 {...session,livemode:false},
 {...session,customer:"cus_Other123"},
 {...session,configuration:"bpc_Other123"},
 {...session,url:"https://evil.example/p/session/live_EXAMPLE123"},
 {...session,url:"http://billing.stripe.com/p/session/live_EXAMPLE123"},
 {...session,url:"https://billing.stripe.com/p/session/test_EXAMPLE123"},
 {...session,url:"https://billing.stripe.com/p/session/live_EXAMPLE123?redirect=x"},
 ]){
  check(validPortalUrl(bad,customer,configurationId)===null,
        "unsafe portal session accepted");
 }
});
