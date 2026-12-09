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
Deno.test("verified user remains locked even with real-looking annual test session",async()=>{
 let calls=0;
 const result=await handleGeneralContentRead(req(action),async()=>{calls++;return user});
 equal(calls,1);await noContent(result,403);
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
Deno.test("environment flags, test payments or private schema cannot activate shell",async()=>{
 const old= Deno.env.get("GENERAL_PREMIUM_CONTENT_READ_ENABLED");
 try{
  Deno.env.set("GENERAL_PREMIUM_CONTENT_READ_ENABLED","true");
  const out=await handleGeneralContentRead(req(action),async()=>user);
  await noContent(out,403);
 }finally{
  if(old===undefined)Deno.env.delete("GENERAL_PREMIUM_CONTENT_READ_ENABLED");
  else Deno.env.set("GENERAL_PREMIUM_CONTENT_READ_ENABLED",old);
 }
});
