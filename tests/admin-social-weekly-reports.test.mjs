import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {test} from "node:test";
import {validateRequest,handleAdminAnalytics} from "../supabase/functions/admin-analytics/index.ts";
const require=createRequire(import.meta.url);
const origin="https://playviralquiz.com";
const admin={id:"00000000-0000-0000-0000-000000000001",role:"authenticated",is_anonymous:false,email_confirmed_at:"2026-12-01",app_metadata:{analytics_admin:true}};
const request=(body,token=true,site=origin)=>new Request(site+"/api",{method:"POST",headers:{origin:site,"content-type":"application/json",...(token?{authorization:"Bearer a.b.c"}:{})},body:JSON.stringify(body)});
test("strict read action and no arbitrary payload",()=>{
 assert.deepEqual(validateRequest({action:"social_reports"}),{action:"social_reports",payload:{}});
 for(const payload of [{account:"other"},{p_user_id:admin.id},{summary:"forged"},{period_end:"2026-12-19"}])assert.equal(validateRequest({action:"social_reports",...payload}),null);
});
test("private read rejects guest, ordinary user, unverified admin, and untrusted origin",async()=>{
 let calls=0;const deps={verifyUser:async()=>admin,executeRpc:async()=>{calls++;return {ok:true,reports:[]};}};
 assert.equal((await handleAdminAnalytics(request({action:"social_reports"},false),deps)).status,401);
 assert.equal((await handleAdminAnalytics(request({action:"social_reports"}),{...deps,verifyUser:async()=>({...admin,app_metadata:{}})})).status,403);
 assert.equal((await handleAdminAnalytics(request({action:"social_reports"}),{...deps,verifyUser:async()=>({...admin,email_confirmed_at:""})})).status,401);
 assert.equal((await handleAdminAnalytics(request({action:"social_reports"},true,"https://example.com"),deps)).status,403);
 assert.equal(calls,0);
});
test("verified admin reads empty report list through uncached read action",async()=>{
 let calls=0;
 const response=await handleAdminAnalytics(request({action:"social_reports"}),{verifyUser:async()=>admin,executeRpc:async(id,action,payload)=>{calls++;assert.equal(id,admin.id);assert.equal(action,"social_reports");assert.deepEqual(payload,{});return {ok:true,reports:[]};}});
 assert.equal(response.status,200);assert.equal(calls,1);assert.match(response.headers.get("cache-control"),/no-store/);assert.deepEqual(await response.json(),{ok:true,reports:[]});
});
class Node {
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={};this.textContent="";}
 append(...children){this.children.push(...children);}
 replaceChildren(...children){this.children=children;}
 set innerHTML(_){throw Error("Unsafe HTML assignment");}
}
const elements=new Map();
global.document={getElementById(id){if(!elements.has(id))elements.set(id,new Node(id));return elements.get(id);},createElement(tag){return new Node(tag);}};
const {socialForTests:ui}=require("../admin.js");
const report={period_start:"2026-12-13",period_end:"2026-12-19",summary:"<img src=x onerror=alert(1)>",coverage:"缺失字段不等于零",generated_at:"2026-12-20T01:00:00Z"};
test("empty result, safe text rendering, newest visible and private logout",()=>{
 ui.reset({data:{}});ui.renderSocialReports([]);
 assert.match(document.getElementById("social-reports-status").textContent,/尚无/);
 ui.renderSocialReports([report,report]);
 const items=document.getElementById("social-reports-list").children;
 assert.equal(items.length,2);assert.equal(items[0].open,true);assert.equal(items[1].open,false);
 assert.equal(items[0].children[1].textContent,report.summary);
 ui.clearPrivate();assert.equal(document.getElementById("social-reports-list").children.length,0);
});
test("late reply after logout cannot restore private report",async()=>{
 ui.reset({data:{}});let resolve;const p=ui.loadSocialReports(()=>new Promise(r=>{resolve=r;}));
 ui.clearPrivate();resolve({ok:true,reports:[report]});await p;
 assert.equal(document.getElementById("social-reports-list").children.length,0);
});
test("migration contains explicit default-deny, service-only RPC, weekly key and bounded reads",()=>{
 const sql=readFileSync(new URL("../supabase/migrations/20261217090000_admin_social_weekly_reports.sql",import.meta.url),"utf8");
 assert.match(sql,/enable row level security/i);
 assert.match(sql,/revoke all on table admin_analytics\.social_weekly_reports_v1 from public, anon, authenticated, service_role/i);
 assert.match(sql,/period_end date primary key/i);
 assert.match(sql,/period_end = period_start \+ 6/i);
 assert.match(sql,/set search_path = ''/i);
 assert.match(sql,/analytics_admin/);
 assert.match(sql,/grant execute on function public\.vq_admin_social_reports_v1\(uuid\) to service_role/i);
 assert.match(sql,/limit 26/i);
});

test("automatic refresh preserves the selected report period, including all collapsed",async()=>{
 ui.reset({data:{}});
 const older={...report,period_start:"2026-12-06",period_end:"2026-12-12"};
 const latest={...report,period_start:"2026-12-20",period_end:"2026-12-26"};
 const list=document.getElementById("social-reports-list");
 ui.renderSocialReports([report,older]);
 list.children[0].open=false;list.children[1].open=true;
 const read=async()=>({ok:true,reports:[latest,report,older]});
 await ui.loadSocialReports(read);
 assert.deepEqual(list.children.map(row=>row.open),[false,false,true]);
 list.children[2].open=false;
 await ui.loadSocialReports(read);
 assert.deepEqual(list.children.map(row=>row.open),[false,false,false]);
 ui.clearPrivate();
});
test("rejected or malformed refresh clears previously loaded reports",async()=>{
 for(const read of [
   async()=>({ok:true,reports:[{}]}),
   async()=>({ok:true,reports:Array(27).fill(report)}),
   async()=>{throw Object.assign(new Error("revoked"),{status:403});},
   async()=>{throw new Error("session_changed");},
 ]) {
   ui.reset({data:{}});ui.renderSocialReports([report]);
   await ui.loadSocialReports(read);
   assert.equal(document.getElementById("social-reports-list").children.length,0);
 }
});
test("a superseded response cannot replace a newer set of reports",async()=>{
 ui.reset({data:{}});let resolve;
 const first=ui.loadSocialReports(()=>new Promise(r=>{resolve=r;}));
 await ui.loadSocialReports(async()=>({ok:true,reports:[{...report,summary:"latest"}]}));
 resolve({ok:true,reports:[report]});await first;
 assert.equal(document.getElementById("social-reports-list").children[0].children[1].textContent,"latest");
 ui.clearPrivate();
});
