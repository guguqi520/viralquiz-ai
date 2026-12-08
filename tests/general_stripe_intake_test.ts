import { classifyVerifiedTestEvent } from "../supabase/functions/general-billing-test-webhook/policy.ts";
function check(value: boolean, label: string) {
  if (!value) throw new Error(label);
}
const testEvent = (type: string, livemode: unknown = false) => ({
  id: "evt_TEST12345678", type, livemode, data: { object: { object: "invoice" } }
});
Deno.test("signed test billing events always remain unprocessed", () => {
  for (const type of [
    "checkout.session.completed", "invoice.paid", "invoice.payment_failed",
    "customer.subscription.updated", "customer.subscription.deleted",
    "charge.refunded", "charge.dispute.created"
  ]) check(classifyVerifiedTestEvent(testEvent(type)) === "test_billing_event_unprocessed", type);
});
Deno.test("live mode is rejected even with apparently valid event", () => {
  check(classifyVerifiedTestEvent(testEvent("invoice.paid", true)) === "reject_live", "live allowed");
});
Deno.test("malformed or incomplete events fail closed", () => {
  for (const malformed of [
    {}, { id: "evt_x", type: "invoice.paid", livemode: false, data: {} },
    { id: "evt_TEST12345678", type: "invoice.paid", livemode: false },
    { id: "evt_TEST12345678", type: "", livemode: false, data: {} }
  ]) check(classifyVerifiedTestEvent(malformed) === "reject_malformed", "malformed allowed");
});
Deno.test("unrecognized signed test events never imply payment", () => {
  check(classifyVerifiedTestEvent(testEvent("customer.created")) ===
    "test_nonbilling_event_unprocessed", "unknown event approved");
});
