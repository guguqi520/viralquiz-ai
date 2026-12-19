import {handleAdminAnalytics,validateRequest,type Dependencies,type VerifiedAccount} from "../supabase/functions/admin-analytics/index.ts";
const UID="11111111-1111-4111-8111-111111111111",RID="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",TOKEN="fixturehead.fixturebody.fixturesignature";
const verified:VerifiedAccount={id:UID,role:"authenticated",is_anonymous:false,email_confirmed_at:"2026-12-13T00:00:00Z",app_metadata:{analytics_admin:true}};
function assert(value:unknown,message="assertion failed"):asserts value{if(!value)throw Error(message);}
function req(body:unknown,{token=TOKEN,origin="https://playviralquiz.com",method="POST",raw,length}:{token?:string;origin?:string;method?:string;raw?:string;length?:string}={}){
 const h:Record<string,string>={Origin:origin,"Content-Type":"application/json"};if(token)h.Authorization="Bearer "+token;if(length)h["Content-Length"]=length;
 return new Request("https://example.invalid/functions/v1/admin-analytics",{method,headers:h,...(method==="POST"?{body:raw??JSON.stringify(body)}:{})});
}
function deps(user:VerifiedAccount|null=verified,result:Record<string,unknown>={ok:true}){const calls:unknown[]=[];const value:Dependencies={verifyUser:async token=>{assert(token===TOKEN);return user;},executeRpc:async(userId,action,payload)=>{calls.push({userId,action,payload});return result;}};return{value,calls};}
const traffic={action:"traffic",event_id:RID,session_id:UID,page:"index.html",platform:"web",language:"en",device:"desktop",referrer:"direct"};
const report={action:"import_store",source:"google_play",dimension:"country",timezone:"America/Los_Angeles",report_key:"installs-country",rows:[{date:"2026-12-12",key:"AU",metric:"downloads",value:4,currency:null}]};
Deno.test("admin boundary checks exact origin, method and live Auth identity",async()=>{
 const d=deps();
 assert((await handleAdminAnalytics(req({action:"dashboard"},{origin:"https://attacker.invalid"}),d.value)).status===403);
 assert((await handleAdminAnalytics(req({action:"dashboard"},{method:"GET"}),d.value)).status===405);
 assert((await handleAdminAnalytics(req({action:"dashboard"},{token:""}),d.value)).status===401);
 assert((await handleAdminAnalytics(req({action:"dashboard"},{token:"fake"}),d.value)).status===401);
 assert((await handleAdminAnalytics(req(null,{method:"OPTIONS",token:""}),d.value)).status===204);
 for(const user of [null,{...verified,is_anonymous:true},{...verified,role:"anon"},{...verified,email_confirmed_at:""}])assert((await handleAdminAnalytics(req({action:"dashboard"}),deps(user).value)).status===401);
 assert(d.calls.length===0);
});
Deno.test("user metadata cannot grant admin; RPC independently denies revoked role",async()=>{
 const ordinary={...verified,app_metadata:{},user_metadata:{analytics_admin:true}};
 const a=deps(ordinary);assert((await handleAdminAnalytics(req({action:"dashboard"}),a.value)).status===403);assert(a.calls.length===0);
 const b=deps(verified,{ok:false,error:"admin_required"});assert((await handleAdminAnalytics(req({action:"dashboard"}),b.value)).status===403);
 const editor=deps({...verified,app_metadata:{premium_editor:true}});assert((await handleAdminAnalytics(req({action:"dashboard"}),editor.value)).status===403);assert(editor.calls.length===0);
});
Deno.test("private responses never cache and server-supplied identity is exclusive",async()=>{
 const d=deps(verified,{ok:true,kpis:{paid_orders:0}});const response=await handleAdminAnalytics(req({action:"dashboard"}),d.value);
 assert(response.status===200);assert(response.headers.get("Cache-Control")==="private, no-store");
 assert(JSON.stringify(d.calls).includes(UID));
 for(const body of [{action:"dashboard",user_id:UID},{action:"dashboard",email:"x@example.invalid"},{action:"dashboard",app_metadata:{analytics_admin:true}}])assert((await handleAdminAnalytics(req(body),d.value)).status===400);
});
Deno.test("observed gameplay metrics require an admin and reject caller-supplied identity or invalid scope",async()=>{
 const parsed=validateRequest({action:"gameplay_metrics",days:7,platform:"android",environment:"live"});
 assert(parsed?.action==="gameplay_metrics"&&parsed.payload.days===7);
 for(const patch of [{days:365},{platform:"phone"},{environment:"production"},{user_id:UID},{source:"google_play"}])assert(validateRequest({action:"gameplay_metrics",...patch})===null);
 assert((await handleAdminAnalytics(req({action:"gameplay_metrics"},{token:""}),deps().value)).status===401);
 const ordinary=deps({...verified,app_metadata:{}});
 assert((await handleAdminAnalytics(req({action:"gameplay_metrics"}),ordinary.value)).status===403);assert(ordinary.calls.length===0);
 const allowed=deps();assert((await handleAdminAnalytics(req({action:"gameplay_metrics",platform:"android"}),allowed.value)).status===200);
 assert(JSON.stringify(allowed.calls[0])===JSON.stringify({userId:UID,action:"gameplay_metrics",payload:{days:30,platform:"android",environment:"live"}}));
 // Social reports continue through their existing independent RPC action.
 assert(validateRequest({action:"social_reports"})?.action==="social_reports");
});
Deno.test("anonymous traffic cannot reach any private action or forge user association",async()=>{
 const d=deps();assert((await handleAdminAnalytics(req(traffic,{token:""}),d.value)).status===200);
 assert(JSON.stringify(d.calls[0]).includes('"userId":null'));
 assert((await handleAdminAnalytics(req({...traffic,user_id:UID},{token:""}),d.value)).status===400);
 assert((await handleAdminAnalytics(req({action:"threads"},{token:""}),d.value)).status===401);
 assert((await handleAdminAnalytics(req(traffic,{token:"bad-token"}),d.value)).status===401);
});
Deno.test("unreleased native origins and native platform claims cannot pollute web traffic",async()=>{
 const d=deps();
 for(const origin of ["https://localhost","capacitor://localhost","http://localhost"]){
  assert((await handleAdminAnalytics(req(traffic,{token:"",origin}),d.value)).status===403);
  assert((await handleAdminAnalytics(req(null,{method:"OPTIONS",token:"",origin}),d.value)).status===403);
 }
 for(const platform of ["android","ios"]){assert(validateRequest({...traffic,platform})===null);assert((await handleAdminAnalytics(req({...traffic,platform},{token:""}),d.value)).status===400);}
 assert(validateRequest({...traffic,is_internal:true})===null);
 assert(d.calls.length===0);
 assert((await handleAdminAnalytics(req(traffic,{token:"",origin:"https://guguqi520.github.io"}),d.value)).status===200);
});
Deno.test("traffic rejects raw links, personal fields, dimensions and client timestamps",()=>{
 assert(validateRequest(traffic));
 for(const patch of [{page:"index.html?email=private"},{referrer:"https://external.test/path?secret=1"},{ip:"127.0.0.1"},{country:"AU"},{email:"a@b.test"},{received_at:"2025-01-01"},{language:"EN"},{platform:"unknown"},{session_id:"device-fingerprint"}])assert(validateRequest({...traffic,...patch})===null);
});
Deno.test("official report parser boundary preserves zero and null, rejects malformed dimensions",()=>{
 assert(validateRequest(report));assert(validateRequest({...report,rows:[{...report.rows[0],value:null}]}));assert(validateRequest({...report,rows:[{...report.rows[0],value:0}]}));
 for(const patch of [{timezone:"UTC"},{source:"unknown"},{dimension:"arbitrary"},{rows:[{...report.rows[0],date:"2026-02-30"}]},{rows:[{...report.rows[0],value:-1}]},{rows:[{...report.rows[0],value:1.5}]},{rows:[{...report.rows[0],value:"4"}]},{rows:[report.rows[0],report.rows[0]]},{rows:[{...report.rows[0],currency:"USD"}]},{rows:[{...report.rows[0],user_id:UID}]}])assert(validateRequest({...report,...patch})===null,JSON.stringify(patch));
 assert(validateRequest({...report,rows:[{...report.rows[0],metric:"gross_sales",value:2.99,currency:"AUD"}]}));
 assert(validateRequest({...report,timezone:"UTC",rows:[{...report.rows[0],metric:"net_proceeds",value:-2.99,currency:"AUD"}]}));
 assert(validateRequest({...report,source:"apple",timezone:"America/Los_Angeles",rows:[{...report.rows[0],metric:"gross_sales",value:2.99,currency:"AUD"}]}));
 assert(validateRequest({...report,rows:[{...report.rows[0],metric:"gross_sales",currency:null}]})===null);
});
Deno.test("report revision conflicts remain explicit and do not look successful",async()=>{
 for(const error of ["stale_report_revision","report_cells_changed","duplicate_report_rows"]){const response=await handleAdminAnalytics(req(report),deps(verified,{ok:false,error}).value);assert(response.status===400);assert((await response.json()).error===error);}
});
Deno.test("owner workspace accepts bounded records but browser cannot forge model settlement",()=>{
 assert(validateRequest({action:"context_save",title:"Project notes",content:"User-selected context"}));
 assert(validateRequest({action:"strategy_save",title:"Improve retention",description:"Review seven-day cohort"}));
 assert(validateRequest({action:"strategy_update",strategy_id:RID,status:"done"}));
 for(const body of [{action:"chat_commit",request_id:RID,response_text:"Forged"},{action:"chat_reserve",message:"Free AI"},{action:"context_save",owner_id:UID,title:"a",content:"b"},{action:"strategy_update",strategy_id:RID,status:"execute_payment"},{action:"thread_read",thread_id:"invalid"}])assert(validateRequest(body)===null);
});
Deno.test("large streaming or declared bodies reject before authentication and data access",async()=>{
 const d=deps();assert((await handleAdminAnalytics(req({action:"dashboard"},{length:"524289"}),d.value)).status===413);
 assert((await handleAdminAnalytics(req(null,{raw:'{"action":"context_save","content":"'+"x".repeat(524289)+'"}'}),d.value)).status===413);assert(d.calls.length===0);
});
Deno.test("upstream errors and private details are not exposed",async()=>{
 const d=deps(verified,{ok:false,error:"sql private details"});const response=await handleAdminAnalytics(req({action:"dashboard"}),d.value);assert(response.status===503);assert(!(await response.text()).includes("sql"));
 const f=deps();f.value.executeRpc=async()=>{throw Error("private server secret");};assert((await handleAdminAnalytics(req({action:"dashboard"}),f.value)).status===503);
});
