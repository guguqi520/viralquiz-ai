// ViralQuiz Premium Stage49 — ISOLATED Stripe TEST exception Webhook.
// Isolated Sandbox-only receiver. Stage54 signature probe requires exclusive flags.
// This is NOT the existing stripe-premium-webhook (subscription sync).
// It does not issue refunds, change memberships, or release private courses.
// Before deployment, independently review signed-event ownership and runtime
// behavior using a separate Sandbox destination and dedicated signing secret.
import Stripe from "npm:stripe@^22";
import { handleTestExceptionRequest } from "./handler.ts";
import { recordVerifiedTestInvoiceException } from
  "../stripe-premium-webhook/ingest-test-invoice-exception.ts";

const secretKey=Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const signingSecret=Deno.env.get("STRIPE_EXCEPTION_WEBHOOK_SECRET") ?? "";
// Two mutually exclusive modes: signed-transport PROBE (no DB), or normal
// restricted pending-review ingestion. Both true is a misconfiguration and
// FAILS CLOSED. Both false also fails closed. Never allow LIVE keys.
const ingestEnabled=Deno.env.get("STRIPE_EXCEPTION_INGEST_ENABLED")==="true";
const probeEnabled=Deno.env.get("STRIPE_EXCEPTION_SIGNATURE_PROBE_ENABLED")==="true";
const enabled=Deno.env.get("STRIPE_EXCEPTION_RECEIVER_ENABLED")==="true" &&
  Deno.env.get("STRIPE_SHADOW_SYNC_ENABLED")==="true" &&
  (ingestEnabled !== probeEnabled);
const signatureProbeOnly=probeEnabled && !ingestEnabled;
const stripe=secretKey.startsWith("sk_test_") ? new Stripe(secretKey) : null;
const cryptoProvider=Stripe.createSubtleCryptoProvider();

Deno.serve((request: Request):Promise<Response> =>
  handleTestExceptionRequest(request,{
    enabled,
    signatureProbeOnly,
    signingSecretConfigured:signingSecret.startsWith("whsec_"),
    testKeyConfigured:stripe !== null,
    verifySignature:async(raw,header)=>{
      if (!stripe || !signingSecret) throw Error("TEST receiver disabled");
      // Signature authentication is done over the UNCHANGED raw payload.
      return await stripe.webhooks.constructEventAsync(
        raw,header,signingSecret,undefined,cryptoProvider);
    },
    recordVerifiedEvent:async(event)=>{
      if (!stripe) throw Error("TEST receiver disabled");
      return await recordVerifiedTestInvoiceException(
        stripe,event as Stripe.Event);
    },
  })
);
