import Stripe from "npm:stripe@22.0.0";
const ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
import {directLiveEvent,readSignedBody} from "./transport.ts";
import {matchingRefundSnapshot} from "./refund-snapshot.ts";
import {verifiedInvoicePaymentProof} from "./invoice-payment-proof.ts";
import {verifiedCheckoutPaymentProof} from "./checkout-payment-proof.ts";
import {completedAutomaticTax,verifiedInclusiveCheckoutTax,verifiedInclusiveInvoiceTax} from "./inclusive-tax.ts";
import {SUPPORT_LINK,isIndependentlyVerifiedLegacySupportCheckout} from "./legacy-support-scope.ts";
import {validSelection} from "../general-live-checkout/promotion.ts";
import {verifiedPromotionCheckout,verifiedPromotionInvoice} from "./promotion-evidence.ts";
const reply=(message:string,status:number)=>{ if(status>=400) console.error("VQ_WEBHOOK_DIAGNOSTIC_STATUS",status,message); return new Response(message,{status,headers:{"Content-Type":"text/plain","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}}); };
function dbKey(){
 try{const o=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}");if(typeof o.default==="string"&&o.default.startsWith("sb_secret_"))return o.default;}catch{}
 const x=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 if(x.startsWith("eyJ"))return x;
 throw Error("missing_server_key");
}
async function rpc(name:string,payload:Record<string,unknown>){
 const key=dbKey();
 const res=await fetch(BASE+"/rest/v1/rpc/"+name,{
  method:"POST",redirect:"error",cache:"no-store",
  headers:{"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"},
  body:JSON.stringify(payload)
 });
 if(!res.ok)throw Error("database_rpc_failed");
 return await res.json();
}
const id=(x:unknown,prefix:string)=>typeof x==="string"&&new RegExp("^"+prefix+"[A-Za-z0-9]+$").test(x)?x:null;
const str=(x:unknown)=>typeof x==="string"?x:null;
const PRODUCT_BY_PRICE:Record<string,string>={
 "price_1Ukjbl6Y3OnFo1tHua6zVpMY":"prod_VmIBZ66BrEcaJe",
 "price_1Ukjbn6Y3OnFo1tHtILgD77t":"prod_VmIBKMsCRI59Iw",
 "price_1Ukjbp6Y3OnFo1tHLn93KS8w":"prod_VmICF9hA8gtdYN"
};
function inclusivePriceMatches(p:Stripe.Price,expectedId:string,gross:number):boolean{
 const product=typeof p.product==="string"?p.product:p.product.id;
 return p.id===expectedId&&p.livemode===true&&p.currency==="aud"&&
  p.unit_amount===gross&&p.tax_behavior==="inclusive"&&
  product===PRODUCT_BY_PRICE[expectedId];
}
// A discount is accepted only when the provider result matches the immutable
// private choice recorded before this Checkout. No amount comes from a URL,
// browser code or webhook metadata alone. Legacy full-price checks stay exact.
async function checkoutPaidCents(session:Stripe.Checkout.Session,line:unknown,gross:number):Promise<number|null>{
 if(verifiedInclusiveCheckoutTax(session,line,gross))return gross;
 const discount=session.total_details?.amount_discount;
 if(!Number.isSafeInteger(discount)||!discount||discount<=0||discount>=gross||
  session.amount_total!==gross-discount||session.amount_subtotal!==gross||session.total_details?.amount_shipping!==0||
  !completedAutomaticTax(session.automatic_tax))return null;
 const customer=id(typeof session.customer==="string"?session.customer:session.customer?.id,"cus_");
 if(!customer||!id(session.id,"cs_live_"))return null;
 const proof=await rpc("vq_live_promotion_lookup_v1",{p_customer:customer,p_checkout:session.id});
 if(proof?.ok!==true||proof.customer_id!==customer||proof.checkout_id!==session.id||
  proof.user_id!==session.client_reference_id||proof.plan_id!==session.metadata?.viralquiz_plan_id||
  !validSelection(proof.selection,gross))return null;
 return verifiedPromotionCheckout(session,line,proof.selection);
}
async function invoicePaidCents(stripe:Stripe,invoice:Stripe.Invoice,line:unknown,gross:number):Promise<number|null>{
 if(verifiedInclusiveInvoiceTax(invoice,line,gross))return gross;
 if(!Number.isSafeInteger(invoice.total)||invoice.total<=0||invoice.total>=gross||
  !completedAutomaticTax(invoice.automatic_tax))return null;
 const customer=id(typeof invoice.customer==="string"?invoice.customer:invoice.customer?.id,"cus_");
 const subValue=invoice.parent?.subscription_details?.subscription;
 const subscription=id(typeof subValue==="string"?subValue:subValue?.id,"sub_");
 if(!customer||!subscription)return null;
 const sessions=await stripe.checkout.sessions.list({subscription,limit:3});
 if(sessions.has_more||sessions.data.length!==1)return null;
 const original=sessions.data[0];
 if(original.livemode!==true||original.mode!=="subscription"||original.status!=="complete"||
  original.customer!==customer||original.subscription!==subscription)return null;
 const proof=await rpc("vq_live_promotion_lookup_v1",{p_customer:customer,p_checkout:original.id});
 if(proof?.ok!==true||proof.customer_id!==customer||proof.checkout_id!==original.id||
  proof.user_id!==original.client_reference_id||proof.plan_id!==original.metadata?.viralquiz_plan_id||
  !validSelection(proof.selection,gross))return null;
 return verifiedPromotionInvoice(invoice,line,proof.selection,customer,subscription);
}
async function currentCheckoutPaymentVerified(
 stripe:Stripe,session:Stripe.Checkout.Session,checkout:string,customer:string,user:string,paidCents=299
):Promise<boolean>{
 const paymentIntentId=id(typeof session.payment_intent==="string"?
  session.payment_intent:session.payment_intent?.id,"pi_");
 if(!paymentIntentId)return false;
 const paymentIntent=await stripe.paymentIntents.retrieve(paymentIntentId);
 const chargeId=id(typeof paymentIntent.latest_charge==="string"?
  paymentIntent.latest_charge:paymentIntent.latest_charge?.id,"ch_");
 if(!chargeId)return false;
 const charge=await stripe.charges.retrieve(chargeId);
 return verifiedCheckoutPaymentProof(session,paymentIntent,charge,checkout,customer,user,paidCents);
}
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return reply("Method not allowed",405);
 const secret=Deno.env.get("GENERAL_STRIPE_LIVE_WEBHOOK_SECRET")??"";
 const key=Deno.env.get("GENERAL_STRIPE_LIVE_SECRET_KEY")??"";
 if(!secret.startsWith("whsec_")||!(key.startsWith("sk_live_")||key.startsWith("rk_live_")))return reply("Live credentials unavailable",503);
 if(Deno.env.get("GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED")!=="true")return reply("Live billing intake disabled",503);
 const sig=req.headers.get("stripe-signature");
 if(!sig)return reply("Signature missing",400);
 // Consume actual streamed bytes, bounded before HMAC. Stripe may deliver
 // chunked events without Content-Length; no input may be silently normalized.
 const signed=await readSignedBody(req);
 if(!signed.ok)return reply(signed.status===413?"Payload too large":"Invalid payload",signed.status);
 const raw=signed.raw;
 const stripe=new Stripe(key);
 let event:Stripe.Event;
 try{event=await stripe.webhooks.constructEventAsync(raw,sig,secret,undefined,Stripe.createSubtleCryptoProvider());}
 catch{return reply("Bad Stripe signature",400)}
 if(event.livemode!==true||!id(event.id,"evt_")||!directLiveEvent(event))return reply("Wrong event mode or account context",403);
 try{const account=await stripe.accounts.retrieve(null);if(account.id!==ACCOUNT)return reply("Wrong merchant",403)}
 catch{return reply("Merchant verification unavailable",503)}
 if(event.type==="customer.created"&&event.data.object?.object==="customer")
   return reply("Authenticated transport only; no entitlement issued",200);
 // Historical A$5 support is an independent product with no Premium benefit.
 // Refuse to grant a membership for this exact signed-and-reread checkout,
 // while avoiding unending retries of an unrelated support payment event.
 if(event.type==="checkout.session.completed"||
    event.type==="checkout.session.async_payment_succeeded"){
  const snapshot=event.data.object as Stripe.Checkout.Session;
  const supportLink=typeof snapshot.payment_link==="string"?
    snapshot.payment_link:snapshot.payment_link?.id;
  if(snapshot.mode==="payment"&&supportLink===SUPPORT_LINK&&
     (snapshot.payment_status==="paid"||
      event.type==="checkout.session.async_payment_succeeded")){
   try{
    const checkout=id(snapshot.id,"cs_live_");
    if(!checkout)return reply("Historical support checkout invalid",503);
    const current=await stripe.checkout.sessions.retrieve(checkout);
    const lines=await stripe.checkout.sessions.listLineItems(checkout,{limit:2});
    if(!isIndependentlyVerifiedLegacySupportCheckout(current,lines))
      return reply("Historical support payment scope unverified",503);
    return reply("Verified unrelated support payment; no Premium grant",200);
   }catch{return reply("Historical support provider verification unavailable",503);}
  }
 }

 // Initial subscription Checkout only establishes immutable ownership;
 // invoice.paid performs the separate verified payment fulfillment.
 if(event.type==="checkout.session.completed"){
  const source=event.data.object as Stripe.Checkout.Session;
  if(source.mode==="subscription"){
   try{
    const checkout=id(source.id,"cs_live_");
    if(!checkout)return reply("Checkout ID invalid",503);
    const session=await stripe.checkout.sessions.retrieve(checkout);
    const customer=id(session.customer,"cus_");
    const subscription=id(session.subscription,"sub_");
    if(!customer||!subscription||session.livemode!==true||
       session.mode!=="subscription"||session.status!=="complete"||
       typeof session.client_reference_id!=="string")return reply("Incomplete subscription Checkout",503);
    if(session.consent_collection?.terms_of_service!=="required"||
       session.consent?.terms_of_service!=="accepted")
      return reply("Signed subscription Checkout terms acceptance absent",503);
    const items=await stripe.checkout.sessions.listLineItems(checkout,{limit:3});
    if(items.has_more||items.data.length!==1||items.data[0].quantity!==1)
      return reply("Invalid subscription Checkout lines",503);
    const price=items.data[0].price?.id;
    const plan=price==="price_1Ukjbn6Y3OnFo1tHtILgD77t"?"general_premium_monthly":
      price==="price_1Ukjbp6Y3OnFo1tHLn93KS8w"?"general_premium_annual":null;
    if(!plan)return reply("Unsupported subscription price",503);
    const gross=plan==="general_premium_monthly"?999:7999;
    const catalog=await stripe.prices.retrieve(price as string);
    if(!inclusivePriceMatches(catalog,price as string,gross)||
       await checkoutPaidCents(session,items.data[0],gross)===null)
      return reply("Subscription Checkout inclusive tax not verified",503);
    const binding=await rpc("vq_live_pending_order_lookup_v1",{
      p_customer:customer,p_checkout:checkout,p_subscription:null
    }) as Record<string,unknown>;
    if(binding.ok!==true||binding.adult_access!==false||
      binding.plan_id!==plan||binding.price_id!==price||
      binding.user_id!==session.client_reference_id||binding.checkout_id!==checkout)
      return reply("Unbound subscription Checkout",503);
    const bound=await rpc("vq_live_subscription_checkout_bind_v1",{
      p_event_id:event.id,p_created:new Date(event.created*1000).toISOString(),
      p_user:binding.user_id,p_customer:customer,p_plan:plan,p_price:price,
      p_checkout:checkout,p_subscription:subscription
    });
    if(bound==="binding_staged_no_access"||bound==="already_bound_no_access")
      return reply("Subscription Checkout owner durably bound; awaiting paid invoice",200);
    return reply("Subscription binding unconfirmed",503);
   }catch{return reply("Subscription binding unavailable; retry",503)}
  }
 }

 // A Checkout completed before asynchronous settlement is not a paid purchase.
 // Use the signed event snapshot, not a later reread that might have changed to paid.
 if(event.type==="checkout.session.completed"){
  const snapshot=event.data.object as Stripe.Checkout.Session;
  if(snapshot.mode==="payment"&&snapshot.payment_status!=="paid")
   return reply("Checkout pending; awaiting signed async payment succeeded",200);
 }

 // The operator authorized public sales while deferring real-payment acceptance
 // until actual transactions exist. Each transaction still needs independent
 // provider evidence, an immutable private owner and atomic DB authorization.
 if(event.type==="checkout.session.completed"||event.type==="checkout.session.async_payment_succeeded"||event.type==="invoice.paid"){
  try{
   let customer:string|null=null,checkout:string|null=null,subscription:string|null=null;
   let invoice:string|null=null,price:string|null=null,from=0,to=0;
   let plan:string|null=null;
   let passSession:Stripe.Checkout.Session|null=null;
   let passPaidAmount:number|null=null;
   if(event.type==="invoice.paid"){
    const obj=event.data.object as Stripe.Invoice;
    invoice=id(obj.id,"in_"); if(!invoice)return reply("Invoice not identifiable",503);
    const paid=await stripe.invoices.retrieve(invoice,{expand:["discounts"]});
    if(paid.livemode!==true||paid.status!=="paid"||!paid.amount_paid||paid.amount_paid<=0)
       return reply("Invoice is not a verified paid invoice",503);
    customer=id(paid.customer,"cus_");
    const rec=paid as unknown as {parent?:{subscription_details?:{subscription?:unknown}},subscription?:unknown};
    subscription=id(rec.parent?.subscription_details?.subscription??rec.subscription,"sub_");
    // Require the COMPLETE, one-item standard renewal invoice. A truncated
    // line page, extra adjustment, multiple quantities or credit-paid
    // invoice is not enough to authorize one ordinary Premium period.
    const lines=paid.lines?.data??[];
    if(paid.lines?.has_more!==false||lines.length!==1||
       lines[0].quantity!==1||lines[0].currency!=="aud"||
       !Number.isSafeInteger(lines[0].amount)||lines[0].amount<=0||
       paid.currency!=="aud"||paid.amount_remaining!==0)
      return reply("Invoice line coverage or paid amount not independently verified",503);
    const line=lines[0] as unknown as {pricing?:{price_details?:{price?:string|{id?:string}}}};
    const priceValue=line.pricing?.price_details?.price;
    const verifiedPrice=typeof priceValue==="string"?priceValue:priceValue?.id;
    if(typeof verifiedPrice!=="string"||!id(verifiedPrice,"price_"))return reply("Invoice price evidence unavailable",503);
    price=verifiedPrice;
    plan=price==="price_1Ukjbn6Y3OnFo1tHtILgD77t"?"general_premium_monthly":
      price==="price_1Ukjbp6Y3OnFo1tHLn93KS8w"?"general_premium_annual":null;
    from=lines[0].period?.start??0;to=lines[0].period?.end??0;
    const exactAmount=plan==="general_premium_monthly"?999:
      plan==="general_premium_annual"?7999:0;
    const paidAmount=await invoicePaidCents(stripe,paid,lines[0],exactAmount);
    if(!customer||!subscription||!plan||!from||!to||to<=from||paidAmount===null||
       paid.amount_paid!==paidAmount||paid.total!==paidAmount||
       lines[0].amount!==exactAmount)
      return reply("Invoice evidence incomplete or amount adjusted",503);
    const catalog=await stripe.prices.retrieve(verifiedPrice);
    if(!inclusivePriceMatches(catalog,verifiedPrice,exactAmount)||
       paidAmount===null)
      return reply("Invoice inclusive automatic tax not verified",503);
    const sub=await stripe.subscriptions.retrieve(subscription);
    if(sub.livemode!==true||sub.customer!==customer)return reply("Subscription customer mismatch",503);
   }else{
    const obj=event.data.object as Stripe.Checkout.Session;
    checkout=id(obj.id,"cs_live_");if(!checkout)return reply("Checkout not identifiable",503);
    const session=await stripe.checkout.sessions.retrieve(checkout);
    if(session.livemode!==true||session.mode!=="payment"||session.payment_status!=="paid"||
       session.status!=="complete")return reply("Checkout not paid",503);
    customer=id(session.customer,"cus_");
    if(session.consent_collection?.terms_of_service!=="required"||
       session.consent?.terms_of_service!=="accepted")
      return reply("One-time Checkout legal consent unverified",503);
    const items=await stripe.checkout.sessions.listLineItems(checkout,{limit:3});
    if(items.has_more||items.data.length!==1||items.data[0].quantity!==1||
       items.data[0].price?.id!=="price_1Ukjbl6Y3OnFo1tHua6zVpMY")
       return reply("Checkout price mismatch",503);
    plan="general_pass_3d";price="price_1Ukjbl6Y3OnFo1tHua6zVpMY";
    const catalog=await stripe.prices.retrieve(price);
    passPaidAmount=await checkoutPaidCents(session,items.data[0],299);
    if(!inclusivePriceMatches(catalog,price,299)||passPaidAmount===null)
      return reply("One-time Checkout inclusive automatic tax not verified",503);
    passSession=session;
    // Start every 72-hour access period at Stripe’s signed confirmed-paid
    // event time, not when the buyer opened an unpaid Checkout page.
    // The completed snapshot was already checked for paid status above.
    from=event.created;
    to=from+72*3600;
    if(!customer||!from)return reply("Checkout customer not bound",503);
   }
   const launch=await rpc("vq_live_public_launch_status_v1",{}) as Record<string,unknown>;
   if(launch.ok!==true||launch.operator_launch_authorized!==true||launch.fulfillment_authorized!==true)
     return reply("Paid fulfillment is not currently authorized",503);
   if(event.type==="invoice.paid" && subscription && invoice && plan){
      const grossAmount=plan==="general_premium_monthly"?999:7999;
      const verifiedInvoice=await stripe.invoices.retrieve(invoice,{expand:["discounts"]});
      const expectedAmount=await invoicePaidCents(stripe,verifiedInvoice,verifiedInvoice.lines?.data?.[0],grossAmount);
      if(expectedAmount===null||verifiedInvoice.lines?.has_more!==false||verifiedInvoice.lines.data.length!==1)
        return reply("Settled invoice tax evidence changed or incomplete",503);
      // A manually marked paid invoice cannot authorize a Live membership.
      // Independently prove an actual captured Stripe customer payment.
      const invoicePayments=await stripe.invoicePayments.list({invoice,limit:3});
      if(invoicePayments.has_more||invoicePayments.data.length!==1)
        return reply("Unique settled Stripe invoice payment not verified",503);
      const paymentRef=invoicePayments.data[0].payment;
      const paymentIntentId=paymentRef?.type==="payment_intent"?
        id(paymentRef.payment_intent,"pi_"):null;
      if(!paymentIntentId)return reply("Invoice has no verified PaymentIntent",503);
      const paymentIntent=await stripe.paymentIntents.retrieve(paymentIntentId);
      const chargeId=id(paymentIntent.latest_charge,"ch_");
      if(!chargeId)return reply("Successful PaymentIntent charge not identified",503);
      const settledCharge=await stripe.charges.retrieve(chargeId);
      if(!verifiedInvoicePaymentProof(verifiedInvoice,invoicePayments.data[0],
           paymentIntent,settledCharge,invoice as string,customer as string,expectedAmount))
        return reply("Independent successful invoice payment proof failed",503);
      const sessions=await stripe.checkout.sessions.list({subscription,limit:3});
      const matches=sessions.data.filter(x=>
       x.livemode===true&&x.mode==="subscription"&&x.status==="complete"&&
       x.customer===customer&&x.subscription===subscription&&x.client_reference_id);
      if(sessions.has_more||matches.length!==1||verifiedInvoice.customer!==customer||
         verifiedInvoice.currency!=="aud"||verifiedInvoice.amount_paid!==expectedAmount||
         verifiedInvoice.status!=="paid")
        return reply("Subscription invoice or original checkout is not independently verified",503);
      const original=matches[0];
      const agreed=await stripe.checkout.sessions.retrieve(original.id);
      if(agreed.id!==original.id||agreed.customer!==customer||
         agreed.subscription!==subscription||
         !completedAutomaticTax(agreed.automatic_tax)||
         agreed.consent_collection?.terms_of_service!=="required"||
         agreed.consent?.terms_of_service!=="accepted")
        return reply("Original paid subscription consent not verified",503);
      // Checkout metadata never authenticates a subscriber by itself.
      // Verify the ORIGINAL checkout owner against both independent Stripe
      // Customer and Subscription scopes, then the immutable private order.
      const subscriptionObject=await stripe.subscriptions.retrieve(subscription);
      const customerObject=await stripe.customers.retrieve(customer as string);
      const uid=original.client_reference_id;
      const scope={content_bank:"general_content",environment:"live",adult_access:"false"};
      if(typeof uid!=="string"||
         subscriptionObject.livemode!==true||
         subscriptionObject.id!==subscription||
         subscriptionObject.customer!==customer||
         subscriptionObject.metadata?.viralquiz_user_id!==uid||
         subscriptionObject.metadata?.viralquiz_plan_id!==plan||
         customerObject.deleted===true||customerObject.id!==customer||
         customerObject.livemode!==true||
         customerObject.metadata?.viralquiz_user_id!==uid||
         Object.entries(scope).some(([key,value])=>
           subscriptionObject.metadata?.[key]!==value||
           customerObject.metadata?.[key]!==value))
        return reply("Subscription or customer ownership not independently verified",503);
      const lookup=await rpc("vq_live_pending_order_lookup_v1",{
        p_customer:customer,p_checkout:original.id,p_subscription:null
      }) as Record<string,unknown>;
      if(lookup.ok!==true||lookup.adult_access!==false||lookup.plan_id!==plan||
         lookup.price_id!==price||lookup.user_id!==original.client_reference_id||
         lookup.checkout_id!==original.id)
        return reply("Subscription reservation does not match signed invoice",503);
      // Re-read captured funds immediately before the atomic grant. An old
      // paid event must not beat a refund/dispute whose webhook is in transit.
      const currentInvoice=await stripe.invoices.retrieve(invoice,{expand:["discounts"]});
      const currentPayment=await stripe.paymentIntents.retrieve(paymentIntentId);
      const currentChargeId=id(typeof currentPayment.latest_charge==="string"?
        currentPayment.latest_charge:currentPayment.latest_charge?.id,"ch_");
      if(!currentChargeId)return reply("Current invoice charge unavailable",503);
      const currentCharge=await stripe.charges.retrieve(currentChargeId);
      if(currentInvoice.lines?.has_more!==false||currentInvoice.lines.data.length!==1||
         await invoicePaidCents(stripe,currentInvoice,currentInvoice.lines.data[0],grossAmount)!==expectedAmount||
         !verifiedInvoicePaymentProof(currentInvoice,invoicePayments.data[0],
           currentPayment,currentCharge,invoice,customer as string,expectedAmount))
        return reply("Current invoice payment no longer eligible",503);
      const done=await rpc("vq_live_public_fulfill_subscription_v1",{
         p_event_id:event.id,p_event_created:new Date(event.created*1000).toISOString(),
         p_user_id:lookup.user_id,p_customer:customer,p_checkout:original.id,
         p_subscription:subscription,p_invoice:invoice,p_plan:plan,p_price:price,
         p_period_start:new Date(from*1000).toISOString(),
         p_period_end:new Date(to*1000).toISOString()
      }) as Record<string,unknown>;
      if(done.ok===true&&done.fulfilled===true&&done.adult_access===false)
         return reply("Verified subscription invoice durably fulfilled",200);
      return reply("Subscription fulfillment not confirmed",503);
   }
   const binding=await rpc("vq_live_pending_order_lookup_v1",{
     p_customer:customer,p_checkout:checkout,p_subscription:subscription
   }) as Record<string,unknown>;
   if(binding.ok!==true||binding.plan_id!==plan||binding.price_id!==price||
      binding.adult_access!==false||typeof binding.user_id!=="string")
      return reply("Payment owner not independently bound",503);
   // Read current funds before positive staging, even when fulfillment is
   // disabled. A delayed paid event cannot outrun an existing refund/dispute.
   if(checkout&&plan==="general_pass_3d"&&
      (binding.checkout_id!==checkout||!customer||!passSession||
       passPaidAmount===null||!await currentCheckoutPaymentVerified(stripe,passSession,checkout,customer,binding.user_id,passPaidAmount)))
      return reply("Independent successful one-time payment proof failed",503);
   const staged=await rpc("vq_live_staging_gateway_v1",{
    p_event_id:event.id,p_event_type:event.type,p_created_at:new Date(event.created*1000).toISOString(),
    p_user_id:binding.user_id,p_customer:customer,p_plan:plan,p_price:price,
    p_checkout:checkout,p_subscription:subscription,p_invoice:invoice,
    p_start:new Date(from*1000).toISOString(),p_end:new Date(to*1000).toISOString(),p_reason:null
   });
   if(!["period_staged_no_access","period_staged_suppressed","already_staged"].includes(String(staged)))
      return reply("Payment staging failed",503);
   // Staging itself never grants access. The public wrapper locks the current
   // authorization and calls the existing proof-bound atomic finalizer.
   if((event.type==="checkout.session.completed"||event.type==="checkout.session.async_payment_succeeded")&&plan==="general_pass_3d"&&checkout){
     const session=await stripe.checkout.sessions.retrieve(checkout);
     const lines=await stripe.checkout.sessions.listLineItems(checkout,{limit:3});
     if(session.livemode!==true||session.payment_status!=="paid"||
       session.amount_total!==passPaidAmount||session.currency!=="aud"||
       lines.has_more||lines.data.length!==1||
       await checkoutPaidCents(session,lines.data[0],299)!==passPaidAmount||
       session.client_reference_id!==binding.user_id||
       session.customer!==customer||
       session.consent_collection?.terms_of_service!=="required"||
       session.consent?.terms_of_service!=="accepted")
      return reply("Checkout payment identity or legal consent mismatch",503);
     // Staging is non-granting. Re-read the intent and charge immediately
     // before the atomic grant so a changed negative state stops fulfillment.
     if(!customer||passPaidAmount===null||!await currentCheckoutPaymentVerified(
        stripe,session,checkout,customer,binding.user_id,passPaidAmount))
      return reply("Current one-time payment no longer eligible",503);
     const done=await rpc("vq_live_public_fulfill_3day_v1",{
       p_event_id:event.id,
       p_event_created:new Date(event.created*1000).toISOString(),
       p_user_id:binding.user_id,p_customer:customer,p_checkout:checkout,
       p_period_start:new Date(from*1000).toISOString(),
       p_event_type:event.type
     }) as Record<string,unknown>;
     if(done.ok===true&&done.fulfilled===true&&done.adult_access===false)
       return reply("Paid three-day membership durably fulfilled",200);
   }
   return reply("Payment staged; verified fulfillment not released for this plan",503);
  }catch{return reply("Live payment verification unavailable; retry",503)}
 }

 // Refund/dispute suppression: reconcile a live Charge to its exact invoice or one-time Checkout.
 if(event.type==="charge.refunded"||event.type==="charge.dispute.created"){
  try{
   const source=event.data.object as unknown as Record<string,unknown>;
   const chargeId=event.type==="charge.refunded"?id(source.id,"ch_"):id(source.charge,"ch_");
   if(!chargeId)return reply("Charge reference unavailable",503);
   const charge=await stripe.charges.retrieve(chargeId);
   if(charge.livemode!==true||charge.customer===null)return reply("Charge not live or unbound",503);
   // The signed event snapshot AND current provider state must point to the
   // same charge/refund/dispute. Do not revoke from a stale or mismatched event.
   if(event.type==="charge.refunded"){
     // Stripe emits charge.refunded for partial AND full refunds; refunded
     // boolean means fully refunded only. Reconcile current cumulative amount.
     if(!matchingRefundSnapshot(source,charge))
       return reply("Refund event or settled charge does not match",503);
   }else{
     const disputeId=id(source.id,"dp_");
     if(!disputeId||source.object!=="dispute"||source.livemode!==true||
        id(source.charge,"ch_")!==chargeId)
       return reply("Signed dispute reference invalid",503);
     const dispute=await stripe.disputes.retrieve(disputeId);
     if(dispute.livemode!==true||dispute.id!==disputeId||
        id(dispute.charge,"ch_")!==chargeId||
        id(dispute.payment_intent,"pi_")!==id(charge.payment_intent,"pi_")||
        !["needs_response","under_review","lost"].includes(dispute.status)||
        dispute.currency!=="aud"||
        !Number.isSafeInteger(dispute.amount)||dispute.amount<=0||
        dispute.amount>charge.amount||charge.disputed!==true)
       return reply("Dispute not independently confirmed or already resolved",503);
   }
   const customer=id(charge.customer,"cus_");
   const pi=id(charge.payment_intent,"pi_");
   if(!customer||!pi)return reply("Charge customer or payment intent missing",503);
   let checkout:string|null=null,invoice:string|null=null,subscription:string|null=null;
   // The modern InvoicePayment resource is authoritative for linking a
   // refunded/disputed PaymentIntent to a subscription invoice.
   const associations=await stripe.invoicePayments.list({
     payment:{type:"payment_intent",payment_intent:pi},limit:2
   });
   if(associations.has_more||associations.data.length>1)
     return reply("Ambiguous invoice payment association",503);
   if(associations.data.length===1){
     const record=associations.data[0];
     invoice=id(record.invoice,"in_");
     if(!invoice||record.payment?.type!=="payment_intent")
       return reply("Invoice payment association incomplete",503);
     const inv=await stripe.invoices.retrieve(invoice,{expand:["discounts"]});
     if(inv.livemode!==true||inv.customer!==customer)
       return reply("Invoice payment customer mismatch",503);
     const rel=inv as unknown as {
       parent?:{subscription_details?:{subscription?:unknown}},
       subscription?:unknown
     };
     subscription=id(rel.parent?.subscription_details?.subscription??rel.subscription,"sub_");
     if(!subscription)return reply("Subscription reference unavailable",503);
     const sub=await stripe.subscriptions.retrieve(subscription);
     if(sub.livemode!==true||sub.customer!==customer)
       return reply("Subscription refund customer mismatch",503);
   }else{
     const matches=await stripe.checkout.sessions.list({payment_intent:pi,limit:2});
     if(matches.has_more||matches.data.length!==1)
       return reply("Unmatched or ambiguous one-time Checkout",503);
     const sess=matches.data[0];
     checkout=id(sess.id,"cs_live_");
     if(!checkout||sess.livemode!==true||sess.customer!==customer||sess.mode!=="payment")
       return reply("One-time Checkout ownership mismatch",503);
   }
   const binding=await rpc("vq_live_order_binding_lookup_v1",{
    p_customer:customer,p_checkout:checkout,p_subscription:subscription
   }) as Record<string,unknown>;
   if(binding.ok!==true||typeof binding.user_id!=="string"||
     binding.adult_access!==false||binding.checkout_id!==undefined&&checkout&&binding.checkout_id!==checkout)
    return reply("Charge not linked to verified member",503);
   const result=await rpc("vq_live_staging_gateway_v1",{
    p_event_id:event.id,p_event_type:event.type,
    p_created_at:new Date(event.created*1000).toISOString(),
    p_user_id:binding.user_id,p_customer:customer,
    p_plan:null,p_price:null,p_checkout:checkout,p_subscription:null,p_invoice:invoice,
    p_start:null,p_end:null,p_reason:event.type==="charge.refunded"?"refund":"dispute"
   });
   if(result!=="suppression_staged"&&result!=="already_staged")return reply("Revocation staging unavailable",503);
   return reply("Signed revocation staged; no entitlement granted",200);
  }catch{return reply("Refund/dispute reconciliation unavailable; retry",503)}
 }

 // Never acknowledge billable events unless ownership is independently validated and a durable negative event is staged.
 // Positive checkout/invoice payments remain non-fulfilling and must be retried after a separate production cutover.
 if(event.type!=="customer.subscription.deleted"&&event.type!=="invoice.payment_failed")
   return reply("Fulfillment not enabled; retry event",503);
 try{
  let customer:string|null=null,subscription:string|null=null,invoiceId:string|null=null,reason:string;
  if(event.type==="customer.subscription.deleted"){
   const sub=event.data.object as Stripe.Subscription;
   subscription=id(sub.id,"sub_");
   customer=id(sub.customer,"cus_");
   reason="cancellation";
  }else{
   const eventInvoice=event.data.object as Stripe.Invoice;
   invoiceId=id(eventInvoice.id,"in_");
   if(!invoiceId)return reply("Failed renewal invoice missing",503);
   const verifiedInvoice=await stripe.invoices.retrieve(invoiceId);
   if(verifiedInvoice.livemode!==true||verifiedInvoice.status==="paid")
      return reply("Failed renewal invoice not independently verified",503);
   const details=verifiedInvoice as unknown as {
    parent?:{subscription_details?:{subscription?:unknown}},subscription?:unknown
   };
   subscription=id(details.parent?.subscription_details?.subscription??details.subscription,"sub_");
   customer=id(verifiedInvoice.customer,"cus_");
   reason="failed_renewal";
  }
  if(!customer||!subscription)return reply("Unverifiable subscription binding",503);
  // Re-read the live Stripe subscription, rather than trusting client metadata or an unbound event object.
  const verified=await stripe.subscriptions.retrieve(subscription);
  if(verified.livemode!==true||verified.customer!==customer)return reply("Stripe subscription mismatch",503);
  // A previously failed renewal may already have been paid or superseded.
  // Reconcile current invoice AND subscription state before staging any
  // durable suppression. Old signed events alone must not revoke access.
  if(reason==="failed_renewal"){
   if(!invoiceId)return reply("Failed invoice reference required",503);
   const current=await stripe.invoices.retrieve(invoiceId);
   const latest=typeof verified.latest_invoice==="string"?verified.latest_invoice:verified.latest_invoice?.id;
   const currentCustomer=typeof current.customer==="string"?current.customer:current.customer?.id;
   const parent=current as unknown as {parent?:{subscription_details?:{subscription?:unknown}},subscription?:unknown};
   const ownedSub=parent.parent?.subscription_details?.subscription??parent.subscription;
   const ownedSubId=typeof ownedSub==="string"?ownedSub:(ownedSub&&typeof ownedSub==="object"&&"id" in ownedSub?ownedSub.id:null);
   if(current.livemode!==true||current.id!==invoiceId||currentCustomer!==customer||
      ownedSubId!==subscription||latest!==invoiceId||
      !["past_due","unpaid"].includes(verified.status)||
      current.status!=="open"||current.amount_paid!==0||
      current.amount_remaining<=0||current.amount_due!==current.amount_remaining||
      current.billing_reason!=="subscription_cycle"||
      current.collection_method!=="charge_automatically"||
      current.currency!=="aud"||current.attempted!==true||
      !Number.isSafeInteger(current.attempt_count)||current.attempt_count<1)
     return reply("Failed invoice is stale, settled or not current; retry without suppression",503);
  }else{
   // Only a genuinely terminated subscription can be canceled, never a
   // cancellation scheduled for a future billing period.
   if(verified.status!=="canceled"||!verified.ended_at)
     return reply("Subscription termination not confirmed",503);
  }
  const binding=await rpc("vq_live_order_binding_lookup_v1",{p_customer:customer,p_checkout:null,p_subscription:subscription}) as Record<string,unknown>;
  if(binding.ok!==true||binding.subscription_id!==subscription||binding.adult_access!==false||
     typeof binding.user_id!=="string")return reply("Unbound membership event",503);
  const when=new Date(event.created*1000).toISOString();
  const staged=await rpc("vq_live_staging_gateway_v1",{
   p_event_id:event.id,p_event_type:event.type,p_created_at:when,p_user_id:binding.user_id,
   p_customer:customer,p_plan:null,p_price:null,p_checkout:null,
   p_subscription:reason==="cancellation"?subscription:null,
   p_invoice:reason==="failed_renewal"?invoiceId:null,
   p_start:null,p_end:null,p_reason:reason
  });
  if(staged!=="suppression_staged"&&staged!=="already_staged")return reply("Durable staging not confirmed",503);
  // No positive entitlement, release switch, or live checkout changes here.
  return reply("Revocation evidence durably staged",200);
 }catch{return reply("Live event reconciliation unavailable; retry",503)}
});
