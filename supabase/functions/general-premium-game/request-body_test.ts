import {readPremiumActionBody} from "./request-body.ts";
const BASE="https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/general-premium-game";
const encoder=new TextEncoder();
function check(value:boolean,message:string){if(!value)throw Error(message);}
function request(chunks:Uint8Array[],headers:Record<string,string>={}):Request{
 return new Request(BASE,{
  method:"POST",headers:{"Origin":"https://playviralquiz.com","Content-Type":"application/json",...headers},
  body:new ReadableStream<Uint8Array>({start(c){for(const item of chunks)c.enqueue(item);c.close();}}),
 });
}
const valid=encoder.encode(JSON.stringify({action:"list"}));
Deno.test("a valid streamed list action parses without touching network",async()=>{
 const body=await readPremiumActionBody(request([valid.slice(0,5),valid.slice(5)]));
 check(body.ok===true,"Expected a valid action");
 if(body.ok)check(body.data.action==="list","Unexpected action parsed");
});
Deno.test("chunked oversized body fails before JSON parse",async()=>{
 const body=await readPremiumActionBody(request([new Uint8Array(800),new Uint8Array(1)]));
 check(body.ok===false&&body.status===413,"Oversized chunk not rejected");
});
Deno.test("declared oversized body fails before reading stream",async()=>{
 const body=await readPremiumActionBody(request([valid],{"content-length":"801"}));
 check(body.ok===false&&body.status===413,"Large Content-Length not rejected");
});
Deno.test("lying or malformed content-length is rejected",async()=>{
 for(const value of ["1","-1","not-a-number"]){
  const body=await readPremiumActionBody(request([valid],{"content-length":value}));
  check(body.ok===false&&body.status===400,"Bad length not rejected: "+value);
 }
});
Deno.test("invalid UTF-8, incomplete JSON and arrays are rejected",async()=>{
 for(const bytes of [new Uint8Array([0xc0,0xaf]),
                     encoder.encode("{"),
                     encoder.encode("[]")]){
  const body=await readPremiumActionBody(request([bytes]));
  check(body.ok===false&&body.status===400,"Malformed JSON body accepted");
 }
});
Deno.test("empty body and objects with invalid action remain fail-closed at gateway",async()=>{
 const empty=await readPremiumActionBody(request([]));
 check(empty.ok===false&&empty.status===400,"Empty body should be refused");
 const extra=await readPremiumActionBody(request([encoder.encode('{"action":"unknown"}')]));
 check(extra.ok===true,"Parser should not make authorization decisions");
});
