// ViralQuiz Premium production Checkout preflight — READ ONLY, fail closed.
// This function never creates a Stripe customer, Checkout Session or payment.
// It verifies the Supabase session with Auth directly and reports setup state.
// A live Checkout function must be implemented separately after payment
// compliance, age assurance, entitlement webhooks, and lifecycle tests.
const SITE_ORIGIN = "https://playviralquiz.com";
const SUPABASE_ORIGIN = "https://trfnodkchvztuomvvtkm.supabase.co";
const PLAN_PRICE_ID = "price_1Ujr3R6Y3OnFo1tHArDBJBKA"; // Owner-reported LIVE price; not authenticated with Stripe.
const HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store, private",
  "Access-Control-Allow-Origin": SITE_ORIGIN,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Vary": "Origin",
};
const send = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: HEADERS });

Deno.serve(async (request: Request) => {
  if (request.headers.get("origin") !== SITE_ORIGIN) {
    return new Response(null, { status: 403 });
  }
  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers: HEADERS });
  if (request.method !== "POST") return send({ error: "Method not allowed" }, 405);

  const authHeader = request.headers.get("authorization") ?? "";
  const match = /^Bearer ([A-Za-z0-9_.-]+)$/.exec(authHeader);
  if (!match || match[1].length > 8192) return send({ error: "Sign in required" }, 401);

  // The project's publishable key can be present as an environment setting.
  // Never place service-role, Stripe or DB secrets in browser code.
  const publishable = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ??
    Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  if (!publishable) return send({ error: "Authentication configuration unavailable" }, 503);
  let userResponse: Response;
  try {
    const ctl = new AbortController();
    const timeout = setTimeout(() => ctl.abort(), 8000);
    try {
      userResponse = await fetch(SUPABASE_ORIGIN + "/auth/v1/user", {
        headers: { "apikey": publishable, "authorization": authHeader },
        signal: ctl.signal, cache: "no-store",
      });
    } finally { clearTimeout(timeout); }
  } catch {
    return send({ error: "Authentication service unavailable" }, 503);
  }
  if (!userResponse.ok) {
    return send({ error: "Session invalid or expired" }, 401);
  }
  const user = await userResponse.json().catch(() => null);
  if (typeof user?.id !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(user.id)) {
    return send({ error: "Unable to verify account" }, 401);
  }

  // Deliberately no live Stripe key, no checkout session, no customer mapping,
  // and no access-granting response. Cannot be enabled by client parameters.
  return send({
    authenticated: true,
    checkout_enabled: false,
    subscription: {
      name: "ViralQuiz Premium",
      currency: "AUD",
      amount_minor: 999,
      interval: "month",
      price_id: PLAN_PRICE_ID,
      price_verified_with_stripe: false,
    },
    blocking_requirements: [
      "live_stripe_price_verification",
      "approved_product_and_age_assurance",
      "checkout_customer_binding",
      "signed_webhook_entitlement_reconciliation",
      "refund_and_cancellation_tests",
      "clinical_content_review",
    ],
    message: "Checkout is not available. No payment was created.",
  });
});
