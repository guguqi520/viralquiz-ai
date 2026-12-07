// ViralQuiz Premium: authenticated Stripe TEST customer binding, disabled by default.
// This is NOT Checkout. Creating a Stripe Customer never charges a card or
// grants course access. The only caller is the signed-in, server-validated
// request handler; never accept a user ID, customer ID or mode from the browser.
import Stripe from "npm:stripe@^22";
import postgres from "npm:postgres@^3.4.5";

const EXPECTED_PRICE = "price_1UjrzR6Y3OnFo1tHqECFKaAc";
const SYDNEY_POOLER = "aws-0-ap-southeast-2.pooler.supabase.com";
const USER_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function prepareTestCustomer(
  trustedUserId: string, trustedVerifiedEmail: string | undefined
): Promise<"created" | "already_bound"> {
  const key = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
  const priceId = Deno.env.get("STRIPE_PREMIUM_TEST_PRICE_ID") ?? "";
  const dsn = Deno.env.get("STRIPE_SHADOW_DB_URL") ?? "";
  if (Deno.env.get("STRIPE_TEST_CUSTOMER_BINDING_ENABLED") !== "true")
    throw new Error("Test customer binding disabled");
  if (!key.startsWith("sk_test_") || priceId !== EXPECTED_PRICE ||
      !USER_PATTERN.test(trustedUserId))
    throw new Error("Invalid TEST configuration or authenticated user");

  // Dedicated, private Sydney connection only. Never reuse a live/test
  // environment interchangeably or expose database credentials to the UI.
  let url: URL;
  try { url = new URL(dsn); }
  catch { throw new Error("Private database connection not configured"); }
  if (!["postgresql:", "postgres:"].includes(url.protocol) ||
      url.hostname !== SYDNEY_POOLER || url.port !== "5432" ||
      url.username !== "postgres.trfnodkchvztuomvvtkm" || !url.password)
    throw new Error("Unexpected private database destination");

  const stripe = new Stripe(key);
  const price = await stripe.prices.retrieve(priceId);
  if (!price.active || price.livemode ||
      price.currency !== "aud" || price.unit_amount !== 999 ||
      price.type !== "recurring" || price.recurring?.interval !== "month" ||
      price.recurring.interval_count !== 1)
    throw new Error("Unexpected TEST subscription price");

  const sql = postgres(dsn, {
    max: 1, ssl: "require", connect_timeout: 8,
    idle_timeout: 3, prepare: false,
  });
  try {
    return await sql.begin(async tx => {
      // Serialize simultaneous preparation for one existing Auth user.
      // This is transaction-scoped, so it cannot persist as an orphaned lock.
      await tx`SELECT pg_advisory_xact_lock(hashtext(${trustedUserId}::text), 21890)`;
      const rows = await tx`
        SELECT stripe_customer_id, livemode
        FROM premium_private.stripe_customers
        WHERE user_id=${trustedUserId}::uuid FOR UPDATE
      `;
      if (rows.length) {
        if (rows[0].livemode !== false)
          throw new Error("User is already linked in a different Stripe environment");
        const existing = await stripe.customers.retrieve(rows[0].stripe_customer_id);
        if ("deleted" in existing && existing.deleted)
          throw new Error("Stripe customer no longer exists");
        if (existing.livemode !== false ||
            existing.metadata?.viralquiz_user_id !== trustedUserId)
          throw new Error("Existing Stripe customer mapping mismatch");
        return "already_bound" as const;
      }

      // Deterministic Stripe idempotency key reduces orphan customers after
      // transport errors. Stripe's own retention window is limited; a later
      // manual reconciliation is still needed if DB insertion fails.
      const customer = await stripe.customers.create({
        ...(trustedVerifiedEmail ? { email: trustedVerifiedEmail } : {}),
        metadata: { viralquiz_user_id: trustedUserId, environment: "test" },
      }, { idempotencyKey: "viralquiz-test-customer-" + trustedUserId });
      if (customer.livemode !== false || customer.deleted ||
          customer.metadata?.viralquiz_user_id !== trustedUserId)
        throw new Error("Created Stripe customer failed validation");

      // The already-installed private function checks that the Supabase Auth
      // user exists, the release is OFF, and the mapping cannot be reassigned.
      const result = await tx`
        SELECT premium_private.bind_verified_stripe_customer(
          ${trustedUserId}::uuid, ${customer.id}::text, false::boolean
        ) AS outcome
      `;
      if (result[0]?.outcome !== "bound_without_membership")
        throw new Error("Trusted customer bind was not recorded");
      return "created" as const;
    });
  } finally {
    await sql.end({ timeout: 2 });
  }
}
