import {readSignedTestBody,MAX_TEST_WEBHOOK_BYTES} from "./bounded-raw-body.ts";
const enc=new TextEncoder();
function assert(x:boolean,m:string){if(!x)throw Error(m)}
function req(parts:Uint8Array[],length?:string):Request{
 return new Request("https://example.test/webhook",{
  method:"POST",headers:length===undefined?{}:{"content-length":length},
  body:new ReadableStream<Uint8Array>({start(c){for(const p of parts)c.enqueue(p);c.close()}})
 });
}
Deno.test("signed JSON byte order preserved across chunks without content length",async()=>{
 const text='{"event":"alpha","message":"é😀","order":2}\n';
 const body=enc.encode(text);
 const v=await readSignedTestBody(req([body.slice(0,7),body.slice(7,19),body.slice(19)]));
 assert(v.ok===true,"valid chunked signed payload rejected");
 if(v.ok)assert(v.raw===text,"payload was normalized before HMAC");
});
Deno.test("strict exact declared length",async()=>{
 const b=enc.encode('{"x":1}');
 const good=await readSignedTestBody(req([b],String(b.byteLength)));
 assert(good.ok===true,"good exact length rejected");
 for(const h of ["0","1","-1","abc","0.1","999999999999999999999"]){
  const bad=await readSignedTestBody(req([b],h));
  assert(bad.ok===false,"malformed or mismatched length accepted: "+h);
 }
});
Deno.test("oversize chunked stream rejected at first overlimit read",async()=>{
 const v=await readSignedTestBody(req([new Uint8Array(MAX_TEST_WEBHOOK_BYTES),new Uint8Array(1)]));
 assert(v.ok===false&&v.status===413,"oversized stream was buffered");
});
Deno.test("declared oversize rejected before consuming body",async()=>{
 const v=await readSignedTestBody(req([new Uint8Array(2)],String(MAX_TEST_WEBHOOK_BYTES+1)));
 assert(v.ok===false&&v.status===413,"oversize content-length accepted");
});
Deno.test("empty body and invalid utf8 are refused",async()=>{
 for(const parts of [[],[new Uint8Array([0xc0,0xaf])]]){
  const v=await readSignedTestBody(req(parts));
  assert(v.ok===false&&v.status===400,"bad HMAC input was accepted");
 }
});
Deno.test("BOM must not be silently removed from HMAC input",async()=>{
 const bytes=new Uint8Array([0xef,0xbb,0xbf,...enc.encode('{"a":2}')]);
 const v=await readSignedTestBody(req([bytes]));
 assert(v.ok===true,"BOM input should reach signature verification");
 if(v.ok)assert(v.raw.charCodeAt(0)===0xfeff,"BOM silently normalized before HMAC");
});
