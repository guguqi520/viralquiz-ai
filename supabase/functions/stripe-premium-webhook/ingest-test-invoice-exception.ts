// Stage46 — TEST-only verified financial invoice exception ingestion.
// NOT connected to the deployed Webhook; NOT a live billing handler.
// Caller MUST supply an already Stripe-signature-verified event.
// Stripe API is re-fetched rather than trusting historical webhook fields.
// Only the existing trusted, restricted postgres worker can commit a review.
import type Stripe from "npm:stripe@^22";
import postgres from "npm:postgres@^3.4.5";
import { attestTestInvoiceException } from "./invoice-exception-attestation.ts";

const TEST_PRICE = "price_1UjrzR6Y3OnFo1tHqECFKaAc";

export async function recordVerifiedTestInvoiceException(
  stripe: Stripe,
  event: Stripe.Event,
): Promise<"recorded_pending_review" | "duplicate_pending_review"> {
  const key = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
  const dsn = Deno.env.get("STRIPE_SHADOW_DB_URL") ?? "";
  if (Deno.env.get("STRIPE_EXCEPTION_INGEST_ENABLED") !== "true" ||
      Deno.env.get("STRIPE_SHADOW_SYNC_ENABLED") !== "true" ||
      !key.startsWith("sk_test_") || event.livemode ||
      Deno.env.get("STRIPE_PREMIUM_TEST_PRICE_ID") !== TEST_PRICE) {
    throw Error("Financial TEST exception ingestion remains disabled");
  }
  const parsed = new URL(dsn);
  if (!["postgresql:","postgres:"].includes(parsed.protocol) ||
      parsed.hostname !== "aws-0-ap-southeast-2.pooler.supabase.com" ||
      parsed.port !== "5432" ||
      decodeURIComponent(parsed.username) !==
        "vq_stripe_test_worker.trfnodkchvztuomvvtkm" ||
      !parsed.password) {
    throw Error("Invalid restricted TEST database connection");
  }
  // No event-supplied customer is trusted. Retrieve invoice using only the
  // signed object's strict ID, then independently retrieve its subscription.
  const eventObject = event.data?.object as { id?: unknown; object?: unknown };
  if (eventObject?.object !== "invoice" ||
      typeof eventObject.id !== "string" ||
      !/^in_[A-Za-z0-9]+$/.test(eventObject.id)) {
    throw Error("Invalid signed invoice object");
  }
  if (!["invoice.payment_failed","invoice.finalization_failed",
        "invoice.marked_uncollectible","invoice.voided"].includes(event.type)) {
    throw Error("Unreviewed financial exception event");
  }
  const currentInvoice = await stripe.invoices.retrieve(eventObject.id);
  // Stripe API has changed invoice subscription reference location across
  // versions; refuse absent or conflicting references (no guesses).
  const invoiceRecord = currentInvoice as unknown as {
    parent?: { subscription_details?: { subscription?: string | {id:string} } };
    subscription?: string | {id:string};
  };
  const modern = invoiceRecord.parent?.subscription_details?.subscription;
  const legacy = invoiceRecord.subscription;
  const modernId = typeof modern === "string" ? modern : modern?.id;
  const legacyId = typeof legacy === "string" ? legacy : legacy?.id;
  if (modernId && legacyId && modernId !== legacyId) {
    throw Error("Conflicting Stripe invoice subscription references");
  }
  const subscriptionId = modernId ?? legacyId;
  if (!subscriptionId || !/^sub_[A-Za-z0-9]+$/.test(subscriptionId)) {
    throw Error("Cannot prove subscription link for this invoice");
  }
  const currentSubscription = await stripe.subscriptions.retrieve(
    subscriptionId, { expand: ["items.data.price"] }
  );
  const trusted = attestTestInvoiceException(
    event as Parameters<typeof attestTestInvoiceException>[0],
    currentInvoice as Parameters<typeof attestTestInvoiceException>[1],
    currentSubscription as Parameters<typeof attestTestInvoiceException>[2],
    TEST_PRICE
  );
  const created = new Date(trusted.eventCreatedAt * 1000).toISOString();
  const db = postgres(dsn,{
    max:1,connect_timeout:8,idle_timeout:3,prepare:false,ssl:"require",
  });
  try {
    const rows = await db`
      SELECT premium_private.test_record_exception_review(
        ${trusted.eventId}::text,
        ${trusted.eventType}::text,
        ${created}::timestamptz,
        ${trusted.customerId}::text,
        ${trusted.subscriptionId}::text
      ) AS outcome
    `;
    const outcome = rows[0]?.outcome;
    if (outcome !== "recorded_pending_review" &&
        outcome !== "duplicate_pending_review") {
      throw Error("Financial event was not durably queued");
    }
    // "pending_review" is not a resolved payment status or membership grant.
    return outcome;
  } finally {
    await db.end({timeout:2});
  }
}
