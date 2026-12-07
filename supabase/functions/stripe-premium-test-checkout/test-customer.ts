// ViralQuiz Premium: authenticated Stripe TEST customer binding, disabled by default.
// This is NOT Checkout. Creating a Stripe Customer never charges a card or
// grants course access. The only caller is the signed-in, server-validated
// request handler; never accept a user ID, customer ID or mode from the browser.
import Stripe from "npm:stripe@^22";
import postgres from "npm:postgres@^3.4.5";

const EXPECTED_PRICE = "price_1UjrzR6Y3OnFo1tHqECFKaAc";
const SYDNEY_POOLER = "aws-0-ap-southeast-2.pooler.supabase.com";
const WORKER_USER = "vq_stripe_test_worker.trfnodkchvztuomvvtkm";
const USER_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Read-only lookup for future TEST Checkout: must reuse a previously
// verified Customer. Never create a new Customer from a checkout request.
export async function getVerifiedBoundTestCustomer(
  trustedUserId: string, stripe: Stripe,
): Promise<string> {
  // This routine is read-only and must work with Customer creation OFF.
  // Caller separately verifies JWT, the one-user allowlist, and the
  // TEST Stripe key. Checkout creation has its OWN independent flag.
  if (!USER_PATTERN.test(trustedUserId))
    throw new Error("Invalid authenticated user for TEST customer lookup");
  const dsn = Deno.env.get("STRIPE_SHADOW_DB_URL") ?? "";
  let url: URL;
  try { url = new URL(dsn); } catch { throw new Error("No DB connection"); }
  if (!["postgresql:","postgres:"].includes(url.protocol) ||
      url.hostname !== SYDNEY_POOLER || url.port !== "5432" ||
      decodeURIComponent(url.username) !== WORKER_USER || !url.password)
    throw new Error("Unapproved DB connection");
  const sql = postgres(dsn, { max:1, ssl:"require", connect_timeout:8, prepare:false });
  let boundId: unknown;
  try {
    const rows = await sql`
      SELECT premium_private.test_customer_lookup(${trustedUserId}::uuid)
        AS lookup
    `;
    boundId = rows[0]?.lookup?.customer_id;
  } finally { await sql.end({timeout:2}); }
  if (typeof boundId !== "string" || !/^cus_[A-Za-z0-9]+$/.test(boundId))
    throw new Error("TEST Customer is not yet bound");
  const customer = await stripe.customers.retrieve(boundId);
  if (customer.deleted || customer.livemode !== false ||
      customer.metadata?.viralquiz_user_id !== trustedUserId ||
      customer.metadata?.environment !== "test")
    throw new Error("Bound TEST customer failed Stripe verification");
  return boundId;
}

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
      decodeURIComponent(url.username) !== WORKER_USER || !url.password)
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
    // Step 1: an existing mapping is immutable and MUST be verified
    // against Stripe before it can be considered reusable.
    const mapped = await sql`
      SELECT premium_private.test_customer_lookup(${trustedUserId}::uuid)
        AS lookup
    `;
    const existingId = mapped[0]?.lookup?.customer_id;
    if (existingId) {
      if (typeof existingId !== "string" ||
          !/^cus_[A-Za-z0-9]+$/.test(existingId))
        throw new Error("Invalid existing TEST customer mapping");
      const existing = await stripe.customers.retrieve(existingId);
      if ("deleted" in existing && existing.deleted)
        throw new Error("Stripe customer no longer exists");
      if (existing.livemode !== false ||
          existing.metadata?.viralquiz_user_id !== trustedUserId)
        throw new Error("Existing Stripe customer mapping mismatch");
      return "already_bound" as const;
    }

    // Step 2: durable reservation is committed BEFORE calling Stripe.
    // Concurrent requests and retry-after-failure are blocked by the
    // unique DB constraint. Even if Stripe's idempotency period expires,
    // there is no automatic second Customer create for this user.
    const reservation = await sql`
      SELECT premium_private.test_reserve_customer_creation(
        ${trustedUserId}::uuid
      ) AS outcome
    `;
    if (reservation[0]?.outcome !== "reserved")
      throw new Error("Customer creation requires manual reconciliation");

    // Step 3: one TEST Stripe create attempt. Errors leave the reservation
    // pending and MUST be investigated by an operator before retry.
    const customer = await stripe.customers.create({
      ...(trustedVerifiedEmail ? { email: trustedVerifiedEmail } : {}),
      metadata: { viralquiz_user_id: trustedUserId, environment: "test" },
    }, { idempotencyKey: "viralquiz-test-customer-" + trustedUserId });
    if (customer.livemode !== false ||
        customer.metadata?.viralquiz_user_id !== trustedUserId)
      throw new Error("Created Stripe customer failed validation");

    // Step 4: binding + reservation completion share a single private
    // database transaction; any failure rolls both DB changes back.
    // The original durable 'pending' reservation is kept for manual
    // recovery, preventing creation of an orphaned duplicate Customer.
    await sql.begin(async tx => {
      const bound = await tx`
        SELECT premium_private.test_bind_customer(
          ${trustedUserId}::uuid,${customer.id}::text
        ) AS outcome
      `;
      if (bound[0]?.outcome !== "bound_without_membership")
        throw new Error("Trusted customer bind was not recorded");
      const completed = await tx`
        SELECT premium_private.test_complete_customer_creation(
          ${trustedUserId}::uuid,${customer.id}::text
        ) AS outcome
      `;
      if (completed[0]?.outcome !== "completed")
        throw new Error("Customer reservation completion failed");
    });
    return "created" as const;
  } finally {
    await sql.end({ timeout: 2 });
  }
}
