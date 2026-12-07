// Stage49 isolated exception receiver contract tests: no network or DB.
// Signature verifier/persistence are injected test doubles, not Stripe SDK.
// The actual entrypoint uses constructEventAsync and remains UNDEPLOYED.
import { handleTestExceptionRequest } from
  "../supabase/functions/stripe-premium-test-exception-webhook/handler.ts";
import type { ReceiverDeps } from
  "../supabase/functions/stripe-premium-test-exception-webhook/handler.ts";
function assert(ok:unknown,msg:string):asserts ok { if(!ok) throw Error(msg); }
function fixture() {
  const calls={verified:0,recorded:0};
  const evt={id:"evt_Stage49Fixture",type:"invoice.payment_failed",
    livemode:false,created:1790000000,
    data:{object:{id:"in_Stage49Fixture",object:"invoice"}}};
  const deps:ReceiverDeps={
    enabled:true,signingSecretConfigured:true,testKeyConfigured:true,
    verifySignature:async(_raw,signature)=>{
      calls.verified++;
      if(signature!=="fixture-valid") throw Error("invalid signature");
      return evt;
    },
    recordVerifiedEvent:async()=>{calls.recorded++;return "recorded_pending_review";},
  };
  function request(sig="fixture-valid",raw='{"fixture":true}',method="POST"){
    return new Request("https://test.example.invalid/exception",{
      method,headers:{"stripe-signature":sig},body: method==="POST"?raw:undefined,
    });
  }
  return {evt,deps,calls,request};
}
Deno.test("disabled or misconfigured endpoint returns 503 before verify or DB",async()=>{
  for(const key of ["enabled","signingSecretConfigured","testKeyConfigured"] as const){
    const x=fixture();
    x.deps[key]=false;
    const r=await handleTestExceptionRequest(x.request(),x.deps);
    assert(r.status===503 && x.calls.verified===0 && x.calls.recorded===0,
      key+" did not fail closed");
  }
});
Deno.test("invalid signature returns 400, no DB",async()=>{
  const x=fixture();
  const r=await handleTestExceptionRequest(x.request("bad-signature"),x.deps);
  assert(r.status===400 && x.calls.recorded===0,"Invalid signature persisted");
});
Deno.test("confirmed pending-review write and duplicate receive HTTP 200",async()=>{
  const x=fixture();
  let r=await handleTestExceptionRequest(x.request(),x.deps);
  assert(r.status===200 && x.calls.recorded===1,"First durable write denied");
  x.deps.recordVerifiedEvent=async()=>{x.calls.recorded++;return "duplicate_pending_review";};
  r=await handleTestExceptionRequest(x.request(),x.deps);
  assert(r.status===200 && Number(x.calls.recorded)===2,"Duplicate not acknowledged");
});
Deno.test("DB failure, unknown DB status and bad signed event return 503",async()=>{
  const x=fixture();
  x.deps.recordVerifiedEvent=async()=>{throw Error("DB unavailable");};
  let r=await handleTestExceptionRequest(x.request(),x.deps);
  assert(r.status===503,"DB failure acknowledged");
  x.deps.recordVerifiedEvent=async()=> "ignored" as "recorded_pending_review";
  r=await handleTestExceptionRequest(x.request(),x.deps);
  assert(r.status===503,"Unknown DB outcome acknowledged");
  for(const overrides of [{livemode:true},{type:"charge.refunded"},
      {data:{object:{id:"in_Stage49Fixture",object:"charge"}}},
      {id:"bad"}]){
    const y=fixture();
    y.deps.verifySignature=async()=>({...y.evt,...overrides});
    r=await handleTestExceptionRequest(y.request(),y.deps);
    assert(r.status===503 && y.calls.recorded===0,
      "Unsupported signed event recorded");
  }
});
Deno.test("GET rejected and 256 KiB limit applied before verification",async()=>{
  const x=fixture();
  let r=await handleTestExceptionRequest(x.request("fixture-valid","", "GET"),x.deps);
  assert(r.status===405,"GET accepted");
  r=await handleTestExceptionRequest(x.request("fixture-valid","x".repeat(262145)),x.deps);
  assert(r.status===413,"Oversized body accepted");
  assert(x.calls.verified===0,"Invalid requests reached verifier");
});
