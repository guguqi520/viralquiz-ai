/** Stripe LIVE ordinary Premium webhook transport shell — deliberately NON-FULFILLING.
 * Real money cannot be collected until a separate signed-event processing worker
 * atomically writes verified memberships AND revocations. This staging receiver
 * does not acknowledge payment/cancellation events and cannot unlock anything.
 */
import Stripe from "npm:stripe@22.0.0";
const accountId="acct_1Ujciy6Y3OnFo1tH";
const maxBytes=262144;
const headers={"Cache-Control":"no-store","Content-Type":"text/plain"};
const result=(text:string,status:number)=>new Response(text,{status,headers});
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return result("Method not allowed",405);
 // No diagnostic can be invoked with a browser or unsigned POST.
 const key=Deno.env.get("GENERAL_STRIPE_LIVE_SECRET_KEY")??"";
 const secret=Deno.env.get("GENERAL_STRIPE_LIVE_WEBHOOK_SECRET")??"";
 if(!key.startsWith("sk_live_")||!secret.startsWith("whsec_"))
  return result("Live credentials not provisioned",503);
 if(Deno.env.get("GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED")!=="true")
  return result("Live billing intake disabled",503);
 const length=Number(req.headers.get("content-length")??"0");
 if(!Number.isSafeInteger(length)||length<0||length>maxBytes)
  return result("Payload rejected",413);
 const signature=req.headers.get("stripe-signature");
 if(!signature)return result("Invalid signature",400);
 let raw:string;
 try{
  raw=await req.text();
  if(new TextEncoder().encode(raw).length>maxBytes)return result("Payload rejected",413);
 }catch{return result("Bad request",400)}
 const stripe=new Stripe(key);
 let event:Stripe.Event;
 try{
  event=await stripe.webhooks.constructEventAsync(raw,signature,secret,
   undefined,Stripe.createSubtleCryptoProvider());
 }catch{return result("Invalid signature",400)}
 if(event.livemode!==true||typeof event.id!=="string"||
    !/^evt_[A-Za-z0-9]+$/.test(event.id))
  return result("Wrong event mode",403);
 // Validate the live secret belongs to the intended merchant before any 2xx.
 let merchantId:string|undefined;
 try{merchantId=(await stripe.accounts.retrieve(null)).id}catch{return result("Merchant verification unavailable",503)}
 if(merchantId!==accountId)return result("Wrong Stripe merchant",403);
 // An independently signed non-billable event is usable for transport checks.
 if(event.type==="customer.created"&&event.data?.object?.object==="customer")
  return result("Live transport authenticated; no payment processed",200);
 // Without an atomic durable processor, 2xx would cause Stripe to stop retries
 // even though no one was granted the purchased access. Never do that.
 return result("Live fulfillment worker not enabled; retry event",503);
});
