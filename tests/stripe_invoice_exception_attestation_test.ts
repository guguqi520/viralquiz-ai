// Stage46 pure invoice ownership gate regression. No network, database or Stripe keys.
import { attestTestInvoiceException } from
  "../supabase/functions/stripe-premium-webhook/invoice-exception-attestation.ts";

const price = "price_Stage46Synthetic";
const customer = "cus_Stage46Synthetic";
const sub = "sub_Stage46Synthetic";
const invoiceId = "in_Stage46Synthetic";
const eventId = "evt_Stage46Synthetic";
const now = 1790000000;
function event(type = "invoice.payment_failed") {
  return { id: eventId, type, created: now, livemode: false,
    data: { object: { id: invoiceId, object: "invoice" } } };
}
function invoice() {
  return { id: invoiceId, livemode: false, billing_reason: "subscription_cycle", customer,
    parent: { subscription_details: { subscription: sub } } };
}
function subscription() {
  return { id: sub, livemode: false, customer, items: { data: [{
    price: { id: price, currency: "aud", unit_amount: 999,
      recurring: { interval: "month", interval_count: 1 } },
  }] } };
}
function check(ok: unknown, msg: string): asserts ok { if (!ok) throw Error(msg); }
function reject(action: () => unknown, msg: string) {
  let failed = false;
  try { action(); } catch { failed = true; }
  check(failed, msg);
}
Deno.test("fresh TEST invoice and subscription identity yields review ONLY", () => {
  for (const type of ["invoice.payment_failed","invoice.finalization_failed",
    "invoice.marked_uncollectible","invoice.voided"]) {
    const result = attestTestInvoiceException(event(type),invoice(),subscription(),price);
    check(result.eventId === eventId && result.eventType === type, "event lost");
    check(result.customerId === customer && result.subscriptionId === sub,
      "ownership lost");
    check(result.pendingReviewOnly === true, "unexpected entitlement verdict");
  }
});
Deno.test("reject live event, unrelated kind, forged signed invoice shape", () => {
  reject(() => attestTestInvoiceException({...event(), livemode:true},
    invoice(),subscription(),price),"accepted live");
  reject(() => attestTestInvoiceException(event("charge.refunded"),
    invoice(),subscription(),price),"accepted refund without charge trace");
  reject(() => attestTestInvoiceException({...event(),data:{object:{id:invoiceId,object:"charge"}}},
    invoice(),subscription(),price),"accepted charge masquerading as invoice");
  reject(() => attestTestInvoiceException({...event(),created:0},
    invoice(),subscription(),price),"accepted invalid timestamp");
});
Deno.test("deny mismatched and live fresh invoice/customer/subscription", () => {
  reject(() => attestTestInvoiceException(event(),
    {...invoice(),id:"in_Other"},subscription(),price),"invoice ID mismatch");
  reject(() => attestTestInvoiceException(event(),
    {...invoice(),livemode:true},subscription(),price),"live invoice");
  reject(() => attestTestInvoiceException(event(),
    {...invoice(),customer:"cus_Other"},subscription(),price),"wrong customer");
  reject(() => attestTestInvoiceException(event(),
    {...invoice(),parent:{subscription_details:{subscription:"sub_Other"}}},
    subscription(),price),"wrong subscription");
  reject(() => attestTestInvoiceException(event(),invoice(),
    {...subscription(),livemode:true},price),"live subscription");
  reject(() => attestTestInvoiceException(event(),invoice(),
    {...subscription(),customer:"cus_Other"},price),"subscription customer mismatch");
});
Deno.test("deny altered price, wrong billing interval/currency and more items", () => {
  const snapshots=[
    { id:"price_Other" }, { currency:"usd" },{ unit_amount:1000 },
    { recurring:{interval:"year",interval_count:1} },
    { recurring:{interval:"month",interval_count:2} },
  ];
  for (const delta of snapshots) {
    const s=subscription();
    s.items.data[0].price={...s.items.data[0].price,...delta};
    reject(() => attestTestInvoiceException(event(),invoice(),s,price),
      "accepted mismatched price");
  }
  const s=subscription();
  s.items.data.push(structuredClone(s.items.data[0]));
  reject(() => attestTestInvoiceException(event(),invoice(),s,price),
    "accepted multiple items");
});
Deno.test("reject unrelated or missing billing reason even if subscription ID matches", () => {
  for (const billing_reason of ["manual", "automatic_pending_invoice_item_invoice", "", null]) {
    reject(() => attestTestInvoiceException(
      event(), {...invoice(), billing_reason}, subscription(), price
    ), "unrelated invoice billing reason accepted");
  }
  for (const billing_reason of ["subscription_create", "subscription_update",
      "subscription_threshold", "subscription_cycle"]) {
    check(attestTestInvoiceException(
      event(), {...invoice(), billing_reason}, subscription(), price
    ).pendingReviewOnly, "valid subscription billing reason rejected");
  }
});
Deno.test("legacy subscription pointer supported, conflicting pointers denied", () => {
  const original=invoice();
  const legacy={id:original.id,livemode:false,billing_reason:"subscription_cycle",customer,subscription:sub};
  check(attestTestInvoiceException(event(),legacy,subscription(),price)
    .pendingReviewOnly,"legacy pointer denied");
  const conflicting={...original,subscription:"sub_Other"};
  reject(()=>attestTestInvoiceException(event(),conflicting,subscription(),price),
    "conflicting pointers accepted");
});
