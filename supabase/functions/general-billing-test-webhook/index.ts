// General billing Stripe TEST signature-verification staging function.
// NO DB writes, no member access, no Stripe charges, no acknowledgements of
// billing events until a separate durable verified-customer ingestion exists.
// Deploy only with verify_jwt=false AND an isolated Stripe TEST destination.
import Stripe from "npm:stripe@22.0.0";
import { classifyVerifiedTestEvent } from "./policy.ts";

const cryptoProvider = Stripe.createSubtleCryptoProvider();
const maxBytes = 262144;

Deno.serve(async (req: Request) => {
  const headers = { "Cache-Control": "no-store", "Content-Type": "text/plain" };
  if (req.method !== "POST")
    return new Response("Method not allowed", { status: 405, headers: { ...headers, Allow: "POST" } });

  // Fail closed by default: not a payments endpoint and not a production webhook.
  if (Deno.env.get("GENERAL_TEST_WEBHOOK_DIAGNOSTICS_ENABLED") !== "true")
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

  // Deliberately NOT 200: no event is recorded durably and no customer
  // ownership, price, paid invoice, refunds or disputes are reconciled yet.
  // Stripe must retry rather than silently drop a billing lifecycle event.
  console.info("General billing Stripe TEST transport verified; intake not enabled", decision);
  return new Response("Verified test event; durable ingestion not enabled", {
    status: 503, headers: { ...headers, "Retry-After": "3600" }
  });
});
