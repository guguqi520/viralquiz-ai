// ViralQuiz AI: Stripe webhook receiver, verification-only staging version.
// IMPORTANT: Does NOT grant or revoke access, and does NOT activate payments.
// Deploy only after confirming Stripe allows this exact educational offering.
// Supabase Edge Function: configure verify_jwt=false for signed external webhooks.
// Stripe signature is verified against RAW request bytes using async Web Crypto.
// Stripe secrets must be Supabase Edge Function secrets, never public JS or GitHub.
import Stripe from "npm:stripe@^22";
import { classifyVerifiedEvent } from "./reconcile.ts";
import { previewVerifiedTestSubscription } from "./current-state.ts";
import { syncTestShadowEvent } from "./sync-test.ts";

const secretKey = Deno.env.get("STRIPE_SECRET_KEY");
const signingSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
const stripe = secretKey ? new Stripe(secretKey) : null;
const cryptoProvider = Stripe.createSubtleCryptoProvider();

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
  }
  if (!stripe || !signingSecret) {
    return new Response("Payment integration not configured", { status: 503 });
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Invalid signature", { status: 400 });

  // Refuse oversized payloads (and do not echo untrusted or sensitive data).
  const length = Number(request.headers.get("content-length") ?? 0);
  if (!Number.isFinite(length) || length > 262144) {
    return new Response("Payload too large", { status: 413 });
  }
  let raw: string;
  try {
    raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 262144) {
      return new Response("Payload too large", { status: 413 });
    }
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      raw, signature, signingSecret, undefined, cryptoProvider
    );
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  // Verification-only transport probe: acknowledge ONLY a Stripe-signed
  // TEST-mode customer.created event, and ONLY when explicitly enabled.
  // This event does not represent a subscription/payment, so accepting it
  // cannot silently lose a subscription lifecycle event. No DB write.
  // Real subscription events MUST NOT return 200 until recorded reliably.
  if (Deno.env.get("STRIPE_WEBHOOK_VERIFICATION_ONLY") === "true" &&
      Deno.env.get("STRIPE_SHADOW_SYNC_ENABLED") !== "true" &&
      secretKey?.startsWith("sk_test_") && event.livemode === false &&
      event.type === "customer.created" &&
      typeof event.id === "string" &&
      /^evt_[A-Za-z0-9]+$/.test(event.id) &&
      event.data?.object?.object === "customer") {
    console.info("Stripe signed TEST transport probe verified (no billing)");
    return new Response("Verified TEST customer event; no billing processed", {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  }

  // Safe staging only: intentionally does not write to memberships or record
  // sensitive payment details. Live entitlement automation must additionally
  // validate price/product, ownership, Stripe object state, event idempotency,
  // ordering, renewals, cancellation, disputes/refunds and expiration.
  // 503 requests retry and prevents silently accepting payments without grants.
  // Never use this staging endpoint for a live Stripe payment destination.
  const classified = classifyVerifiedEvent(event as Parameters<typeof classifyVerifiedEvent>[0], false);
  // Do not log payloads, IDs or personal data. Preview classification only.
  console.info("Verified Stripe event (staging, no entitlement)", classified.type);
  if (Deno.env.get("PREMIUM_WEBHOOK_DRY_RUN") === "true" &&
      secretKey?.startsWith("sk_test_") && !event.livemode &&
      classified.subscriptionId && classified.type === "subscription_refresh") {
    const object = event.data?.object as { customer?: string | { id?: string } };
    const customer = typeof object?.customer === "string" ? object.customer : object?.customer?.id;
    const testPrice = Deno.env.get("STRIPE_PREMIUM_TEST_PRICE_ID") ?? "";
    if (customer && testPrice) {
      try {
        const result = await previewVerifiedTestSubscription(stripe, classified.subscriptionId, customer, testPrice);
        console.info("Stripe current-state dry run", result.eligibleForFurtherReview ? "VALID_PRICE_ONLY" : "DENIED");
      } catch {
        console.info("Stripe current-state dry run", "UNAVAILABLE");
      }
    }
  }
  // Only explicitly enabled TEST-mode subscription events may write to the
  // shadow ledger. No live Stripe events, grants, age verification or courses.
  if (Deno.env.get("STRIPE_SHADOW_SYNC_ENABLED") === "true" &&
      secretKey?.startsWith("sk_test_") && !event.livemode &&
      classified.type === "subscription_refresh") {
    try {
      const outcome = await syncTestShadowEvent(stripe, event);
      console.info("Stripe TEST shadow ledger", outcome === "duplicate" ? "DUPLICATE" : "RECORDED");
      return new Response("Test shadow ledger received; no access granted", { status: 200 });
    } catch {
      // Stripe retries on non-2xx; do not acknowledge failed verification,
      // missing trusted mapping, database failure or a price mismatch.
      console.info("Stripe TEST shadow ledger", "NOT_RECORDED");
    }
  }
  return new Response("Staging only; entitlement handling not enabled", { status: 503 });
});
