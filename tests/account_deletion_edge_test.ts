import { handleDeletionRequest, validateDeletionRequest, type DeletionDependencies, type VerifiedAccount } from "../supabase/functions/account-deletion-request/index.ts";
function assert(value: unknown, message="assertion failed"): asserts value { if (!value) throw Error(message); }
const UID="11111111-1111-4111-8111-111111111111",RID="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TOKEN="fixturehead.fixturebody.fixturesignature";
const user: VerifiedAccount={id:UID,role:"authenticated",is_anonymous:false,email_confirmed_at:"2026-12-11T00:00:00Z",app_metadata:{}};
function request(body:unknown,options:{origin?:string;token?:string;method?:string;raw?:string;length?:string}={}):Request {
 const method=options.method??"POST",headers:Record<string,string>={Origin:options.origin??"https://playviralquiz.com","Content-Type":"application/json"};
 if(options.token!=="")headers.Authorization="Bearer "+(options.token??TOKEN);
 if(options.length!==undefined)headers["Content-Length"]=options.length;
 return new Request("https://example.invalid/functions/v1/account-deletion-request",{method,headers,...(method==="POST"?{body:options.raw??JSON.stringify(body)}:{})});
}
function dependencies(account:VerifiedAccount|null=user,result:Record<string,unknown>={ok:true,request:null,can_manage_requests:false}) {
 const calls:{userId:string;action:string;payload:Record<string,unknown>}[]=[];
 const deps:DeletionDependencies={verifyUser:async token=>{assert(token===TOKEN);return account;},executeRpc:async(userId,action,payload)=>{calls.push({userId,action,payload});return result;}};
 return {deps,calls};
}
const submit={action:"submit",confirmed:true,confirmation_version:"2026-12-11",locale:"en"};
Deno.test("deletion needs explicit confirmation and rejects browser identity or completion injection",()=>{
 assert(validateDeletionRequest(submit));
 for(const body of [{...submit,confirmed:false},{...submit,confirmed:"true"},{...submit,confirmation_version:"old"},{...submit,user_id:UID},{...submit,email:"fixture@example.invalid"},{...submit,status:"completed"},{...submit,locale:"unknown"},{action:"status",app_metadata:{premium_editor:true}},{action:"admin_complete",request_id:RID,cleanup_confirmed:true}])assert(validateDeletionRequest(body)===null);
 assert(validateDeletionRequest({action:"admin_complete",request_id:RID,cleanup_confirmed:true,notification_confirmed:true}));
});
Deno.test("exact website and native origins keep real authentication mandatory",async()=>{
 for(const origin of ["https://playviralquiz.com","https://guguqi520.github.io","https://localhost","capacitor://localhost"]){
  const {deps,calls}=dependencies();
  const preflight=await handleDeletionRequest(request(null,{origin,method:"OPTIONS",token:""}),deps);
  assert(preflight.status===204&&preflight.headers.get("Access-Control-Allow-Origin")===origin);
  assert((await handleDeletionRequest(request(submit,{origin,token:""}),deps)).status===401);
  assert(calls.length===0);
  const response=await handleDeletionRequest(request(submit,{origin}),deps);
  assert(response.status===200&&response.headers.get("Cache-Control")==="private, no-store");
  assert(calls.slice().length===1&&calls[0].userId===UID&&!("user_id" in calls[0].payload));
 }
 for(const origin of ["null","http://localhost","capacitor://localhost:443","capacitor://localhost.evil.invalid","https://localhost:444","https://evil.invalid"]){
  const {deps,calls}=dependencies();assert((await handleDeletionRequest(request(submit,{origin}),deps)).status===403);assert(!calls.length);
 }
});
Deno.test("anonymous unconfirmed malformed and missing sessions never reach private data",async()=>{
 for(const account of [null,{...user,is_anonymous:true},{...user,email_confirmed_at:""},{...user,role:"service_role"}]){
  const {deps,calls}=dependencies(account);assert((await handleDeletionRequest(request(submit),deps)).status===401);assert(!calls.length);
 }
 const {deps,calls}=dependencies();assert((await handleDeletionRequest(request(submit,{token:"malformed"}),deps)).status===401);
 assert((await handleDeletionRequest(request(null,{method:"GET"}),deps)).status===405);assert(!calls.length);
});
Deno.test("editable role claims cannot expose queue or complete deletion",async()=>{
 const {deps,calls}=dependencies({...user,user_metadata:{premium_editor:true}} as VerifiedAccount);
 for(const body of [{action:"admin_queue"},{action:"admin_start",request_id:RID},{action:"admin_complete",request_id:RID,cleanup_confirmed:true,notification_confirmed:true}])assert((await handleDeletionRequest(request(body),deps)).status===403);
 assert(!calls.length);
 const revoked=dependencies({...user,app_metadata:{premium_editor:true}},{ok:false,error:"admin_required"});
 assert((await handleDeletionRequest(request({action:"admin_queue"}),revoked.deps)).status===403);
});
Deno.test("an existing Auth account cannot be reported as completed",async()=>{
 const {deps}=dependencies({...user,app_metadata:{premium_editor:true}},{ok:false,error:"account_still_exists"});
 const response=await handleDeletionRequest(request({action:"admin_complete",request_id:RID,cleanup_confirmed:true,notification_confirmed:true}),deps);
 assert(response.status===409&&(await response.json()).error==="account_still_exists");
});
Deno.test("body limits apply to streamed data and invalid JSON",async()=>{
 const {deps,calls}=dependencies();
 assert((await handleDeletionRequest(request(null,{raw:'{"action":"status","padding":"'+"x".repeat(2050)+'"}',length:"1"}),deps)).status===413);
 assert((await handleDeletionRequest(request(null,{raw:"{"}),deps)).status===400);
 for(const body of [{action:"admin_queue",limit:21},{action:"admin_queue",offset:-1},{action:"admin_queue",limit:"20"},{action:"cancel",request_id:"not-uuid"}])assert((await handleDeletionRequest(request(body),deps)).status===400);
 assert(!calls.length);
});
Deno.test("provider failures return fixed errors without session or internal details",async()=>{
 const deps:DeletionDependencies={verifyUser:async()=>{throw Error("private provider payload "+TOKEN);},executeRpc:async()=>{throw Error("must not run");}};
 const response=await handleDeletionRequest(request(submit),deps),body=await response.text();
 assert(response.status===503&&!body.includes(TOKEN)&&!body.includes("provider payload"));
 const denied=dependencies(user,{ok:false,error:"private database traceback"});
 const next=await handleDeletionRequest(request(submit),denied.deps);assert(next.status===503&&!(await next.text()).includes("traceback"));
});
Deno.test("cancellation and throttling retain clear error semantics",async()=>{
 for(const [error,status] of [["request_not_found",404],["request_closed",409],["rate_limited",429]] as const){
  const {deps}=dependencies(user,{ok:false,error});const response=await handleDeletionRequest(request({action:"cancel",request_id:RID}),deps);
  assert(response.status===status);if(status===429)assert(response.headers.get("Retry-After")==="300");
 }
});
