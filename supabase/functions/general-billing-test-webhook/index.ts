// General billing Stripe TEST signature-verification staging function.
// Optional verified 3-day / recurring TEST receipts can be written to private
// ledgers when independently enabled; no payments or entitlements are created.
// Refund/dispute reconciliation is independently gated OFF by default.
// Cancellation and failed renewals remain retryable until their worker exists.
// Deploy only with verify_jwt=false AND an isolated Stripe TEST destination.
import Stripe from "npm:stripe@22.0.0";
import { classifyVerifiedTestEvent } from "./policy.ts";
import { inspectThreeDayPassCheckout } from "./test-stripe-api-preflight.ts";
import { makeStripeTestReadGateway } from "./test-stripe-api-adapter.ts";
import { recordSignedThreeDayTestReceipt } from "./paid-pass-ingestion.ts";
import { makePassStripeTestReads } from "./paid-pass-stripe-adapter.ts";
import { makePrivateTestPaidPassLedger } from "./paid-pass-db-adapter.ts";
import { paidPassHttpResponse } from "./paid-pass-http.ts";
import { recordSignedRecurringTestInvoice } from "./recurring-invoice-ingestion.ts";
import { makeRecurringStripeTestReads } from "./recurring-invoice-stripe-adapter.ts";
import { makeRecurringPrivateTestLedger } from "./recurring-invoice-db-adapter.ts";
import {recordVerifiedNegativeTestPass} from "./negative-pass-ingestion.ts";
import {makeNegativePassStripeReads} from "./negative-pass-stripe-adapter.ts";
import {makeNegativePassLedger} from "./negative-pass-db-adapter.ts";
import {recordVerifiedGeneralTestCancellation} from "./recurring-cancellation-ingestion.ts";
import {makeCancellationStripeReads} from "./recurring-cancellation-stripe-adapter.ts";
import {makeCancellationLedger} from "./recurring-cancellation-db-adapter.ts";
import {verifyFailedRenewal} from "./failed-renewal-policy.ts";
import {privateServerKey} from "./private-server-key.ts";
import {reconcileSubscriptionNegative} from "./subscription-negative-handler.ts";

const cryptoProvider = Stripe.createSubtleCryptoProvider();
const maxBytes = 262144;

