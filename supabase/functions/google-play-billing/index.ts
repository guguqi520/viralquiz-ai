import {createHandler} from "./handler.ts";
import {RTDN_PATH} from "./rtdn.ts";
import {createRTDNHandler,createReconcileHandler,RECONCILE_PATH} from "./service.ts";
// Gateway JWT verification is disabled only for this function; each exact
// route implements its own mandatory identity check (Auth, OIDC or scheduler).
const dependencies={env:(name:string)=>Deno.env.get(name)};
const user=createHandler(dependencies),rtdn=createRTDNHandler(dependencies),reconcile=createReconcileHandler(dependencies);
Deno.serve(req=>{
 // Supabase's gateway strips /functions/v1 before the runtime receives it.
 const raw=new URL(req.url).pathname;
 const path=raw==="/google-play-billing"||raw.startsWith("/google-play-billing/")?"/functions/v1"+raw:raw;
 if(path===RTDN_PATH)return rtdn(req);
 if(path===RECONCILE_PATH)return reconcile(req);
 if(path!=="/functions/v1/google-play-billing")return Response.json({ok:false,reason:"not_found"},{status:404});
 return user(req);
});
