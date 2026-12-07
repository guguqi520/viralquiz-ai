// Stage54: exclusive signature-probe mode test, synthetic signer only.
// NO Stripe/DB/API calls. The deployed entrypoint uses Stripe SDK verification.
import {handleTestExceptionRequest} from
  "../supabase/functions/stripe-premium-test-exception-webhook/handler.ts";
import type {ReceiverDeps,ExceptionEvent} from
  "../supabase/functions/stripe-premium-test-exception-webhook/handler.ts";
function assert(v:unknown,msg:string):asserts v {if(!v) throw Error(msg);}
function fixture(type="invoice.payment_failed", live=false):ExceptionEvent {
  return {id:"evt_Stage54Synthetic",type,livemode:live,created:1790000000,
    data:{object:{id:"in_Stage54Synthetic",object:"invoice"}}};
}
function setup() {
  let signatureChecks=0, dbWrites=0;
  let event=fixture();
  const deps:ReceiverDeps={
    enabled:true,signatureProbeOnly:true,
    signingSecretConfigured:true,testKeyConfigured:true,
    verifySignature:async(_raw,signature)=>{
      signatureChecks++;
      if(signature!=="valid-fixture-only") throw Error("invalid");
      return event;
    },
    recordVerifiedEvent:async()=>{
      dbWrites++;throw Error("DB must not be accessed in probe mode");
    },
  };
  const send=(signature="valid-fixture-only",payload='{"fake":true}')=>
    handleTestExceptionRequest(new Request("https://example.invalid",{
      method:"POST",headers:{"stripe-signature":signature},body:payload,
    }),deps);
  return {deps,send,counts:()=>({signatureChecks,dbWrites}),change:(e:ExceptionEvent)=>{event=e;}};
}
Deno.test("signed TEST invoice probe returns 200 and never queries DB",async()=>{
  const x=setup();
  const r=await x.send();
  assert(r.status===200,"probe not acknowledged");
  assert((await r.text())==="TEST signed invoice probe verified; no event recorded",
    "probe response misleading");
  assert(x.counts().signatureChecks===1,"signature check missing");
  assert(x.counts().dbWrites===0,"PROBE CALLED DATABASE");
});
Deno.test("invalid signature fails even in probe mode",async()=>{
  const x=setup();
  const r=await x.send("invalid-fixture");
  assert(r.status===400,"bad signature accepted");
  assert(x.counts().dbWrites===0,"bad signature wrote DB");
});
Deno.test("live, unrelated type, malformed event never acknowledged",async()=>{
  for(const event of [
    fixture("invoice.payment_failed",true),fixture("charge.refunded"),
    {...fixture(),id:"invalid"},{...fixture(),data:{object:{id:"in_Stage54Synthetic",object:"charge"}}},
  ]) {
    const x=setup();x.change(event);
    const r=await x.send();
    assert(r.status===503,"invalid signed event acknowledged");
    assert(x.counts().dbWrites===0,"unexpected DB call");
  }
});
Deno.test("when probe is disabled, normal durable DB acknowledgments remain unchanged",async()=>{
  const x=setup();x.deps.signatureProbeOnly=false;
  x.deps.recordVerifiedEvent=async()=> "recorded_pending_review";
  assert((await x.send()).status===200,"normal ingestion broken");
  const y=setup();y.deps.signatureProbeOnly=false;
  assert((await y.send()).status===503,"failed DB write acknowledged");
});
Deno.test("disabled endpoint and missing key deny probe",async()=>{
  for(const prop of ["enabled","signingSecretConfigured","testKeyConfigured"] as const){
    const x=setup();x.deps[prop]=false;
    const r=await x.send();
    assert(r.status===503 && x.counts().dbWrites===0,
      "disabled probe bypassed "+prop);
  }
});
