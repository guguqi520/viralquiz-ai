import {handlePremiumEditor,validateEditorRequest} from "../supabase/functions/general-premium-editor/index.ts";
const ORIGIN="https://playviralquiz.com";
const JWT="eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.signaturevalue";
const EDITOR="0ad0e1c7-6713-4b9d-bf88-0f8ffc2de244";
const OTHER="3c03a9ab-66a5-4d5f-b7af-431da79c8157";
function check(v:unknown,msg:string){if(!v)throw Error(msg)}
function request(body:unknown,origin=ORIGIN,token:string|null=JWT,method="POST"){
 const h:Record<string,string>={"Origin":origin,"Content-Type":"application/json"};
 if(token!==null)h["Authorization"]="Bearer "+token;
 return new Request("https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/general-premium-editor",{
  method,headers:h,body:method==="POST"?JSON.stringify(body):undefined
 });
}
const okRole=async (_token:string)=>({id:EDITOR});
function validReview(){
 return {question_id:"gq-testc0ffee123456789abcd1234",
  content_sha256:"a".repeat(64),
  checks:{fact_check:"PASS",translation_check:"PASS",answer_check:"PASS",
   source_check:"PASS",play_value_check:"PASS"},
  review_notes:"I checked the English and Chinese options, verified the worked answer, checked each source and play value."};
}
Deno.test("only server-verified user is passed to privileged DB gateway",async()=>{
 let calls=0;
 const res=await handlePremiumEditor(request({action:"status"}),{
  verifyUser:okRole,
  executePrivateRpc:async(user,action,payload)=>{
   calls++;check(user===EDITOR,"unverified principal");check(action==="status","wrong action");
   check(Object.keys(payload).length===0,"unexpected user fields");
   return {ok:true,stats:{total:81,machine_ready:69,blocked:12,approved:0,published:0}};
  }
 });
 check(res.status===200&&calls===1,"status not routed");
 const data=await res.json();check(data.stats.machine_ready===69,"bad JSON");
 check(data.adult_access===undefined,"no adult data");
});
Deno.test("anonymous, bad-origin and unsafe JWT cannot call private gateway",async()=>{
 let called=false;
 const deps={verifyUser:async(_jwt:string)=>{called=true;return {id:EDITOR}},
 executePrivateRpc:async()=>{called=true;return {ok:true}}};
 for(const [req,status] of [
  [request({action:"status"},ORIGIN,null),401],
  [request({action:"status"},"https://attacker.invalid"),403],
  [request({action:"status"},ORIGIN,"a.b.c"),401],
  [request({action:"status"},ORIGIN,JWT,"GET"),405],
 ] as const){
  const res=await handlePremiumEditor(req,deps);
  check(res.status===status,"incorrect denial "+res.status);
 }
 check(!called,"request bypassed identity preflight");
});
Deno.test("invalid action, malformed review and automatic bulk PASS are denied",async()=>{
 const cases:unknown[]=[
  {action:"publish"},{action:"pay"},{action:"admin",user_id:EDITOR},
  {action:"status",user_id:EDITOR},
  {action:"approve",reviews:[]},
  {action:"approve",reviews:[{...validReview(),checks:{}}]},
  {action:"approve",reviews:[{...validReview(),checks:{...validReview().checks,answer_check:"PENDING"}}]},
  {action:"approve",reviews:[{...validReview(),review_notes:"OK"}]},
  {action:"approve",reviews:[validReview(),validReview()]},
  {action:"reject",question_id:validReview().question_id,snapshot_sha256:"bad",review_notes:"Valid long note text explaining rejection reason"},
  {action:"list",filter:"all",limit:500},
  {action:"list",filter:"all",offset:-1},
  {action:"list",filter:"adult"},
 ];
 let authCalls=0,dbCalls=0;
 for(const body of cases){
  check(validateEditorRequest(body)===null,"accepted malformed body "+JSON.stringify(body).slice(0,90));
  const res=await handlePremiumEditor(request(body),{
   verifyUser:async()=>{authCalls++;return {id:EDITOR}},
   executePrivateRpc:async()=>{dbCalls++;return {ok:true}}});
  check(res.status===400,"failed to reject unsafe body");
 }
 check(dbCalls===0&&authCalls===0,"unverified malformed calls reached DB");
});
Deno.test("real reviewer checks must be explicit before private-only batch",async()=>{
 const review=validReview();
 const input={action:"approve",reviews:[review]};
 check(validateEditorRequest(input)!==null,"complete real review denied");
 let actionSeen="";
 const res=await handlePremiumEditor(request(input),{
  verifyUser:okRole,
  executePrivateRpc:async(_user,action,payload)=>{
   actionSeen=action;check((payload.reviews as unknown[]).length===1,"missing review");
   return {ok:true,approved:1,published:false};
  }
 });
 const out=await res.json();check(res.status===200&&actionSeen==="approve","approval unhandled");
 check(out.published===false,"API unexpectedly published");
});
Deno.test("revoked editor role fails closed without leaking private data",async()=>{
 const res=await handlePremiumEditor(request({action:"list",filter:"ready",limit:10,offset:0}),{
  verifyUser:okRole,
  executePrivateRpc:async()=>{throw Error("Editor account not authorized")}
 });
 check(res.status===403,"role denial did not fail closed");
 const data=await res.json();
 check(data.ok===false&&!JSON.stringify(data).includes("Editor account not authorized"),
  "internal DB error leaked");
});
Deno.test("valid but different logged-in user must be rechecked in the DB",async()=>{
 let id="";
 await handlePremiumEditor(request({action:"status"}),{
  verifyUser:async()=>({id:OTHER}),
  executePrivateRpc:async(user)=>{id=user;throw Error("Editor account not authorized")}
 });
 check(id===OTHER,"client supplied editor ID instead of actual verified UID");
});
Deno.test("rejection requires substantive typed reasons and a current SHA-256",async()=>{
 const review=validReview();
 const body={action:"reject",question_id:review.question_id,
  snapshot_sha256:review.content_sha256,
  review_notes:"The mathematical problem wording is ambiguous and cannot have one defensible correct answer."};
 check(validateEditorRequest(body)!==null,"reasonable rejection was refused");
 const res=await handlePremiumEditor(request(body),{
  verifyUser:okRole,
  executePrivateRpc:async(_id,action,payload)=>{
   check(action==="reject"&&payload.review_notes===body.review_notes,"rejection mutated");
   return {ok:true,rejected:1,published:false};
  }
 });
 check(res.status===200,"rejection failed");
});
Deno.test("preflight with missing origin or broken Auth fails without fallback",async()=>{
 const noOrigin=new Request("https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/general-premium-editor",{
  method:"POST",headers:{"Authorization":"Bearer "+JWT},body:'{"action":"status"}'});
 const denied=await handlePremiumEditor(noOrigin,{verifyUser:okRole,
  executePrivateRpc:async()=>({ok:true})});
 check(denied.status===403,"missing Origin accepted");
 const authFail=await handlePremiumEditor(request({action:"status"}),{
  verifyUser:async()=>{throw Error("GoTrue failed")},executePrivateRpc:async()=>({ok:true})});
 check(authFail.status===503,"Auth outage failed open");
});


