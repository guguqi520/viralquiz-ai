// TEST Checkout preflight: block duplicate unexpired Checkout Sessions.
// Pure validation only; never reads secrets, calls Stripe, or grants access.
type CheckoutSession = {
  id?: unknown;
  customer?: unknown;
  livemode?: unknown;
  mode?: unknown;
  status?: unknown;
};
type CheckoutSessionPage = {
  data?: unknown;
  has_more?: unknown;
};

export function mayStartTestCheckoutWithSessions(
  page: CheckoutSessionPage,
  boundCustomerId: string,
): boolean {
  if (typeof boundCustomerId !== "string" ||
      !/^cus_[A-Za-z0-9]+$/.test(boundCustomerId) ||
      page?.has_more !== false || !Array.isArray(page?.data))
    return false;
  // Endpoint is queried with customer and status=open. A single existing
  // open session is enough to block new Checkout, even if that Session is
  // not from ViralQuiz: do not risk overlapping payment flows.
  // A nonempty untrusted listing must NEVER be interpreted as "no sessions".
  return page.data.length === 0;
}
