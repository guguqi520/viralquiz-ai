import {handleGeneralContentRead} from "../supabase/functions/general-premium-content-read/index.ts";
const origin="https://playviralquiz.com";
const user="3c03a9ab-66a5-4d5f-b7af-431da79c8157";
const token="a.b.c";
function equal(actual:unknown,expected:unknown){
 if(!Object.is(actual,expected))throw new Error("Mismatch "+actual+" vs "+expected);
}
function req(body:unknown, jwt:string|null=token, from=origin, method="POST"){
 const headers:Record<string,string>={"Origin":from,"Content-Type":"application/json"};
 if(jwt!==null)headers.Authorization="Bearer "+jwt;
 return new Request("https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/general-premium-content-read",{
  method,headers,body:method==="POST"?JSON.stringify(body):undefined,
 });
}
const action={action:"get_question",question_id:"gq-original-00001"};
async function noContent(response:Response,status:number){
 equal(response.status,status);
 if(status===204)return;
 const p=await response.json();
 equal(p.contentDelivered,false);equal(p.entitlementGranted,false);
 equal(p.adultAccess,false);equal(p.liveCheckoutEnabled,false);
 equal(p.contentBank,"general_content");
 if(JSON.stringify(p).includes("question_en"))throw Error("Question content leaked");
}
Deno.test("verified user with closed LIVE release is denied by independent RPC",async()=>{
 let authCalls=0,dbCalls=0;
 const result=await handleGeneralContentRead(req(action),async()=>{authCalls++;return user},
   async(uid,qid)=>{dbCalls++;equal(uid,user);equal(qid,action.question_id);
    return {ok:false,reason:"entitlement_not_available"};});
 equal(authCalls,1);equal(dbCalls,1);await noContent(result,403);
});
Deno.test("anonymous request never calls Auth or returns content",async()=>{
 const result=await handleGeneralContentRead(req(action,null),async()=>{throw Error("unexpected Auth")});
 await noContent(result,401);
});
Deno.test("invalid and forged JWT fail closed before or after Auth lookup",async()=>{
 for(const jwt of ["malformed","fake.test.jwt","", "a.b.c.overflow"]){
  const result=await handleGeneralContentRead(req(action,jwt),async()=>null);
  await noContent(result,401);
 }
});
Deno.test("cross origin and unsupported actions have no side effects",async()=>{
 let authCalls=0;
 const verify=async()=>{authCalls++;return user};
 await noContent(await handleGeneralContentRead(req(action,token,"https://attacker.invalid"),verify),403);
 await noContent(await handleGeneralContentRead(req({action:"list_all",question_id:"gq-original-00001"}),verify),400);
 await noContent(await handleGeneralContentRead(req({...action,user_id:user}),verify),400);
 await noContent(await handleGeneralContentRead(req({...action,question_id:"adult-1"}),verify),400);
 equal(authCalls,0);
});
Deno.test("Auth outage returns 503 without a fallback entitlement",async()=>{
 const result=await handleGeneralContentRead(req(action),async()=>{throw Error("auth network unavailable")});
 await noContent(result,503);
});
Deno.test("OPTIONS correct origin works but never permits data access",async()=>{
 await noContent(await handleGeneralContentRead(req(null,null,origin,"OPTIONS")),204);
 await noContent(await handleGeneralContentRead(req(null,null,"https://attacker.invalid","OPTIONS")),403);
});
Deno.test("fake payment metadata cannot unlock the independent RPC",async()=>{
 let calls=0;
 const out=await handleGeneralContentRead(req(action),async()=>user,async()=>{calls++;return {ok:false,reason:"entitlement_not_available"}});
 equal(calls,1);await noContent(out,403);
});
Deno.test("independent verified server result projects questions without answers",async()=>{
 const returned={ok:true,question:{question_id:action.question_id,
  question_en:"Which option?",question_zh:"Question",options_en:["A","B","C","D"],
  options_zh:["甲","乙","丙","丁"],hints_en:[],hints_zh:[],
  correct_index:2,secret_key:"DO-NOT-SEND"}};
 const out=await handleGeneralContentRead(req(action),async()=>user,async()=>returned);
 equal(out.status,200);
 const payload=await out.json();
 equal(payload.contentDelivered,true);
 equal(payload.entitlementGranted,false);
 equal(payload.question.question_en,"Which option?");
 equal(payload.question.correct_index,undefined);
 equal(payload.question.secret_key,undefined);
});
Deno.test("malformed or unavailable private RPC never delivers content",async()=>{
 const errs=[{ok:true,question:{question_id:"gq-forged-00001",question_en:"x",options_en:["A","B","C","D"]}},
   {ok:true,question:{question_id:action.question_id,question_en:"x",options_en:["A"]}},
   {ok:true},null];
 for(const result of errs){
  const out=await handleGeneralContentRead(req(action),async()=>user,async()=>result);
  await noContent(out,503);
 }
 const down=await handleGeneralContentRead(req(action),async()=>user,async()=>{throw Error("db offline")});
 await noContent(down,503);
});

Deno.test("oversized chunked and invalid UTF-8 fail before Auth",async()=>{
 let calls=0;
 const verify=async()=>{calls++;return user};
 const encoder=new TextEncoder();
 const make=(chunks:Uint8Array[],headers:Record<string,string>={})=>
  new Request("https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/general-premium-content-read",{
   method:"POST",headers:{"Origin":origin,"Content-Type":"application/json",...headers},
   body:new ReadableStream<Uint8Array>({start(c){for(const ch of chunks)c.enqueue(ch);c.close();}}),
  });
 await noContent(await handleGeneralContentRead(make([new Uint8Array(255),new Uint8Array(2)]),verify),413);
 await noContent(await handleGeneralContentRead(make([encoder.encode(JSON.stringify(action))],{"content-length":"1"}),verify),400);
 await noContent(await handleGeneralContentRead(make([new Uint8Array([0xc0,0xaf])]),verify),400);
 await noContent(await handleGeneralContentRead(make([encoder.encode(JSON.stringify(action))],{"content-length":"-1"}),verify),400);
 equal(calls,0);
});
Deno.test("valid streamed bytes reach RPC only after verified Auth",async()=>{
 const body=new TextEncoder().encode(JSON.stringify(action));
 const request=new Request("https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/general-premium-content-read",{
  method:"POST",headers:{"Origin":origin,"Authorization":"Bearer "+token,"Content-Type":"application/json"},
  body:new ReadableStream<Uint8Array>({start(c){c.enqueue(body.slice(0,9));c.enqueue(body.slice(9));c.close();}}),
 });
 let reads=0;
 const response=await handleGeneralContentRead(request,async()=>user,async()=>{reads++;return {ok:false,reason:"entitlement_not_available"};});
 await noContent(response,403);
 equal(reads,1);
});
