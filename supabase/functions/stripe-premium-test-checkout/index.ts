// ViralQuiz AI — Stripe TEST MODE ONLY subscription Checkout.
// All critical inputs are server-controlled. No paid access is granted here.
// Keep PREMIUM_TEST_CHECKOUT_ENABLED unset until test Stripe account and pricing
// have been configured and the exact content is confirmed acceptable to Stripe.
import Stripe from "npm:stripe@^22";
import { withSupabase } from "npm:@supabase/server@^1";
import { prepareTestCustomer, getVerifiedBoundTestCustomer } from "./test-customer.ts";
import { checkTestCustomerDatabase } from "./database-preflight.ts";
import { mayCreateNewTestSubscription } from "./existing-subscriptions.ts";
import { mayStartTestCheckoutWithSessions } from "./existing-sessions.ts";

const allowedOrigin = "https://playviralquiz.com";
const APPROVED_TEST_PRICE_ID = "price_1UjrzR6Y3OnFo1tHqECFKaAc";
const testPrice = Deno.env.get("STRIPE_PREMIUM_TEST_PRICE_ID") ?? "";
// Price IDs are non-secret. Do not allow an accidental live or different test price.
const key = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const enabled = Deno.env.get("PREMIUM_TEST_CHECKOUT_ENABLED") === "true";

// Remote TEST actions require one server-side allowlisted Supabase Auth UUID.
// No email-based bypass and no client-supplied user ID.
const TEST_USER_UUID = Deno.env.get("STRIPE_TEST_ALLOWED_USER_ID") ?? "";
const AUTH_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isApprovedTestUser = (userId: unknown): boolean =>
  typeof userId === "string" && AUTH_UUID.test(userId) &&
  AUTH_UUID.test(TEST_USER_UUID) &&
  userId.toLowerCase() === TEST_USER_UUID.toLowerCase();


