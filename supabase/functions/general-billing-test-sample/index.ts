// Standalone general-audience Sandbox sample gate, NOT a premium course API.
// No 18+ data, payment creation or production grants. Disabled unless a
// server-side feature flag is explicitly enabled for one approved TEST user.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createSupabaseContext} from "npm:@supabase/server@1";
import {decideSandboxSample} from "./policy.ts";
const ORIGIN="https://playviralquiz.com";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEADERS={
 "Content-Type":"application/json","Cache-Control":"private, no-store",
 "Access-Control-Allow-Origin":ORIGIN,"Vary":"Origin",
 "Access-Control-Allow-Methods":"POST, OPTIONS",
 "Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info",
};
const reject=(reason:string,status=403)=>Response.json({
 ok:false,reason,mode:"stripe_test",sandboxSampleAvailable:false,
 entitlementGranted:false,adultAccess:false,paymentCreated:false,
},{status,headers:HEADERS});
// Keep Supabase's user-only JWT verifier. Show only a fixed error reason
// (never tokens, identity, or provider internals) when verification fails.
const handler=async(req:Request)=>{
 const {data:ctx,error}=await createSupabaseContext(req,{auth:"user"});
 if(error||!ctx){
   console.info("general-test-sample auth context denied",error?.code??"unknown");
   return reject("user_auth_context_rejected",401);
 }
 if(req.method!=="POST")return reject("method_not_allowed",405);
 if(req.headers.get("origin")!==ORIGIN)return reject("origin_not_allowed");
 // Validate the supplied session directly with Supabase Auth. Do NOT
 // decode JWT payloads or trust identity supplied in the JSON body.
 // This independent Auth-server lookup avoids version-dependent context
 // claim mappings. A publishable key or forged bearer cannot pass getUser.
 if(ctx.authMode!=="user")return reject("user_auth_mode_required",401);
 const bearer=req.headers.get("authorization")??"";
 if(!/^Bearer [A-Za-z0-9_.-]+$/.test(bearer)||bearer.length>8199)
   return reject("invalid_user_bearer",401);
 let caller:string;
 try {
   const {data:who,error:authError}=await ctx.supabase.auth.getUser(bearer.slice(7));
   if(authError||!who?.user||!UUID.test(who.user.id))
     return reject("auth_server_rejected_user",401);
   caller=who.user.id;
 }catch{return reject("auth_server_unavailable",503)}

 let body:unknown;
 const length=Number(req.headers.get("content-length")??"0");
 if(!Number.isSafeInteger(length)||length<0||length>512)
   return reject("invalid_body",413);
 try{body=await req.json()}catch{return reject("invalid_json",400)}
 if(!body||typeof body!=="object"||Array.isArray(body)||
    Object.keys(body).length!==1||
    (body as {action?:unknown}).action!=="get_sample")
   return reject("unsupported_action",400);
 const approved=Deno.env.get("GENERAL_TEST_ALLOWED_USER_ID")??"";
 const eligible=UUID.test(approved)&&approved.toLowerCase()===caller.toLowerCase();
 const enabled=Deno.env.get("GENERAL_TEST_SAMPLE_ACCESS_ENABLED")==="true";
 if(!eligible||!enabled)return reject("sandbox_sample_locked");
 const admin=ctx.supabaseAdmin;
 if(!admin)return reject("private_billing_unavailable",503);
 try{
   // Never accept user IDs, plan names, expiry or evidence from the browser.
   // Source is the same independently verified private Stripe TEST ledger
   // that powers the diagnostic preview. User ID comes from validated JWT.
   const result=await admin.rpc("general_test_member_preview",{p_user_id:caller});
   if(result.error)return reject("private_billing_unavailable",503);
   const decision=decideSandboxSample(result.data,Date.now(),{
      featureEnabled:enabled,allowedUser:eligible,
   });
   if(!decision.sampleAvailable)return reject("no_current_test_billing_evidence");
   // A fixed, original, all-ages TEST question. This is NOT a private
   // Premium course/module and confers no access to premium_course_* RPCs.
   return Response.json({
      ok:true,mode:"stripe_test",sandboxSampleAvailable:true,
      planId:decision.planId,
      question:"What comes next: 2, 6, 12, 20, 30, ?",
      options:["36","40","42","44"],
      entitlementGranted:false,adultAccess:false,paymentCreated:false,
   },{headers:HEADERS});
 }catch{return reject("private_billing_unavailable",503)}
};
export default {fetch(req:Request,ctx:unknown){
 if(req.method==="OPTIONS"){
   if(req.headers.get("origin")!==ORIGIN)return reject("origin_not_allowed");
   return new Response(null,{status:204,headers:HEADERS});
 }
 return handler(req);
}};
