const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
const ORIGIN="https://playviralquiz.com";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
const WEBHOOK="we_1UkOKY6Y3OnFo1tH5VlnLVdd";
const EVENTS=["checkout.session.completed","invoice.paid","invoice.payment_failed",
 "customer.subscription.deleted","charge.refunded","charge.dispute.created"];
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const HEADERS={"Content-Type":"application/json","Cache-Control":"private, no-store",
 "Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info",
 "Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin","X-Content-Type-Options":"nosniff"};
const answer=(status,reason,data)=>Response.json(data??{ok:false,reason},{status,headers:HEADERS});
function serviceKey(){
 try{const s=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}").default;
 if(typeof s==="string"&&s.startsWith("sb_secret_"))return s;}catch{}
 const s=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 if(s.startsWith("eyJ"))return s;
 throw Error("server_auth_unavailable");
}
Deno.serve(async(req)=>{
 if(req.headers.get("origin")!==ORIGIN)return answer(403,"wrong_origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:HEADERS});
 if(req.method!=="POST")return answer(405,"method_not_allowed");
 const auth=req.headers.get("authorization")??"";
 if(!auth.startsWith("Bearer "))return answer(401,"login_required");
 const jwt=auth.slice(7);
 if(jwt.length<20||jwt.length>8192||jwt.split(".").length!==3)return answer(401,"invalid_session");
 let body;
 try{const text=await req.text();if(text.length>128)return answer(413,"too_large");body=JSON.parse(text);}
 catch{return answer(400,"invalid_json")}
 if(!body||typeof body!=="object"||Array.isArray(body)||
 Object.keys(body).length!==1||body.action!=="audit")return answer(400,"invalid_action");
 try{
  const u=await fetch(BASE+"/auth/v1/user",{
   headers:{"apikey":PUB,"Authorization":"Bearer "+jwt},redirect:"error",cache:"no-store"});
  if(!u.ok)return answer(401,"login_required");
  const user=await u.json();
  if(!UUID.test(user?.id??""))return answer(401,"invalid_user");
  const allowed=Deno.env.get("GENERAL_TEST_ALLOWED_USER_ID")??"";
  if(!UUID.test(allowed)||allowed.toLowerCase()!==user.id.toLowerCase())
   return answer(403,"tester_not_allowlisted");
 }catch{return answer(503,"login_check_unavailable")}
 try{
  const testKey=Deno.env.get("GENERAL_STRIPE_TEST_SECRET_KEY")??"";
  if(!testKey.startsWith("sk_test_"))return answer(503,"stripe_test_key_unavailable");
  const stripeReq=await fetch("https://api.stripe.com/v1/webhook_endpoints/"+WEBHOOK,{
   headers:{"Authorization":"Bearer "+testKey},redirect:"error",cache:"no-store"});
  if(!stripeReq.ok)return answer(503,"stripe_webhook_lookup_failed");
  const dest=await stripeReq.json();
  const covered=dest?.livemode===false&&dest?.status==="enabled"&&
    dest?.url===BASE+"/functions/v1/general-billing-test-webhook"&&
    Array.isArray(dest.enabled_events)&&EVENTS.every(e=>dest.enabled_events.includes(e));
  const key=serviceKey();
  const dbReq=await fetch(BASE+"/rest/v1/rpc/vq_general_test_delivery_snapshot_v1",{
   method:"POST",headers:{"apikey":key,"Authorization":"Bearer "+key,
   "Content-Type":"application/json"},body:"{}",redirect:"error",cache:"no-store"});
  if(!dbReq.ok)return answer(503,"database_snapshot_unavailable");
  const db=await dbReq.json();
  if(db?.ok!==true||db.environment!=="stripe_test"||
    db.production_billing_enabled!==false||db.production_content_enabled!==false)
   return answer(503,"production_gate_not_locked");
  return answer(200,"ok",{ok:true,mode:"stripe_test",event_types_covered:covered,
   expected_event_count:EVENTS.length,configured_event_count:covered?EVENTS.length:0,
   webhook_enabled:dest.status==="enabled",database:db,
   signed_transport_proven:db.signed_transport_verified===true,
   signed_transport_event_count:db.signed_transport_event_count??0,
   real_delivery_proven:false,live_checkout_enabled:false,
   production_membership_granted:false,
   remaining_blockers:["signed_test_event_delivery_and_storage","refund_dispute_lifecycle_e2e","independent_live_payment_acceptance"]});
 }catch{return answer(503,"audit_unavailable")}
});