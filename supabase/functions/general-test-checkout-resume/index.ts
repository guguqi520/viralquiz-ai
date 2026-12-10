// Read-only recovery of an existing, personally owned Stripe TEST checkout.
// No customer creation, no payment creation, no entitlement or live billing.
import Stripe from "npm:stripe@22.0.0";

const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
const ORIGIN="https://playviralquiz.com";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
const PRICE="price_1UkMG96Y3OnFo1tH4LEWPqpE";
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const HEADERS={
 "Content-Type":"application/json","Cache-Control":"private, no-store",
 "Access-Control-Allow-Origin":ORIGIN,
 "Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info",
 "Access-Control-Allow-Methods":"POST,OPTIONS",
 "Vary":"Origin","X-Content-Type-Options":"nosniff"
};
function reply(status:number,reason:string,extra:Record<string,unknown>={}){
 return Response.json({ok:status===200,reason,testMode:true,
  checkoutCreated:false,paymentCompleted:false,entitlementGranted:false,
  productionAccessGranted:false,...extra},{status,headers:HEADERS});
}
function serviceKey():string{
 try{
  const x=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}").default;
  if(typeof x==="string"&&x.startsWith("sb_secret_"))return x;
 }catch{}
 const x=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 if(x.startsWith("eyJ"))return x;
 throw Error("server_key_unavailable");
}
async function readReservation(userId:string):Promise<Record<string,unknown>>{
 const key=serviceKey();
 const r=await fetch(BASE+"/rest/v1/rpc/vq_general_test_open_checkout_v1",{
  method:"POST",cache:"no-store",redirect:"error",
  headers:{"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"},
  body:JSON.stringify({p_user_id:userId})
 });
 if(!r.ok)throw Error("reservation_read_failed");
 const value=await r.json();
 if(!value||typeof value!=="object"||Array.isArray(value))
  throw Error("reservation_invalid");
 return value as Record<string,unknown>;
}
Deno.serve(async(req:Request)=>{
 if(req.headers.get("origin")!==ORIGIN)return reply(403,"invalid_origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:HEADERS});
 if(req.method!=="POST")return reply(405,"method_not_allowed");
 const tokenHeader=req.headers.get("authorization")??"";
 if(!tokenHeader.startsWith("Bearer "))return reply(401,"login_required");
 const jwt=tokenHeader.slice(7);
 if(jwt.length<20||jwt.length>8192||jwt.split(".").length!==3||
    !/^[A-Za-z0-9_.-]+$/.test(jwt))return reply(401,"invalid_login");
 let body:unknown;
 try{
  const raw=await req.text();
  if(raw.length>128)return reply(413,"request_too_large");
  body=JSON.parse(raw);
 }catch{return reply(400,"invalid_json")}
 if(!body||typeof body!=="object"||Array.isArray(body)||
    Object.keys(body).length!==1||
    (body as Record<string,unknown>).action!=="resume")
  return reply(400,"unsupported_action");

 let userId:string;
 try{
  const r=await fetch(BASE+"/auth/v1/user",{
   headers:{"apikey":PUB,"Authorization":"Bearer "+jwt},
   cache:"no-store",redirect:"error"
  });
  if(!r.ok)return reply(401,"login_required");
  const user=await r.json();
  if(typeof user.id!=="string"||!UUID.test(user.id))
   return reply(401,"invalid_user");
  userId=user.id;
 }catch{return reply(503,"auth_unavailable")}

 // Recovery is read-only: require the authenticated user's existing,
 // durable TEST reservation and independently confirm its Stripe ownership.
 // A separate account-level allowlist is not applicable to restoring an
 // already-owned order; it belongs only on endpoints that CREATE Checkouts.
 const apiKey=Deno.env.get("GENERAL_STRIPE_TEST_SECRET_KEY")??"";
 if(!apiKey.startsWith("sk_test_"))return reply(503,"test_key_unavailable");
 try{
  const reservation=await readReservation(userId);
  if(reservation.ok!==true)return reply(404,"no_existing_checkout");
  const checkout=reservation.checkout_id;
  const customer=reservation.customer_id;
  if(reservation.environment!=="stripe_test"||
     reservation.plan_id!=="general_pass_3d"||
     reservation.price_id!==PRICE||reservation.reservation_state!=="recorded"||
     typeof checkout!=="string"||!/^cs_test_[A-Za-z0-9]+$/.test(checkout)||
     typeof customer!=="string"||!/^cus_[A-Za-z0-9]+$/.test(customer))
   return reply(503,"reservation_mismatch");

  const stripe=new Stripe(apiKey);
  const account=await stripe.accounts.retrieve(null);
  if(account.id!==ACCOUNT)return reply(503,"wrong_stripe_account");
  const session=await stripe.checkout.sessions.retrieve(checkout);
  if(session.id!==checkout||session.livemode!==false||session.mode!=="payment"||
     session.customer!==customer||session.client_reference_id!==userId||
     session.currency!=="aud"||session.amount_total!==299)
   return reply(503,"checkout_identity_mismatch");

  const lines=await stripe.checkout.sessions.listLineItems(checkout,{limit:3});
  if(lines.has_more||lines.data.length!==1||lines.data[0].quantity!==1||
     lines.data[0].price?.id!==PRICE)
   return reply(503,"checkout_line_items_mismatch");
  if(session.status==="expired"||session.expires_at*1000<=Date.now())
   return reply(200,"checkout_expired",{checkoutOpen:false});
  if(session.status==="complete")
   return reply(200,"checkout_completed",{checkoutOpen:false});
  if(session.status!=="open"||session.payment_status!=="unpaid")
   return reply(503,"checkout_state_requires_review");
  if(typeof session.url!=="string")return reply(503,"checkout_url_missing");
  const url=new URL(session.url);
  if(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com"||
     url.username||url.password)
   return reply(503,"checkout_url_invalid");
  return reply(200,"existing_checkout_open",{
   checkoutOpen:true,checkoutUrl:session.url,planId:"general_pass_3d",
   amountMinor:299,currency:"aud",expiresAt:session.expires_at
  });
 }catch{return reply(503,"checkout_recovery_unavailable")}
});
