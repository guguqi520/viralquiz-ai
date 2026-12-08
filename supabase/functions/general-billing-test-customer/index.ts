// General audience ONLY: authenticated, single-user, Stripe TEST Customer setup.
// Defaults OFF. No Checkout, subscriptions, invoices, payments or course access.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import Stripe from "npm:stripe@22.0.0";
import { withSupabase } from "npm:@supabase/server@1";
import {
  prepareGeneralTestCustomer,
  type BindingRepository,
  type CustomerGateway,
  type GeneralTestCustomer,
} from "../general-billing-test-webhook/general-test-customer.ts";

const site = "https://playviralquiz.com";
const STRIPE_ACCOUNT = "acct_1Ujciy6Y3OnFo1tH";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control":"no-store", "Vary":"Origin",
  "Access-Control-Allow-Origin":site, "Content-Type":"application/json" };
const response = (state:string,status=503) => Response.json({
  status:state, testMode:true, checkoutCreated:false, paymentCreated:false,
  entitlementGranted:false, adultAccess:false,
},{status,headers});

export default {
  fetch: withSupabase({ auth:"user" }, async(req,ctx) => {
    if (req.method !== "POST") return response("method_not_allowed",405);
    if (req.headers.get("origin") !== site) return response("invalid_origin",403);
    const userId = ctx.userClaims?.id;
    if (typeof userId !== "string" || !UUID.test(userId))
      return response("authentication_required",401);
    const length = Number(req.headers.get("content-length") ?? "0");
    if (!Number.isInteger(length) || length > 1024) return response("invalid_body",413);
    let action:string;
    try {
      const payload = await req.json();
      if (!payload || Array.isArray(payload) || typeof payload !== "object" ||
          Object.keys(payload).length !== 1 ||
          typeof payload.action !== "string") return response("invalid_body",400);
      action = payload.action;
    } catch { return response("invalid_body",400); }

    if (action === "connection_check") return response("connected_no_actions",200);
    if (action !== "prepare_test_customer") return response("unsupported_action",400);
    if (Deno.env.get("GENERAL_TEST_CUSTOMER_CREATE_ENABLED") !== "true")
      return response("customer_creation_disabled");

    // JWT user must match one explicit server-configured testing user.
    // Never accept a UUID, Stripe ID, email or role from request body.
    const allowed = Deno.env.get("GENERAL_TEST_ALLOWED_USER_ID") ?? "";
    if (!UUID.test(allowed) || userId.toLowerCase() !== allowed.toLowerCase())
      return response("not_allowlisted",403);
    const key = Deno.env.get("GENERAL_STRIPE_TEST_SECRET_KEY") ?? "";
    if (!key.startsWith("sk_test_") || key.length < 20)
      return response("invalid_test_credentials");

    // Independent Stripe API validation before touching DB or creating Customer.
    const stripe = new Stripe(key);
    try {
      const currentAccount = await stripe.accounts.retrieve(null);
      if (currentAccount.id !== STRIPE_ACCOUNT)
        return response("wrong_test_account",409);
    } catch { return response("stripe_account_unavailable"); }

    // Service-role key remains inside the Supabase Edge runtime, never
    // exposed in the response, JavaScript client, logs or GitHub.
    const admin = ctx.supabaseAdmin;
    if (!admin) return response("restricted_worker_unavailable");
    const repo:BindingRepository = {
      async reserve(trustedUserId,accountId) {
        if (trustedUserId !== userId || accountId !== STRIPE_ACCOUNT)
          throw new Error("Untrusted reservation");
        const { data,error }=await admin.rpc("general_test_customer_reserve",
          {p_user_id:trustedUserId});
        if (error || !["reserved","already_bound","requires_review"].includes(data))
          throw new Error("Restricted reservation failed");
        return data as "reserved"|"already_bound"|"requires_review";
      },
      async lookup(trustedUserId,accountId) {
        if (trustedUserId !== userId || accountId !== STRIPE_ACCOUNT)
          throw new Error("Untrusted lookup");
        const {data,error}=await admin.rpc("general_test_customer_lookup",
          {p_user_id:trustedUserId});
        if (error || (data !== null && (typeof data !== "string" ||
            !/^cus_[A-Za-z0-9]+$/.test(data))))
          throw new Error("Restricted lookup failed");
        return data as string|null;
      },
      async complete(trustedUserId,accountId,customerId) {
        if (trustedUserId !== userId || accountId !== STRIPE_ACCOUNT ||
            !/^cus_[A-Za-z0-9]+$/.test(customerId))
          throw new Error("Untrusted customer completion");
        const {data,error}=await admin.rpc("general_test_customer_complete",
          {p_user_id:trustedUserId,p_customer_id:customerId});
        if (error || data !== "completed")
          throw new Error("Restricted completion failed");
        return "completed" as const;
      },
    };
    const gateway:CustomerGateway = {
      async create(metadata,idempotencyKey):Promise<GeneralTestCustomer> {
        // No email or other customer PII supplied from browser.
        const c=await stripe.customers.create({metadata},{idempotencyKey});
        return {id:c.id,livemode:c.livemode,metadata:c.metadata};
      },
      async retrieve(customerId):Promise<GeneralTestCustomer> {
        const c=await stripe.customers.retrieve(customerId);
        if (c.deleted) return {id:c.id,deleted:true,livemode:true,metadata:{}};
        return {id:c.id,livemode:c.livemode,deleted:false,metadata:c.metadata};
      },
    };

    const outcome=await prepareGeneralTestCustomer(
      repo,gateway,userId,STRIPE_ACCOUNT,true);
    if (outcome.status !== "bound") return response(outcome.status,409);
    // No Stripe IDs, emails, access grants or transaction details returned.
    return Response.json({status:"test_customer_bound",
      createdTestCustomer:outcome.customerCreated,
      testMode:true,checkoutCreated:false,paymentCreated:false,
      entitlementGranted:false,adultAccess:false,
    },{status:200,headers});
  })
};
