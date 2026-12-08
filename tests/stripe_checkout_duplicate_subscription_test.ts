// Fully offline TEST Checkout duplication guard test. No Stripe API calls.
import { mayCreateNewTestSubscription } from
  "../supabase/functions/stripe-premium-test-checkout/existing-subscriptions.ts";

const customer = "cus_TestCustomer001";
const record = (status: string) => ({
  id: "sub_TestSubscription001",
  livemode: false,
  customer,
  status,
});
const page = (data: unknown[], has_more: unknown = false) => ({ data, has_more });
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("empty TEST subscription history permits later controlled Checkout", () => {
  check(mayCreateNewTestSubscription(page([]), customer), "empty history blocked");
});

Deno.test("historically canceled or expired-incomplete subscriptions do not block", () => {
  check(mayCreateNewTestSubscription(page([
    record("canceled"), record("incomplete_expired"),
  ]), customer), "terminal TEST history blocked");
});

Deno.test("all ongoing, unpaid, paused and incomplete subscription statuses block", () => {
  for (const status of [
    "active", "trialing", "past_due", "unpaid", "incomplete", "paused",
    "unknown", "",
  ]) {
    check(!mayCreateNewTestSubscription(page([record(status)]), customer),
      "Nonterminal status permitted: " + status);
  }
});

Deno.test("mixed terminal and ongoing status never permits duplicate", () => {
  check(!mayCreateNewTestSubscription(page([
    record("canceled"), record("active"),
  ]), customer), "active contract hidden by canceled history");
});

Deno.test("pagination, missing fields, cross-account and live objects all block", () => {
  const cases = [
    page([record("canceled")], true),
    { has_more: false },
    { data: [], has_more: undefined },
    page([{}]),
    page([{ ...record("canceled"), customer: "cus_SomeoneElse" }]),
    page([{ ...record("canceled"), livemode: true }]),
    page([{ ...record("canceled"), id: "invalid_subscription" }]),
    page([null]),
  ];
  for (const value of cases)
    check(!mayCreateNewTestSubscription(value, customer),
      "Untrusted Stripe subscription listing accepted");
  check(!mayCreateNewTestSubscription(page([]), "invalid-customer"),
    "Unbound customer allowed");
});
