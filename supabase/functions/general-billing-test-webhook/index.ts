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

const cryptoProvider = Stripe.createSubtleCryptoProvider();
const maxBytes = 262144;

Deno.serve(async (req: Request) => {
  const headers = { "Cache-Control": "no-store", "Content-Type": "text/plain" };
  if (req.method !== "POST")
    return new Response("Method not allowed", { status: 405, headers: { ...headers, Allow: "POST" } });

  // Fail closed by default: not a payments endpoint and not a production webhook.
  if (Deno.env.get("GENERAL_TEST_WEBHOOK_DIAGNOSTICS_ENABLED") !== "true" &&
      Deno.env.get("GENERAL_TEST_PAID_PASS_INGEST_ENABLED") !== "true" &&
      Deno.env.get("GENERAL_TEST_RECURRING_INVOICES_INGEST_ENABLED") !== "true" &&
      Deno.env.get("GENERAL_TEST_NEGATIVE_PASS_INGEST_ENABLED") !== "true" &&
      Deno.env.get("GENERAL_TEST_CANCELLATION_INGEST_ENABLED") !== "true")
    return new Response("Test intake disabled", { status: 503, headers });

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

  // Optional trusted TEST 3-day paid-pass receipt intake. Default OFF.
  // Never operate on 18+, general subscriptions, refunds or live payments.
  // The Stripe event is signed above; payment and ownership facts are
  // retrieved again from Stripe TEST API before attempting a private write.
  if (Deno.env.get("GENERAL_TEST_PAID_PASS_INGEST_ENABLED") === "true" &&
      decision === "test_billing_event_unprocessed" &&
      event.type === "checkout.session.completed") {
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
