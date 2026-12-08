// Ordinary membership: authenticated, read-only Stripe TEST catalog diagnostic.
// No Checkout, customer creation, DB write, webhook acknowledgment or entitlement.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import Stripe from "npm:stripe@22.0.0";
import { withSupabase } from "npm:@supabase/server@1";
import catalog from "../../general-test-catalog.json" with { type: "json" };
import { auditInactiveGeneralTestPrice, type CatalogPlan } from "./audit.ts";

const account = "acct_1Ujciy6Y3OnFo1tH";
const site = "https://playviralquiz.com";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = {
  "Cache-Control": "no-store", "Content-Type": "application/json",
  "Access-Control-Allow-Origin": site, "Vary": "Origin",
};
const fail = (reason: string,status=503) => Response.json({
  ready:false, reason, testMode:true, checkoutCreated:false,
  customerCreated:false, paymentCreated:false, entitlementGranted:false,
}, {status,headers});

export default {
  fetch: withSupabase({auth:"user"}, async(req,ctx) => {
    if (req.method !== "POST") return fail("method_not_allowed",405);
    if (req.headers.get("origin") !== site) return fail("origin_not_allowed",403);
    const userId = ctx.userClaims?.id;
    if (typeof userId !== "string" || !uuid.test(userId)) return fail("authentication_required",401);
    const rawLength = Number(req.headers.get("content-length") ?? "0");
    if (!Number.isInteger(rawLength) || rawLength > 2048) return fail("invalid_request",413);
    let action: unknown;
    try {
      const payload = await req.json();
      if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
          Object.keys(payload).length !== 1) return fail("invalid_request",400);
      action = (payload as { action?:unknown }).action;
    } catch { return fail("invalid_request",400); }
    if (action === "connection_check") return Response.json({
      connected:true, authenticated:true, testMode:true,
      catalogAuditEnabled:false, checkoutCreated:false,
      customerCreated:false, paymentCreated:false, entitlementGranted:false,
    },{headers});
    if (action !== "audit_inactive_test_catalog") return fail("unsupported_action",400);

    // No authenticated account can audit by default; only an explicitly
    // selected single server-side test user can request Stripe reads.
    const allowed = Deno.env.get("GENERAL_TEST_ALLOWED_USER_ID") ?? "";
    if (!uuid.test(allowed) || userId.toLowerCase() !== allowed.toLowerCase())
      return fail("not_authorized_for_test_audit",403);
    if (Deno.env.get("GENERAL_TEST_CATALOG_AUDIT_ENABLED") !== "true")
      return fail("audit_disabled",503);
    const secret = Deno.env.get("GENERAL_STRIPE_TEST_SECRET_KEY") ?? "";
    if (!secret.startsWith("sk_test_") || secret.length < 20)
      return fail("test_credential_unavailable");

    // The private catalog is shipped with the function, never fetched from
    // a user-supplied URL. Do not accept plan, price or customer IDs in input.
    if (catalog.stripe_account_id !== account ||
        catalog.status !== "inactive_test_catalog_only" ||
        catalog.mode !== "stripe_test" ||
        catalog.checkout_enabled !== false ||
        catalog.entitlement_enabled !== false ||
        catalog.automatic_tax_enabled !== false ||
        catalog.gst_registered !== false ||
        catalog.plans?.length !== 3)
      return fail("private_catalog_mismatch");

    try {
      const stripe = new Stripe(secret);
      const stripeAccount = await stripe.accounts.retrieve(null);
      if (stripeAccount.id !== account) return fail("stripe_account_mismatch",409);

      const audit = await Promise.all(catalog.plans.map(async(raw) => {
        const item = raw as CatalogPlan;
        const [p,price] = await Promise.all([
          stripe.products.retrieve(item.product_id),
          stripe.prices.retrieve(item.price_id),
        ]);
        return auditInactiveGeneralTestPrice(item, {
          id:p.id, active:p.active, livemode:p.livemode,
          metadata:p.metadata,
        },{
          id:price.id, product:typeof price.product === "string"
            ? price.product : price.product.id,
          active:price.active, livemode:price.livemode,
          currency:price.currency, unit_amount:price.unit_amount,
          type:price.type, tax_behavior:price.tax_behavior ?? "unspecified",
          recurring:price.recurring
            ? {interval:price.recurring.interval,
               interval_count:price.recurring.interval_count}
            : null,
          metadata:price.metadata,
        });
      }));
      const valid = audit.length === 3 && audit.every(row=>row.scopedTestCatalogValid);
      return Response.json({
        ready:valid, catalogValid:valid,
        planResults:audit.map(row=>({planId:row.planId,valid:row.scopedTestCatalogValid,reason:row.reason})),
        testMode:true,checkoutCreated:false,customerCreated:false,
        paymentCreated:false,entitlementGranted:false,
      },{status:valid?200:409,headers});
    } catch {
      // No raw Stripe errors, IDs, metadata or secrets are sent to clients.
      return fail("stripe_test_read_failed",503);
    }
  })
};
