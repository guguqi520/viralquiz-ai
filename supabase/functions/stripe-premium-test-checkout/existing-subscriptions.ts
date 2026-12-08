// TEST-only pre-Checkout guard. Pure logic: does not call Stripe or make charges.
// Fail closed if Stripe listing is incomplete or existing billing isn't terminal.
export type ExistingTestSubscription = {
  id?: unknown;
  livemode?: unknown;
  customer?: unknown;
  status?: unknown;
};
export type ExistingTestSubscriptionsPage = {
  data?: unknown;
  has_more?: unknown;
};

export function mayCreateNewTestSubscription(
  page: ExistingTestSubscriptionsPage,
  boundCustomerId: string,
): boolean {
  if (!/^cus_[A-Za-z0-9]+$/.test(boundCustomerId) ||
      page?.has_more !== false || !Array.isArray(page?.data))
    return false;
  // Completed historical TEST subscriptions are not ongoing contracts.
  // All other states can still involve an unpaid invoice, pending payment,
  // trial or paused billing. Do not create another Checkout in that case.
  for (const record of page.data as ExistingTestSubscription[]) {
    if (!record || typeof record !== "object" ||
        typeof record.id !== "string" ||
        !/^sub_[A-Za-z0-9]+$/.test(record.id) ||
        record.livemode !== false ||
        record.customer !== boundCustomerId ||
        !["canceled", "incomplete_expired"].includes(String(record.status)))
      return false;
  }
  return true;
}
