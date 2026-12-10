import {readBoundedCheckoutBody} from "./bounded-body.ts";
const encode=new TextEncoder();
function assert(x:boolean,m:string){if(!x)throw Error(m)}
function make(parts:Uint8Array[],h:Record<string,string>={}):Request{
 return new Request("https://example.test/live-checkout",{
  method:"POST",headers:{"content-type":"application/json",...h},
  body:new ReadableStream<Uint8Array>({start(c){for(const p of parts)c.enqueue(p);c.close()}})
 });
}
Deno.test("valid split stream parses a one-plan object",async()=>{
 const b=encode.encode('{"plan_id":"general_pass_3d"}');
 const v=await readBoundedCheckoutBody(make([b.slice(0,11),b.slice(11)]));
 assert(v.ok===true,"valid stream rejected");
 if(v.ok)assert(v.value.plan_id==="general_pass_3d","wrong plan");
});
Deno.test("oversize chunked body is rejected before parse",async()=>{
 const v=await readBoundedCheckoutBody(make([new Uint8Array(1024),new Uint8Array(1)]));
 assert(v.ok===false&&v.status===413,"oversize not refused");
});
Deno.test("declared oversize rejects before stream",async()=>{
 const v=await readBoundedCheckoutBody(make([new Uint8Array(1)],{"content-length":"1025"}));
 assert(v.ok===false&&v.status===413,"declared oversize not refused");
});
Deno.test("malformed or mismatched length fails closed",async()=>{
 const b=encode.encode('{"plan_id":"general_pass_3d"}');
 for(const declared of ["0","-1","abc","999999","1"]){
  const v=await readBoundedCheckoutBody(make([b],{"content-length":declared}));
  assert(v.ok===false&&(v.status===400||v.status===413),"bad length accepted: "+declared);
 }
});
Deno.test("invalid UTF8, bad JSON, arrays, empty body rejected",async()=>{
 const bad=[[],[new Uint8Array([0xc0,0xaf])],[encode.encode("{")],[encode.encode("[]")]];
 for(const parts of bad){
  const v=await readBoundedCheckoutBody(make(parts));
  assert(v.ok===false&&v.status===400,"bad body accepted");
 }
});
