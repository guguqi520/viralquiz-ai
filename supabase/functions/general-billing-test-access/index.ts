// Signed-in, read-only ordinary Stripe TEST membership preview.
// Queries only the caller's own private verified TEST ledger. Never unlocks
// ordinary or adult Premium, handles no payments and exposes no Stripe IDs.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {withSupabase} from "npm:@supabase/server@1";
import {safeTestEntitlementPreview} from "./policy.ts";

const SITE="https://playviralquiz.com";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEADERS={
  "Content-Type":"application/json",
  "Cache-Control":"private, no-store",
  "Vary":"Origin",
  "Access-Control-Allow-Origin":SITE,
  "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info",
};
const deny=(reason:string,status=503)=>Response.json({
  ok:false,reason,mode:"stripe_test",billingTestCandidate:false,
  checkoutCreated:false,customerCreated:false,paymentCreated:false,
  entitlementGranted:false,adultAccess:false,
},{status,headers:HEADERS});

const authorized=withSupabase({auth:"user"},async(req,ctx)=>{
  if(req.method!=="POST")return deny("method_not_allowed",405);
  if(req.headers.get("origin")!==SITE)return deny("origin_not_allowed",403);
  const userId=ctx.userClaims?.id;
  if(typeof userId!=="string"||!UUID.test(userId))
    return deny("authentication_required",401);

  const size=Number(req.headers.get("content-length")??"0");
  if(!Number.isSafeInteger(size)||size<0||size>1024)
    return deny("invalid_request",413);
  let action:unknown;
  try {
    const data=await req.json();
    if(!data||Array.isArray(data)||typeof data!=="object"||
       Object.keys(data).length!==1)return deny("invalid_request",400);
    action=(data as {action?:unknown}).action;
  }catch{return deny("invalid_request",400)}

  if(action==="connection_check")
    return Response.json({
      ok:true,authenticated:true,mode:"stripe_test",
      billingTestCandidate:false,
      checkoutCreated:false,customerCreated:false,paymentCreated:false,
      entitlementGranted:false,adultAccess:false,
    },{headers:HEADERS});
  if(action!=="preview_test_membership")
    return deny("unsupported_action",400);

  // The user UUID comes ONLY from Supabase-verified JWT claims. No customer,
  // invoice, plan, user ID, session or billing evidence is accepted from JSON.
  const admin=ctx.supabaseAdmin;
  if(!admin)return deny("restricted_database_unavailable");
  try {
    const response=await admin.rpc("general_test_member_preview",{
      p_user_id:userId,
    });
    if(response.error)return deny("membership_preview_unavailable");
    const raw=response.data;
    if(!raw||typeof raw!=="object"||Array.isArray(raw))
      return deny("invalid_private_preview");
    const p=raw as Record<string,unknown>;
    if(p.environment!=="stripe_test"||
       p.membership_access_allowed!==false||
       p.adult_access_allowed!==false||
       p.release_enabled!==false||
       p.paid_receipt_source!=="private_verified_test_ledger_only"||
       typeof p.billing_test_candidate!=="boolean")
      return deny("invalid_private_preview");
    const state=safeTestEntitlementPreview(raw,Date.now());
    // Never forward payment IDs, server role grants, user identifiers, or raw
    // provider metadata to the client. Preview alone cannot unlock a puzzle.
    return Response.json({
      ok:true,
      billingTestCandidate:state.billingTestCandidate,
      planId:state.planId,
      expiresAt:state.expiresAt,
      mode:state.mode,
      checkoutCreated:false,customerCreated:false,paymentCreated:false,
      entitlementGranted:false,adultAccess:false,
    },{headers:HEADERS});
  }catch{
    return deny("membership_preview_unavailable");
  }
});
export default {
  fetch(req:Request,ctx:unknown){
    if(req.method==="OPTIONS"){
      if(req.headers.get("origin")!==SITE)return deny("origin_not_allowed",403);
      return new Response(null,{status:204,headers:HEADERS});
    }
    return authorized(req,ctx as never);
  }
};