const checkout = withSupabase({ auth: "user" }, async (req, ctx) => {
    const headers = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": allowedOrigin,
      "Vary": "Origin",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    };
    if (req.method !== "POST")
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405, headers: { ...headers, Allow: "POST" }
      });
    if (req.headers.get("origin") !== allowedOrigin)
      return Response.json({ error: "Origin not allowed" }, { status: 403, headers });
    // A signed-in email is not independent age verification.
    if (!ctx.userClaims?.id)
      return Response.json({ error: "Authentication required" }, { status: 401, headers });
    // Read-only connectivity check: never touches Stripe or creates sessions,
    // even if the separate test Checkout flag is enabled later.
    let payload: unknown;
    try { payload = await req.json(); }
    catch { return Response.json({ error: "Invalid request body" }, { status: 400, headers }); }
    if (payload && typeof payload === "object" &&
        !Array.isArray(payload) &&
        (payload as { action?: unknown }).action === "connection_check") {
      return Response.json({
        connection_verified: true,
        authenticated: true,
        checkout_created: false,
        premium_access_granted: false,
        mode: "read_only",
      }, { headers });
    }
    // Independent Stripe TEST-price check. Read-only and available while
    // the checkout feature flag remains OFF. Never creates a customer/session.
    if (payload && typeof payload === "object" && !Array.isArray(payload) &&
        (payload as { action?: unknown }).action === "verify_test_price") {
      if (!key.startsWith("sk_test_") || testPrice !== APPROVED_TEST_PRICE_ID)
        return Response.json({ price_verified: false, reason: "Test Stripe configuration missing" }, { status: 503, headers });
      try {
        const stripeReadOnly = new Stripe(key);
        const price = await stripeReadOnly.prices.retrieve(APPROVED_TEST_PRICE_ID);
        const valid = price.active === true && price.livemode === false &&
          price.currency === "aud" && price.unit_amount === 999 &&
          price.type === "recurring" && price.recurring?.interval === "month" &&
          price.recurring?.interval_count === 1;
        if (!valid)
          return Response.json({ price_verified: false, reason: "Test price configuration differs" }, { status: 409, headers });
        return Response.json({
          price_verified: true, environment: "test", currency: "AUD",
          amount_minor: 999, interval: "month", checkout_created: false,
          premium_access_granted: false, mode: "read_only",
        }, { headers });
      } catch {
        return Response.json({ price_verified: false, reason: "Unable to verify test price" }, { status: 503, headers });
      }
    }
    // Read-only connection and function-presence check. No Stripe API call
    // and no database writes, even if other feature switches are enabled.
    if (payload && typeof payload === "object" && !Array.isArray(payload) &&
        (payload as { action?: unknown }).action === "customer_database_preflight") {
      const ready = await checkTestCustomerDatabase();
      return Response.json({
        database_ready: ready,
        checkout_created: false,
        customer_created: false,
        premium_access_granted: false,
        mode: "read_only",
      }, { status: ready ? 200 : 503, headers });
    }
    // Read-only allowlist eligibility probe using the authenticated JWT.
    // It never calls Stripe, writes the database or enables Checkout.
    if (payload && typeof payload === "object" && !Array.isArray(payload) &&
        (payload as { action?: unknown }).action === "check_test_user_access") {
      const approved = isApprovedTestUser(ctx.userClaims.id);
      return Response.json({
        test_user_allowed: approved,
        checkout_created: false,
        customer_created: false,
        premium_access_granted: false,
        mode: "read_only",
      }, { headers });
    }
    // Authenticated read-only reconciliation of the ALREADY bound TEST
    // customer. Creation switches stay off; never creates a Stripe object.
    if (payload && typeof payload === "object" && !Array.isArray(payload) &&
        (payload as { action?: unknown }).action === "verify_bound_test_customer") {
      if (!isApprovedTestUser(ctx.userClaims.id))
        return Response.json({ error: "Test action unavailable" },
          { status: 403, headers });
      if (!key.startsWith("sk_test_") || testPrice !== APPROVED_TEST_PRICE_ID)
        return Response.json({ error: "TEST configuration invalid" },
          { status: 503, headers });
      try {
        const customerId = await getVerifiedBoundTestCustomer(
          ctx.userClaims.id, new Stripe(key)
        );
        if (!/^cus_[A-Za-z0-9]+$/.test(customerId))
          throw Error("Unexpected TEST Customer");
        return Response.json({
          bound_customer_verified: true,
          test_mode: true,
          customer_created: false,
          checkout_created: false,
          premium_access_granted: false,
          mode: "read_only",
        }, { headers });
      } catch {
        return Response.json({ error: "TEST Customer binding not verified" },
          { status: 503, headers });
      }
    }
    // Explicitly opt-in TEST customer preparation. This creates no Checkout
    // Session and never charges or unlocks content. A missing flag returns 503.
    if (payload && typeof payload === "object" && !Array.isArray(payload) &&
        (payload as { action?: unknown }).action === "prepare_test_customer") {
      if (Deno.env.get("STRIPE_TEST_CUSTOMER_BINDING_ENABLED") !== "true")
        return Response.json({ error: "Test customer binding is not enabled" },
          { status: 503, headers });
      // The feature switch alone never authorizes remote Stripe creation.
      if (!isApprovedTestUser(ctx.userClaims.id))
        return Response.json({ error: "Test action unavailable" },
          { status: 403, headers });
      try {
        const outcome = await prepareTestCustomer(
          ctx.userClaims.id, typeof ctx.userClaims.email === "string"
            ? ctx.userClaims.email : undefined
        );
        return Response.json({
          customer_linked: true, result: outcome, test_mode: true,
          checkout_created: false, premium_access_granted: false,
        }, { headers });
      } catch {
        // Do not return Stripe IDs, email, user IDs or DB connection details.
        return Response.json({ error: "Test customer binding not confirmed" },
          { status: 503, headers });
      }
    }
    // No generic POST or arbitrary JSON can trigger Checkout, even if the
    // feature flag is enabled in a future controlled TEST rollout.
    if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
        (payload as { action?: unknown }).action !== "start_test_checkout")
      return Response.json({ error: "Unsupported action" }, { status: 400, headers });
    if (!enabled)
      return Response.json({ error: "Test checkout is not enabled yet" }, { status: 503, headers });
    if (!isApprovedTestUser(ctx.userClaims.id))
      return Response.json({ error: "Test action unavailable" }, { status: 403, headers });
    if (!key.startsWith("sk_test_") || testPrice !== APPROVED_TEST_PRICE_ID)
      return Response.json({ error: "Stripe test configuration incomplete" }, { status: 503, headers });

    const stripe = new Stripe(key);
    try {
      const price = await stripe.prices.retrieve(testPrice);
      if (!price.active || price.livemode ||
          price.currency !== "aud" || price.unit_amount !== 999 ||
          price.type !== "recurring" || price.recurring?.interval !== "month" ||
          price.recurring?.interval_count !== 1) {
        return Response.json({ error: "Test price does not match A$9.99/month" }, {
          status: 503, headers
        });
      }
      // Binding MUST already exist, and Stripe metadata must match this
      // authenticated user. Never let Checkout create an unbound customer.
      const boundCustomerId = await getVerifiedBoundTestCustomer(
        ctx.userClaims.id, stripe
      );
      // Never start another TEST subscription if this customer already has
      // an active, trialing, unpaid, past-due, incomplete or paused contract.
      // Listing is read-only; a paginated or malformed result fails closed.
      const existing = await stripe.subscriptions.list({
        customer: boundCustomerId,
        status: "all",
        limit: 100,
      });
      if (!mayCreateNewTestSubscription(existing, boundCustomerId)) {
        return Response.json({
          error: "Existing or unverified test subscription; checkout blocked",
          checkout_created: false, premium_access_granted: false,
        }, { status: 409, headers });
      }
      // An open TEST Checkout Session may not have created a Subscription yet.
      // A separate read-only check blocks another session for this Customer.
      // This alone is NOT atomic concurrency protection; keep Checkout OFF
      // until a durable reservation / one-customer lock is independently tested.
      const openSessions = await stripe.checkout.sessions.list({
        customer: boundCustomerId,
        status: "open",
        limit: 100,
      });
      if (!mayStartTestCheckoutWithSessions(openSessions, boundCustomerId)) {
        return Response.json({
          error: "Open or unverified test checkout session already exists",
          checkout_created: false, premium_access_granted: false,
        }, { status: 409, headers });
      }
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        line_items: [{ price: testPrice, quantity: 1 }],
        client_reference_id: ctx.userClaims.id,
        customer: boundCustomerId,
        subscription_data: {
          metadata: { viralquiz_user_id: ctx.userClaims.id, environment: "test" },
        },
        success_url: allowedOrigin + "/premium-test.html?result=success",
        cancel_url: allowedOrigin + "/premium-test.html?result=cancel",
        metadata: { viralquiz_user_id: ctx.userClaims.id, environment: "test" },
        allow_promotion_codes: false,
      }, {
        idempotencyKey: "vq-test-checkout-" + ctx.userClaims.id +
          "-" + Math.floor(Date.now() / 60000),
      });
      if (!session.url || !session.url.startsWith("https://checkout.stripe.com/"))
        throw new Error("Unexpected checkout destination");
      return Response.json({ url: session.url, test_mode: true }, { headers });
    } catch {
      return Response.json({ error: "Unable to create test checkout" }, { status: 502, headers });
    }
  });

// Browser preflight carries no JWT. Handle it before authenticated requests.
export default {
  fetch(req: Request) {
    if (req.method === "OPTIONS") {
      if (req.headers.get("origin") !== allowedOrigin)
        return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: {
        "Access-Control-Allow-Origin": allowedOrigin,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
        "Access-Control-Max-Age": "600", "Vary": "Origin",
      } });
    }
    return checkout(req);
  },
};
