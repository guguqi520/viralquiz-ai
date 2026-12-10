// Single-user, general-audience-only, ONE-SHOT Stripe TEST Checkout.
// Defaults OFF. No live charges, member entitlements or adult access.
// A test Session can only be started after an authenticated allowlisted
// user, verified TEST Stripe account, bound Customer and durable DB reservation.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import Stripe from "npm:stripe@22.0.0";
import { withSupabase } from "npm:@supabase/server@1";
import catalog from "../../general-test-catalog.json" with { type:"json" };
import {
  verifyTestCheckoutCatalog,verifyBoundTestCustomer,
  noExistingTestPurchases,type PlanId,
} from "./policy.ts";

const ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
const ORIGIN="https://playviralquiz.com";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID=/^cus_[A-Za-z0-9]+$/;
const HEADERS={
 "Content-Type":"application/json","Cache-Control":"no-store",
 "Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"POST, OPTIONS",
 "Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info",
 "Vary":"Origin",
};
function result(reason:string,status=503,extra:Record<string,unknown>={}) {
 return Response.json({ok:false,reason,checkoutCreated:false,
  paymentCompleted:false,entitlementGranted:false,adultAccess:false,
  testMode:true,...extra},{status,headers:HEADERS});
}
const userHandler=withSupabase({auth:"user"},async(req,ctx)=>{
 if(req.method!=="POST")return result("method_not_allowed",405);
 if(req.headers.get("origin")!==ORIGIN)return result("wrong_origin",403);
 const userId=ctx.userClaims?.id;
 if(typeof userId!=="string"||!UUID.test(userId))
   return result("authenticated_user_required",401);
 let payload:unknown;
 const length=Number(req.headers.get("content-length")??"0");
 if(!Number.isSafeInteger(length)||length<0||length>1024)
   return result("invalid_body",413);
 try{payload=await req.json()}catch{return result("invalid_json",400)}
 if(!payload||Array.isArray(payload)||typeof payload!=="object")
   return result("invalid_json",400);
 const o=payload as Record<string,unknown>;
 const keys=Object.keys(o);
 if(keys.length===1&&o.action==="connection_check")
   return Response.json({ok:true,connected:true,authenticated:true,
      testMode:true,checkoutCreated:false,paymentCompleted:false,
      entitlementGranted:false,adultAccess:false},{headers:HEADERS});
 if(keys.length!==2 ||
    !["checkout_preflight","start_test_checkout"].includes(String(o.action)) ||
    typeof o.plan_id!=="string")
   return result("unsupported_action",400);
 const action=o.action as string,requestedId=o.plan_id as string;
 if(!["general_pass_3d","general_premium_monthly","general_premium_annual"].includes(requestedId))
   return result("invalid_plan_id",400);
 const planId=requestedId as PlanId;
 // Public Checkout is STILL disabled; only one configured user can test.
 const allowed=Deno.env.get("GENERAL_TEST_ALLOWED_USER_ID")??"";
 if(!UUID.test(allowed)||userId.toLowerCase()!==allowed.toLowerCase())
   return result("test_user_not_allowed",403);
 const enabled=Deno.env.get("GENERAL_TEST_CHECKOUT_ENABLED")==="true";
 if(action==="start_test_checkout"&&!enabled)
   return result("test_checkout_disabled");
 const key=Deno.env.get("GENERAL_STRIPE_TEST_SECRET_KEY")??"";
 if(!key.startsWith("sk_test_")||key.length<20)
   return result("stripe_test_credentials_unavailable");
 if(catalog.mode!=="stripe_test"||catalog.stripe_account_id!==ACCOUNT||
    catalog.checkout_enabled!==false||catalog.entitlement_enabled!==false||
    catalog.automatic_tax_enabled!==false||catalog.gst_registered!==false||
    catalog.plans?.length!==3)
   return result("private_catalog_state_invalid");

 const item=catalog.plans.find((p)=>p.plan_id===planId);
 if(!item||item.adult_access!==false)return result("plan_not_in_general_catalog",409);

 const admin=ctx.supabaseAdmin;
 if(!admin)return result("restricted_database_unavailable");

 const stripe=new Stripe(key);
 try {
   const account=await stripe.accounts.retrieve(null);
   if(account.id!==ACCOUNT)return result("stripe_account_mismatch",409);

   // Fresh API checks: inactive TEST prices cannot start Checkout until
   // explicitly enabled on Stripe, even if a feature flag was set.
   const [p,price]=await Promise.all([
      stripe.products.retrieve(item.product_id),
      stripe.prices.retrieve(item.price_id),
   ]);
   const decision=verifyTestCheckoutCatalog({...item,plan_id:planId,adult_access:false},{
       id:p.id,active:p.active,livemode:p.livemode,metadata:p.metadata,
     },{
       id:price.id,active:price.active,livemode:price.livemode,
       product_id:typeof price.product==="string"?price.product:price.product.id,
       currency:price.currency,unit_amount:price.unit_amount,
       type:price.type,tax_behavior:price.tax_behavior??"unspecified",
       recurring:price.recurring
        ?{interval:price.recurring.interval,interval_count:price.recurring.interval_count}
        :null,
       metadata:price.metadata,
     });
   if(!decision.allowed||!decision.mode)
      return result("test_plan_not_active_or_verified",409);

   // The authenticated user must have a previously verified TEST Customer.
   // This endpoint NEVER creates or accepts a customer ID from the browser.
   const lookup=await admin.rpc("general_test_customer_lookup",{p_user_id:userId});
   const customerId=lookup.data;
   if(lookup.error||typeof customerId!=="string"||!ID.test(customerId))
     return result("verified_test_customer_required",409);
   const c=await stripe.customers.retrieve(customerId);
   if(c.deleted||!verifyBoundTestCustomer(userId,customerId,{
     id:c.id,deleted:false,livemode:c.livemode,metadata:c.metadata,
   }))return result("customer_verification_failed",409);

   // Reject any historical subscription/session, including unresolved ones.
   const [subscriptions,sessions]=await Promise.all([
      stripe.subscriptions.list({customer:customerId,status:"all",limit:100}),
      stripe.checkout.sessions.list({customer:customerId,limit:100}),
   ]);
   if(!noExistingTestPurchases(subscriptions,sessions))
     return result("previous_test_purchase_requires_review",409);

   // A new TEST order is only safe when lifecycle coverage AND its
   // independent fulfillment/revocation acceptance are both recorded.
   // Neither condition is inferred merely from enabling a Stripe endpoint.
   const requiredLifecycle=[
     "checkout.session.completed","invoice.paid",
     "invoice.payment_failed","customer.subscription.deleted",
     "charge.refunded","charge.dispute.created"
   ];
   const endpoints=await stripe.webhookEndpoints.list({limit:100});
   const expectedWebhook="https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/general-billing-test-webhook";
   const connected=endpoints.data.find(e=>e.livemode===false&&e.url===expectedWebhook&&e.status==="enabled");
   const webhooksReady=!!connected&&requiredLifecycle.every(t=>
     connected.enabled_events.includes(t)||connected.enabled_events.includes("*"));
   const lifecycleVerified=Deno.env.get("GENERAL_TEST_LIFECYCLE_E2E_VERIFIED")==="true";
   if(!webhooksReady||!lifecycleVerified)
     return result("test_webhook_or_revocation_not_ready",409);

   if(action==="checkout_preflight"){
     // Read-only successful preflight. Does not reserve or create.
     return Response.json({ok:true,preflightPassed:true,
       planId,testMode:true,checkoutEnabled:enabled,
       checkoutCreated:false,paymentCompleted:false,
       entitlementGranted:false,adultAccess:false},{headers:HEADERS});
   }

   // One SQL reservation, committed BEFORE any external Stripe create.
   // A failed Stripe request is NOT retried automatically.
   const reservation=await admin.rpc("general_test_checkout_reserve",{
      p_user_id:userId,p_plan_id:planId,p_price_id:item.price_id,
   });
   if(reservation.error||reservation.data!=="reserved")
     return result("checkout_reservation_requires_review",409);

   // Only test cards are accepted. No tax is collected; GST not registered.
   const session=await stripe.checkout.sessions.create({
     mode:decision.mode,customer:customerId,
     payment_method_types:["card"],
     line_items:[{price:item.price_id,quantity:1}],
     client_reference_id:userId,
     automatic_tax:{enabled:false},
     metadata:{viralquiz_scope:"general_audience_only",
       adult_access:"false",viralquiz_plan_id:planId,environment:"test"},
     ...(decision.mode==="subscription"?{subscription_data:{metadata:{
       viralquiz_scope:"general_audience_only",adult_access:"false",
       viralquiz_plan_id:planId,viralquiz_user_id:userId,
     }}}:{}),
     success_url:ORIGIN+"/general-test-console.html?test_return=success",
     cancel_url:ORIGIN+"/general-test-console.html?test_return=cancel",
   },{idempotencyKey:"viralquiz-general-checkout-test-v1-"+userId});
   if(!/^cs_test_[A-Za-z0-9]+$/.test(session.id)||
      session.livemode!==false||session.status!=="open"||
      session.mode!==decision.mode||
      session.customer!==customerId||
      typeof session.url!=="string"||
      new URL(session.url).hostname!=="checkout.stripe.com")
      return result("stripe_checkout_needs_manual_review",503);

   const completed=await admin.rpc("general_test_checkout_complete",{
      p_user_id:userId,p_session_id:session.id,
   });
   if(completed.error||completed.data!=="recorded")
      return result("test_checkout_record_needs_review",503);

   // This URL opens TEST payment UI only for the single allowlisted tester.
   // A redirect or TEST payment is never proof of membership.
   return Response.json({ok:true,checkoutCreated:true,checkoutUrl:session.url,
      planId,testMode:true,paymentCompleted:false,
      entitlementGranted:false,adultAccess:false},{headers:HEADERS});
 }catch{
   // If Stripe.create succeeded but the connection failed, the reservation
   // remains pending/recorded. Never blindly retry checkout creation.
   return result("stripe_test_validation_or_checkout_unavailable",503);
 }
});
export default {
 fetch(req:Request,ctx:unknown) {
   if(req.method==="OPTIONS"){
     if(req.headers.get("origin")!==ORIGIN)return result("wrong_origin",403);
     return new Response(null,{status:204,headers:HEADERS});
   }
   // The runtime context is passed unchanged to Supabase's auth wrapper.
   return userHandler(req,ctx as never);
 }
};
