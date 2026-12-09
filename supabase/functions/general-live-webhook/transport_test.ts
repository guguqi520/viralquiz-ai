import Stripe from "npm:stripe@22.0.0";
import {directLiveEvent,readSignedBody,LIVE_ACCOUNT,MAX_WEBHOOK_BYTES} from "./transport.ts";
function equal(actual:unknown,expected:unknown){
 if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error("Unexpected result: "+JSON.stringify(actual));
}
const request=(body:ReadableStream<Uint8Array>,headers:Record<string,string>={})=>
 new Request("https://example.invalid/webhook",{method:"POST",body,headers});
function stream(...chunks:Uint8Array[]){
 return new ReadableStream<Uint8Array>({start(c){for(const chunk of chunks)c.enqueue(chunk);c.close();}});
}
const enc=new TextEncoder();
Deno.test("exact raw UTF-8 bytes, multi-chunk and non-ASCII, verified by Stripe SDK",async()=>{
 const raw='{\r\n "id":"evt_LocalFixture", "livemode":true, "type":"customer.created", "test":"汉字🌟"\r\n}';
 const bytes=enc.encode(raw);
 const result=await readSignedBody(request(stream(bytes.slice(0,bytes.length-7),bytes.slice(bytes.length-7))));
 equal(result,{ok:true,raw});
 if(!result.ok)throw Error("raw body missing");
 const stripe=new Stripe("sk_test_offline_transport_fixture");
 const secret="whsec_offline_fixture_never_production";
 const timestamp=Math.floor(Date.now()/1000);
 const hmacKey=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const digest=new Uint8Array(await crypto.subtle.sign("HMAC",hmacKey,enc.encode(timestamp+"."+raw)));
 const signature="t="+timestamp+",v1="+Array.from(digest,x=>x.toString(16).padStart(2,"0")).join("");
 const event=await stripe.webhooks.constructEventAsync(result.raw,signature,secret,undefined,Stripe.createSubtleCryptoProvider());
 equal(directLiveEvent(event),true);
 let rejected=false;
 try{await stripe.webhooks.constructEventAsync(result.raw.trim()+" ",signature,secret,undefined,Stripe.createSubtleCryptoProvider());}
 catch{rejected=true;}
 equal(rejected,true);
});
Deno.test("stream limit protects against omitted or understated Content-Length",async()=>{
 for(const headers of [{},{"content-length":"1"}] as Record<string,string>[]){
  const result=await readSignedBody(request(stream(new Uint8Array(MAX_WEBHOOK_BYTES),new Uint8Array(1)),headers));
  equal(result,{ok:false,status:413});
 }
 equal(await readSignedBody(request(stream(enc.encode("ok")),{"content-length":"1"})),{ok:false,status:400});
 equal(await readSignedBody(request(stream(enc.encode("ok")),{"content-length":String(MAX_WEBHOOK_BYTES+1)})),{ok:false,status:413});
});
Deno.test("reject malformed UTF-8, invalid length and empty body; preserve BOM",async()=>{
 equal(await readSignedBody(request(stream(new Uint8Array([0xc0,0xaf])))),{ok:false,status:400});
 equal(await readSignedBody(request(stream(enc.encode("x")),{"content-length":"-1"})),{ok:false,status:400});
 equal(await readSignedBody(request(stream())),{ok:false,status:400});
 equal(await readSignedBody(request(stream(enc.encode("\ufeff{}")))),{ok:true,raw:"\ufeff{}"});
});
Deno.test("only direct intended live merchant context",()=>{
 const event={id:"evt_Fixture",livemode:true};
 equal(directLiveEvent(event),true);
 equal(directLiveEvent({...event,account:LIVE_ACCOUNT}),true);
 for(const bad of [{...event,livemode:false},{...event,id:"evt_bad!"},{...event,account:"acct_Other"},{...event,context:"org_or_connect_context"},null,[]]){
  equal(directLiveEvent(bad),false);
 }
});