Deno.test("verified editor can request read-only release status, never publish",async()=>{
 const input={action:"release_status"};
 const parsed=validateEditorRequest(input);
 check(parsed!==null&&parsed.action==="release_status","release status refused");
 check(validateEditorRequest({action:"release_status",publish:true})===null,"publish field accepted");
 check(validateEditorRequest({action:"publish"})===null,"unsafe publisher action accepted");
 check(validateEditorRequest({action:"enable_billing"})===null,"unsafe billing action accepted");
 let calls=0;
 const res=await handlePremiumEditor(request(input),{
  verifyUser:okRole,
  executePrivateRpc:async(id,action,payload)=>{
   calls++;
   check(id===EDITOR&&action==="release_status","wrong release principal or action");
   check(Object.keys(payload).length===0,"request injected release switches");
   return {ok:true,mode:"read_only_release_preflight",can_publish:false,
     publication_executed:false,approved:0,private_total:81,
     blockers:["approved_private_less_than_1000","paid_member_content_reader_still_hard_denied"]};
  }
 });
 const data=await res.json();
 check(calls===1&&res.status===200&&data.can_publish===false &&
       data.publication_executed===false,"unsafe release status");
});
Deno.test("release status without live editor authentication is never readable",async()=>{
 const out=await handlePremiumEditor(request({action:"release_status"}),{
  verifyUser:async()=>null,executePrivateRpc:async()=>({ok:true})});
 check(out.status===401,"anonymous release-status available");
 const refused=await handlePremiumEditor(request({action:"release_status"}),{
  verifyUser:okRole,
  executePrivateRpc:async()=>{throw Error("Editor account not authorized")}});
 check(refused.status===403,"untrusted editor read release details");
});
