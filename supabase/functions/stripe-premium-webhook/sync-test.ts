// TEST-MODE-ONLY Stripe -> private shadow-ledger reconciliation.
// This module cannot write premium_private.memberships or release course content.
// It is gated by STRIPE_SHADOW_SYNC_ENABLED=true and refuses live API keys/events.
// A trusted Stripe Customer<->Supabase user mapping must ALREADY exist in SQL.
// DO NOT deploy as a live Stripe webhook destination.
import type Stripe from "npm:stripe@^22";
import postgres from "npm:postgres@^3.4.5";
import { subscriptionEligibility } from "./reconcile.ts";

type Result = "recorded_without_entitlement" | "duplicate";
const idPattern = /^(?:evt|sub|cus|price)_[A-Za-z0-9]+$/;
const APPROVED_TEST_PRICE_ID = "price_1UjrzR6Y3OnFo1tHqECFKaAc";

export async function syncTestShadowEvent(
  stripe: Stripe,
  event: Stripe.Event,
): Promise<Result> {
  const key = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
  const dsn = Deno.env.get("STRIPE_SHADOW_DB_URL") ?? "";
  const testPrice = Deno.env.get("STRIPE_PREMIUM_TEST_PRICE_ID") ?? "";
  if (Deno.env.get("STRIPE_SHADOW_SYNC_ENABLED") !== "true" ||
      !key.startsWith("sk_test_") || event.livemode ||
      testPrice !== APPROVED_TEST_PRICE_ID) {
    throw new Error("Test shadow reconciliation is disabled");
  }
  // The DB connection is a privileged server-only secret. No browser access.
  const parsed = new URL(dsn);
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:")
    throw new Error("Database connection must be PostgreSQL");
  if (parsed.hostname !== "aws-0-ap-southeast-2.pooler.supabase.com" ||
      parsed.port !== "5432" ||
      decodeURIComponent(parsed.username) !== "vq_stripe_test_worker.trfnodkchvztuomvvtkm" ||
      !parsed.password)
    throw new Error("Unapproved restricted test database connection");
  if (!["customer.subscription.created","customer.subscription.updated",
        "customer.subscription.deleted","customer.subscription.paused",
        "customer.subscription.resumed"].includes(event.type))
    throw new Error("Event type requires separate handling");

  const obj = event.data.object as Stripe.Subscription;
  if (!obj?.id || !idPattern.test(obj.id) || !idPattern.test(event.id))
    throw new Error("Invalid signed event identifiers");

  // Always retrieve CURRENT Stripe state, not the event's historical payload.
  const current = await stripe.subscriptions.retrieve(obj.id, {
    expand: ["items.data.price"],
  });
  const customer = typeof current.customer === "string"
    ? current.customer : current.customer?.id;
  const item = current.items.data.length === 1 ? current.items.data[0] : null;
  if (!customer || !/^cus_[A-Za-z0-9]+$/.test(customer) || !item)
    throw new Error("Invalid current Stripe customer or items");
  const price = item.price;
  if (!price || typeof price === "string" || price.id !== testPrice ||
      price.currency !== "aud" || price.unit_amount !== 999 ||
      price.recurring?.interval !== "month" ||
      price.recurring?.interval_count !== 1 || current.livemode)
    throw new Error("Current Stripe price does not match approved TEST plan");

  // Stripe-only assessment is NOT an entitlement grant. Unpaid/canceled
  // subscription states must also be recorded to support future revocations.
  subscriptionEligibility(
    current as Parameters<typeof subscriptionEligibility>[0],
    false, testPrice, customer, Math.floor(Date.now() / 1000)
  );
  const periodEnd = Number.isSafeInteger(item.current_period_end)
    ? new Date(item.current_period_end * 1000).toISOString() : null;
  const created = new Date(event.created * 1000).toISOString();
  const db = postgres(dsn, {
    max: 1, connect_timeout: 8, idle_timeout: 3,
    prepare: false, ssl: "require",
  });
  try {
    // Existing private SQL function checks that a trusted mapping already
    // exists, validates ownership/mode, and atomically writes the receipt
    // plus the current subscription snapshot (or returns duplicate).
    const rows = await db`
      SELECT premium_private.record_verified_subscription_snapshot(
        ${event.id}::text, ${event.type}::text, ${created}::timestamptz,
        false::boolean, ${customer}::text, ${current.id}::text,
        ${testPrice}::text, ${current.status}::text,
        ${periodEnd}::timestamptz,
        ${Boolean(current.cancel_at_period_end)}::boolean
      ) AS outcome
    `;
    const outcome = rows[0]?.outcome;
    if (outcome !== "duplicate" && outcome !== "recorded_without_entitlement")
      throw new Error("Unexpected database reconciliation result");
    return outcome;
  } finally {
    await db.end({ timeout: 2 });
  }
}
