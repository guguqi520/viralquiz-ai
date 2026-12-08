/**
 * General-only Stripe TEST customer provisioning workflow.
 * Trusted caller must first authenticate the Supabase user server-side.
 * This is a pure orchestrator; not a deployed endpoint, Checkout or access.
 *
 * Durable DB reservation precedes Stripe customer creation. Never retry
 * customer creation when a reservation remains pending: manual recovery.
 */
export interface GeneralTestCustomer {
  id: string;
  livemode: boolean;
  deleted?: boolean;
  metadata: Record<string,string>;
}
export interface CustomerGateway {
  create(
    metadata: Record<string,string>,
    idempotencyKey: string,
    trustedEmail?: string,
  ): Promise<GeneralTestCustomer>;
  retrieve(customerId: string): Promise<GeneralTestCustomer>;
}
export interface BindingRepository {
  reserve(trustedUserId: string, accountId: string):
    Promise<"reserved" | "already_bound" | "requires_review">;
  lookup(trustedUserId: string, accountId: string):
    Promise<string | null>;
  complete(trustedUserId: string, accountId: string, customerId: string):
    Promise<"completed">;
}
export type CustomerSetup =
  | { status: "bound"; customerCreated: boolean; checkoutCreated: false;
      entitlementGranted: false }
  | { status: "manual_review_required" | "blocked"; customerCreated: false;
      checkoutCreated: false; entitlementGranted: false };

const ACCOUNT = "acct_1Ujciy6Y3OnFo1tH";
const USER = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CUSTOMER = /^cus_[A-Za-z0-9]+$/;

function verified(customer: GeneralTestCustomer, userId: string): boolean {
  return CUSTOMER.test(customer?.id ?? "") && customer.livemode === false &&
    customer.deleted !== true &&
    customer.metadata?.viralquiz_user_id === userId &&
    customer.metadata?.viralquiz_scope === "general_audience_only" &&
    customer.metadata?.adult_access === "false" &&
    customer.metadata?.environment === "test";
}

export async function prepareGeneralTestCustomer(
  repository: BindingRepository,
  gateway: CustomerGateway,
  trustedAuthenticatedUserId: string,
  configuredAccountId: string,
  customerSetupEnabled: boolean,
  trustedVerifiedEmail?: string,
): Promise<CustomerSetup> {
  const denied = (status: "blocked" | "manual_review_required"): CustomerSetup =>
    ({ status, customerCreated: false, checkoutCreated: false, entitlementGranted: false });

  if (customerSetupEnabled !== true ||
      !USER.test(trustedAuthenticatedUserId) ||
      configuredAccountId !== ACCOUNT ||
      (trustedVerifiedEmail !== undefined &&
       (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trustedVerifiedEmail) ||
        trustedVerifiedEmail.length > 254))) return denied("blocked");
  try {
    const reservation = await repository.reserve(trustedAuthenticatedUserId, ACCOUNT);
    if (reservation === "already_bound") {
      const boundCustomer = await repository.lookup(trustedAuthenticatedUserId, ACCOUNT);
      if (!boundCustomer || !CUSTOMER.test(boundCustomer))
        return denied("manual_review_required");
      const original = await gateway.retrieve(boundCustomer);
      if (!verified(original, trustedAuthenticatedUserId) ||
          original.id !== boundCustomer)
        return denied("manual_review_required");
      return { status: "bound", customerCreated: false,
        checkoutCreated: false, entitlementGranted: false };
    }
    if (reservation !== "reserved") return denied("manual_review_required");

    // An error here leaves a committed reservation: NEVER create twice.
    const metadata = {
      viralquiz_user_id: trustedAuthenticatedUserId,
      viralquiz_scope: "general_audience_only",
      adult_access: "false", environment: "test",
    };
    const customer = await gateway.create(
      metadata, "viralquiz-general-test-customer-v1-" + trustedAuthenticatedUserId,
      trustedVerifiedEmail);
    if (!verified(customer, trustedAuthenticatedUserId))
      return denied("manual_review_required");
    // Independent read after creation: never trust create response alone.
    const fresh = await gateway.retrieve(customer.id);
    if (!verified(fresh, trustedAuthenticatedUserId) || fresh.id !== customer.id)
      return denied("manual_review_required");
    const result = await repository.complete(
      trustedAuthenticatedUserId, ACCOUNT, customer.id);
    if (result !== "completed") return denied("manual_review_required");
    return { status: "bound", customerCreated: true,
      checkoutCreated: false, entitlementGranted: false };
  } catch {
    // No automatic second create; database's pending reservation remains.
    return denied("manual_review_required");
  }
}