Deno.serve(async (req: Request) => {
  const headers = { "Cache-Control": "no-store", "Content-Type": "text/plain" };
  if (req.method !== "POST")
    return new Response("Method not allowed", { status: 405, headers: { ...headers, Allow: "POST" } });

  // Fail closed by default for ALL billing events, while permitting only
  // an independently signed, paid-free archived-product transport probe.
  const intakeDisabled = Deno.env.get("GENERAL_TEST_WEBHOOK_DIAGNOSTICS_ENABLED") !== "true" &&
      Deno.env.get("GENERAL_TEST_PAID_PASS_INGEST_ENABLED") !== "true" &&
      Deno.env.get("GENERAL_TEST_RECURRING_INVOICES_INGEST_ENABLED") !== "true" &&
      Deno.env.get("GENERAL_TEST_NEGATIVE_PASS_INGEST_ENABLED") !== "true" &&
      Deno.env.get("GENERAL_TEST_CANCELLATION_INGEST_ENABLED") !== "true" &&
      Deno.env.get("GENERAL_TEST_FAILED_RENEWAL_INGEST_ENABLED") !== "true" &&
      Deno.env.get("GENERAL_TEST_SUBSCRIPTION_NEGATIVE_INGEST_ENABLED") !== "true";

  const key = Deno.env.get("GENERAL_STRIPE_TEST_SECRET_KEY") ?? "";
  const signingSecret = Deno.env.get("GENERAL_STRIPE_TEST_WEBHOOK_SECRET") ?? "";
  if (!key.startsWith("sk_test_") || !signingSecret.startsWith("whsec_"))
    return new Response("Test configuration missing", { status: 503, headers });

  const signature = req.headers.get("stripe-signature");
  if (!signature) return new Response("Invalid signature", { status: 400, headers });
  const length = Number(req.headers.get("content-length") ?? "0");
  if (!Number.isSafeInteger(length) || length < 0 || length > maxBytes)
    return new Response("Payload too large", { status: 413, headers });

  let raw: string;
  try {
    raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > maxBytes)
      return new Response("Payload too large", { status: 413, headers });
  } catch {
    return new Response("Invalid request body", { status: 400, headers });
  }

  let event: Stripe.Event;
  try {
    // Only the raw body + correct signing secret authenticates this event.
    const stripe = new Stripe(key);
    event = await stripe.webhooks.constructEventAsync(
      raw, signature, signingSecret, undefined, cryptoProvider);
  } catch {
    return new Response("Invalid signature", { status: 400, headers });
  }

  const decision = classifyVerifiedTestEvent(event);
  if (decision === "reject_live" || decision === "reject_malformed")
    return new Response("Event rejected", { status: 403, headers });

  // Real Stripe TEST transport probe: no payment, no customer or entitlement.
  // Only a signed product.updated event on our archived diagnostic TEST product.
  if(event.type==="product.updated"&&decision==="test_nonbilling_event_unprocessed"){
    const productId=(event.data.object as {id?:unknown})?.id;
    if(productId!=="prod_VlOn16RNZxNTe8")return new Response("Probe product not allowed",{status:403,headers});
    try{
      const stripe=new Stripe(key);
      const [account,product]=await Promise.all([
        stripe.accounts.retrieve(null),stripe.products.retrieve(productId)
      ]);
      if(account.id!=="acct_1Ujciy6Y3OnFo1tH"||product.livemode!==false||
         product.active!==false||product.id!==productId||
         product.metadata?.viralquiz_transport_probe!=="signed_test_only")
        return new Response("Probe identity not independently verified",{status:503,headers});
      const dbUrl=Deno.env.get("SUPABASE_URL")??"";
      let serviceKey="";
      try{const keys=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}");
       if(typeof keys.default==="string"&&keys.default.startsWith("sb_secret_"))serviceKey=keys.default;}catch{}
      if(!serviceKey)serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
      if(dbUrl!=="https://trfnodkchvztuomvvtkm.supabase.co"||serviceKey.length<24)
        return new Response("Probe database unavailable",{status:503,headers});
      const saved=await fetch(dbUrl+"/rest/v1/rpc/vq_general_test_transport_probe_record_v1",{
       method:"POST",cache:"no-store",redirect:"error",
       headers:{"apikey":serviceKey,"Authorization":"Bearer "+serviceKey,"Content-Type":"application/json"},
       body:JSON.stringify({p_event_id:event.id,p_product_id:productId})
      });
      if(!saved.ok)return new Response("Probe not persisted",{status:503,headers});
      const status=await saved.json();
      if(status!=="recorded"&&status!=="already_recorded")
        return new Response("Probe record unconfirmed",{status:503,headers});
      console.info("STRIPE_TEST_SIGNED_WEBHOOK_TRANSPORT_PROVEN");
      return new Response("Verified TEST transport event persisted",{status:200,headers});
    }catch{return new Response("Probe not independently verified",{status:503,headers});}
  }
  // No signed paid event receives 2xx solely because it reached this endpoint.
  // Restricted single-Checkout TEST E2E: only this newly reserved, verified
  // 3-day session may be processed even with global receipt ingestion OFF.
  // The signed event is only a locator; independent Stripe payment/customer
  // checks AND the matching private DB reservation are still mandatory.
  const oneShotCheckout=event.type==="checkout.session.completed" &&
    (event.data.object as {id?:unknown;mode?:unknown})?.id==="cs_test_a0pRoHPlW51asVL3sSLi7WWsIZjhlvXxkOUIJDsUmCYNzHUmXoFIFpCWru" &&
    (event.data.object as {mode?:unknown})?.mode==="payment";
  if(intakeDisabled&&!oneShotCheckout)
    return new Response("Test billing intake disabled",{status:503,headers});

  // Optional trusted TEST 3-day paid-pass receipt intake. Default OFF.
  // Never operate on 18+, general subscriptions, refunds or live payments.
  // The Stripe event is signed above; payment and ownership facts are
  // retrieved again from Stripe TEST API before attempting a private write.
  // Route by the authenticated signed Checkout snapshot's mode.
  // Subscription checkout events must never enter the one-time pass writer.
  // Their paid invoice is independently processed by invoice.paid.
  const checkoutMode=event.type==="checkout.session.completed"?
    (event.data?.object as {mode?:unknown})?.mode:null;
  if ((Deno.env.get("GENERAL_TEST_PAID_PASS_INGEST_ENABLED") === "true"||oneShotCheckout) &&
      decision === "test_billing_event_unprocessed" &&
      event.type === "checkout.session.completed" &&
      checkoutMode==="payment") {
    const obj=event.data?.object as {id?:unknown};
    const sessionId=typeof obj?.id==="string"?obj.id:"";
    const stripe=new Stripe(key);
    const receipt=await recordSignedThreeDayTestReceipt(
      {id:event.id,livemode:event.livemode,type:event.type,sessionId},
      makePassStripeTestReads(stripe),
      makePrivateTestPaidPassLedger(),
      Date.now(),
    );
    // A 2xx response is impossible without a durable and independently
    // verified TEST receipt. No course entitlements are ever granted here.
    return paidPassHttpResponse(receipt,headers);
  }

  // An initial subscription checkout is only a reservation/binding signal,
  // never proof of a paid invoice; keep retry semantics until invoice is durably
  // verified. Do not silently acknowledge an unrecorded checkout.
  if(event.type==="checkout.session.completed"&&checkoutMode==="subscription")
    return new Response("Subscription Checkout awaits verified invoice",{status:503,headers});

  // MONTHLY/ANNUAL TEST invoices: only accept a Stripe-signed invoice.paid,
  // re-retrieve the entire invoice/payment chain and commit a private
  // ID-deduped receipt. Defaults OFF. No charge, product or entitlement grant.
  if (Deno.env.get("GENERAL_TEST_RECURRING_INVOICES_INGEST_ENABLED") === "true" &&
      decision === "test_billing_event_unprocessed" &&
      event.type === "invoice.paid") {
    const obj=event.data?.object as { id?:unknown };
    const invoiceId=typeof obj?.id==="string"?obj.id:"";
    const stripe=new Stripe(key);
    const receipt=await recordSignedRecurringTestInvoice(
      {eventId:event.id,eventType:event.type,
       livemode:event.livemode,invoiceId},
      makeRecurringStripeTestReads(stripe),
      makeRecurringPrivateTestLedger(),
      Date.now(),
    );
    // A 200 is impossible without an independently verified durable TEST
    // invoice receipt; all rejected, stale or failed invoices return 503.
    return paidPassHttpResponse(receipt,headers);
  }

  // Subscription refund/dispute processing must be independently enabled.
  // Only invoices with verified existing TEST receipts are acknowledged.
  // Three-day passes are handled by their distinct negative-event reconciler.
  if(Deno.env.get("GENERAL_TEST_SUBSCRIPTION_NEGATIVE_INGEST_ENABLED")==="true"&&
     decision==="test_billing_event_unprocessed"&&
     (event.type==="charge.refunded"||event.type==="charge.dispute.created")){
    try{
      const obj=event.data.object as {id?:unknown;charge?:unknown};
      const chargeId=event.type==="charge.refunded"?
        (typeof obj.id==="string"?obj.id:""):
        (typeof obj.charge==="string"?obj.charge:"");
      if(!/^ch_[A-Za-z0-9]+$/.test(chargeId))
        return new Response("Invalid charge locator",{status:503,headers});
      const stripe=new Stripe(key);
      const current=await stripe.charges.retrieve(chargeId);
      if(current.livemode!==false)
        return new Response("Wrong payment environment",{status:503,headers});
      if(current.amount===999||current.amount===7999){
        const status=await reconcileSubscriptionNegative({
          id:event.id,type:event.type,livemode:event.livemode,chargeId
        },stripe);
        return new Response(status==="blocked"?"Subscription reconciliation pending":
          "Verified TEST subscription negative event "+status,{
          status:status==="blocked"?503:200,headers
        });
      }
    }catch{return new Response("Subscription reconciliation pending",{status:503,headers});}
  }

  // Strictly opt-in, TEST-only refund/dispute suppression for the previously
  // verified 3-day pass. Never trust customer, session, amount or user ID
  // from webhook payload; only the signed event ID/type/charge locator.
  // Re-read all facts from Stripe and the private verified TEST receipt.
  if (Deno.env.get("GENERAL_TEST_NEGATIVE_PASS_INGEST_ENABLED")==="true" &&
      decision==="test_billing_event_unprocessed" &&
      (event.type==="charge.refunded"||event.type==="charge.dispute.created")) {
    const object=event.data?.object as {id?:unknown;charge?:unknown}|undefined;
    const chargeId=event.type==="charge.refunded"
      ? (typeof object?.id==="string"?object.id:"")
      : (typeof object?.charge==="string"?object.charge:"");
    const outcome=await recordVerifiedNegativeTestPass({
      id:event.id,type:event.type,livemode:event.livemode,chargeId,
    },makeNegativePassStripeReads(new Stripe(key)),makeNegativePassLedger());
    return paidPassHttpResponse(outcome,headers);
  }

  // TEST-only subscription cancellation, independently gated OFF by default.
  // The Stripe-signed deleted event supplies only a subscription locator.
  // Current Stripe subscription + customer and prior private paid invoice
  // must be reverified before a durable, idempotent suppression is acknowledged.
  if (Deno.env.get("GENERAL_TEST_CANCELLATION_INGEST_ENABLED")==="true" &&
      decision==="test_billing_event_unprocessed" &&
      event.type==="customer.subscription.deleted") {
    const raw=event.data?.object as {id?:unknown}|undefined;
    const subscriptionId=typeof raw?.id==="string"?raw.id:"";
    const outcome=await recordVerifiedGeneralTestCancellation({
      eventId:event.id,eventType:event.type,livemode:event.livemode,
      subscriptionId,
    },makeCancellationStripeReads(new Stripe(key)),makeCancellationLedger());
    return paidPassHttpResponse(outcome,headers);
  }

  // Opt-in TEST-only failed-renewal audit. No early revocation, no grant.
  // The verified signed event supplies an invoice locator only. Everything
  // else is fetched afresh, then matched to the existing paid TEST customer.
  if(Deno.env.get("GENERAL_TEST_FAILED_RENEWAL_INGEST_ENABLED")==="true"&&
     decision==="test_billing_event_unprocessed"&&
     event.type==="invoice.payment_failed"){
    try{
      const raw=event.data.object as {id?:unknown};
      const invoiceId=typeof raw?.id==="string"?raw.id:"";
      if(!/^in_[A-Za-z0-9]+$/.test(invoiceId))
        return new Response("Failed renewal locator invalid",{status:503,headers});
      const stripe=new Stripe(key);
      const account=await stripe.accounts.retrieve(null);
      if(account.id!=="acct_1Ujciy6Y3OnFo1tH")
        return new Response("Wrong TEST Stripe account",{status:503,headers});
      const inv=await stripe.invoices.retrieve(invoiceId);
      const parent=inv.parent as unknown as {subscription_details?:{subscription?:unknown}}|null;
      const subValue=parent?.subscription_details?.subscription;
      const subscriptionId=typeof subValue==="string"?subValue:
        subValue&&typeof subValue==="object"&&"id" in subValue?
        String((subValue as {id:unknown}).id):null;
      const customerId=typeof inv.customer==="string"?inv.customer:
        inv.customer&&"id" in inv.customer?inv.customer.id:null;
      if(!subscriptionId||!customerId)
        return new Response("Renewal owner not verified",{status:503,headers});
      const [sub,cust]=await Promise.all([
        stripe.subscriptions.retrieve(subscriptionId),stripe.customers.retrieve(customerId)
      ]);
      if(cust.deleted||sub.items.has_more||sub.items.data.length!==1)
        return new Response("Renewal identity ambiguous",{status:503,headers});
      const item=sub.items.data[0];
      const product=typeof item.price.product==="string"?item.price.product:item.price.product.id;
      const client=await (async()=>{
        const root=Deno.env.get("SUPABASE_URL")??"";
        const secret=privateServerKey();
        if(root!=="https://trfnodkchvztuomvvtkm.supabase.co"||secret.length<24)
          throw Error("Restricted database unavailable");
        const response=await fetch(root+"/rest/v1/rpc/general_test_bound_user_for_customer",{
          method:"POST",cache:"no-store",
          headers:{"apikey":secret,"Authorization":"Bearer "+secret,"Content-Type":"application/json"},
          body:JSON.stringify({p_customer_id:customerId})
        });
        if(!response.ok)throw Error("Owner lookup failed");
        return {root,secret,user:await response.json()};
      })();
      const result=verifyFailedRenewal({
        eventId:event.id,invoiceId,invoiceLive:inv.livemode,invoiceStatus:inv.status,
        invoicePaid:inv.status==="paid",reason:inv.billing_reason,
        collection:inv.collection_method,currency:inv.currency,
        amountDue:inv.amount_due,amountPaid:inv.amount_paid,remaining:inv.amount_remaining,
        customerId,subscriptionId,subscriptionLive:sub.livemode,
        subscriptionStatus:sub.status,
        subscriptionCustomer:typeof sub.customer==="string"?sub.customer:sub.customer.id,
        subscriptionMetadata:sub.metadata,itemPrice:item.price.id,itemProduct:product,
        quantity:item.quantity??0,customerLive:cust.livemode,customerDeleted:false,
        customerMetadata:cust.metadata,
        verifiedUser:typeof client.user==="string"?client.user:null
      });
      if(!result.ok)
        return new Response("Renewal evidence not accepted",{status:503,headers});
      const saved=await fetch(client.root+"/rest/v1/rpc/general_test_record_membership_suppression",{
        method:"POST",cache:"no-store",
        headers:{"apikey":client.secret,"Authorization":"Bearer "+client.secret,
          "Content-Type":"application/json"},
        body:JSON.stringify({p_event_id:event.id,p_user_id:result.userId,
          p_customer_id:result.customerId,p_subscription_id:result.subscriptionId,
          p_source_type:"invoice_payment_failed",p_source_object_id:invoiceId})
      });
      if(!saved.ok)return new Response("Renewal audit not saved",{status:503,headers});
      const outcome=await saved.json();
      if(outcome!=="recorded"&&outcome!=="already_recorded")
        return new Response("Renewal audit result invalid",{status:503,headers});
      // Paid prior term remains eligible; event id is durably deduplicated.
      return new Response("Verified TEST failed renewal recorded",{status:200,headers});
    }catch{return new Response("Renewal audit unavailable",{status:503,headers})}
  }

  // Negative billing lifecycle events must NOT be acknowledged until a
  // separate signed, independently re-verified and durable suppression writer
  // is installed. In particular a paid receipt does not prove a refund,
  // dispute, failed renewal or cancellation has been reconciled.
  // Returning 503 preserves retries; never unlock general or adult content.
  const negativeEventTypes = new Set([
    "charge.refunded", "charge.dispute.created", "charge.dispute.closed",
    "invoice.payment_failed", "checkout.session.async_payment_failed",
    "customer.subscription.deleted", "customer.subscription.updated",
  ]);
  if (negativeEventTypes.has(event.type)) {
    return new Response("Stripe TEST suppression processing pending", {
      status:503,headers:{...headers,"Retry-After":"3600"},
    });
  }

  // Optional READ-ONLY Stripe TEST API diagnostics. Disabled by default.
  // These configured values are server secrets/config, never request fields.
  // This is NOT customer binding, durable receipt or authorization.
  if (decision === "test_billing_event_unprocessed" &&
      event.type === "checkout.session.completed" &&
      Deno.env.get("GENERAL_TEST_STRIPE_API_READONLY_ENABLED") === "true") {
    const configuredCustomer = Deno.env.get("GENERAL_TEST_PASS_CUSTOMER_ID") ?? "";
    const configuredPrice = Deno.env.get("GENERAL_TEST_PASS_PRICE_ID") ?? "";
    const rawSession = event.data?.object as { id?: unknown };
    const sessionId = typeof rawSession?.id === "string" ? rawSession.id : "";
    const stripeReadOnly = new Stripe(key);
    const result = await inspectThreeDayPassCheckout(
      makeStripeTestReadGateway(stripeReadOnly),
      sessionId, configuredCustomer, configuredPrice);
    // Never log any event IDs, customer IDs, payment details or secrets.
    console.info("Stripe TEST API general pass read-only inspection", result.status);
  }

  // Deliberately NOT 200: no event is recorded durably and no customer
  // ownership, price, paid invoice, refunds or disputes are reconciled yet.
  // Stripe must retry rather than silently drop a billing lifecycle event.
  console.info("General billing Stripe TEST transport verified; intake not enabled", decision);
  return new Response("Verified test event; durable ingestion not enabled", {
    status: 503, headers: { ...headers, "Retry-After": "3600" }
  });
});
