// Stage 48: fully offline synthetic signed-event -> fresh Stripe-data ->
// restricted ledger simulation. NO real Stripe keys, Stripe SDK, API,
// Supabase connection, payments, or membership writes.
// Test-only HMAC fixture verifier does NOT replace Stripe SDK verification.
import {
  exerciseOfflineInvoiceException,
  type OfflineInvoiceDeps,
} from "../supabase/functions/stripe-premium-webhook/offline-invoice-exception-flow.ts";

const secret = "whsec_SyntheticFixturesOnlyNeverDeploy";
const price = "price_SyntheticStage48";
const customer = "cus_SyntheticStage48";
const sub = "sub_SyntheticStage48";
const invoiceId = "in_SyntheticStage48";
const eventId = "evt_SyntheticStage48";
const ts = 1790000100;
const toHex = (arr: ArrayBuffer) =>
  [...new Uint8Array(arr)].map(b => b.toString(16).padStart(2,"0")).join("");
async function hmac(text: string) {
  const key=await crypto.subtle.importKey(
    "raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},
    false,["sign"]);
  return toHex(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(text)));
}
async function signature(raw: string, t=ts) {
  return `t=${t},v1=${await hmac(t+"."+raw)}`;
}
async function fixtureVerifier(raw: string, sig: string) {
  const m=/^t=(\d+),v1=([a-f0-9]{64})$/.exec(sig);
  if (!m || Number(m[1])!==ts ||
      (await signature(raw,Number(m[1])))!==sig)
    throw Error("Invalid TEST fixture HMAC");
  return JSON.parse(raw);
}
function rawEvent(type="invoice.payment_failed") {
  return JSON.stringify({id:eventId,type,created:ts,livemode:false,
    data:{object:{id:invoiceId,object:"invoice",customer:"cus_ForgedNeverTrusted"}}});
}
function makeDeps() {
  const stored = new Map<string, string>();
  const counters={invoices:0,subscriptions:0,persists:0};
  const deps: OfflineInvoiceDeps={
    verifySignedPayload: fixtureVerifier,
    approvedTestPrice: price,
    getFreshInvoice: async id => {
      counters.invoices++;
      if (id!==invoiceId) throw Error("Invoice unavailable");
      return {id:invoiceId,livemode:false,billing_reason:"subscription_cycle",customer,
        parent:{subscription_details:{subscription:sub}}};
    },
    getFreshSubscription: async id => {
      counters.subscriptions++;
      if(id!==sub) throw Error("Subscription unavailable");
      return {id:sub,livemode:false,customer,items:{data:[{price:{
        id:price,currency:"aud",unit_amount:999,
        recurring:{interval:"month",interval_count:1},
      }}]}};
    },
    recordPendingReview: async candidate => {
      counters.persists++;
      if(candidate.customerId!==customer || candidate.subscriptionId!==sub ||
         !candidate.pendingReviewOnly) throw Error("Ownership bypass");
      if(stored.has(candidate.eventId)) return "duplicate_pending_review";
      stored.set(candidate.eventId,"pending_review");
      return "recorded_pending_review";
    },
  };
  return {deps,counters,stored};
}
function check(ok: unknown,msg:string): asserts ok {if(!ok) throw Error(msg);}

Deno.test("signed fixture re-fetches authoritative data, stores pending only",async()=>{
  const {deps,counters,stored}=makeDeps();
  const raw=rawEvent(),sig=await signature(raw);
  const result=await exerciseOfflineInvoiceException(raw,sig,deps);
  check(result.status===200 && result.outcome==="recorded_pending_review",
    "first record failed");
  check(!result.grantsAccess,"grant occurred");
  check(counters.invoices===1 && counters.subscriptions===1 &&
    counters.persists===1,"missing fresh lookup");
  check(stored.get(eventId)==="pending_review","review not pending");
  const retry=await exerciseOfflineInvoiceException(raw,sig,deps);
  check(retry.status===200 && retry.outcome==="duplicate_pending_review",
    "duplicate not deduplicated");
  check(stored.size===1,"duplicate row created");
});

Deno.test("tampered payload and bad signature return 400 before API or DB",async()=>{
  const {deps,counters}=makeDeps();
  const raw=rawEvent(),sig=await signature(raw);
  for(const [body,header] of [
    [raw.replace("invoice.payment_failed","invoice.voided"),sig],
    [raw,sig.replace(/.$/,"0")===sig ? sig.replace(/.$/,"1") : sig.replace(/.$/,"0")],
    [raw,""],["","junk"],
  ]) {
    const result=await exerciseOfflineInvoiceException(body,header,deps);
    check(result.status===400 && !result.grantsAccess,"unsigned request accepted");
  }
  check(counters.invoices===0 && counters.persists===0,"verification bypass");
});

Deno.test("verified noninvoice/live event and wrong Stripe owner fail closed",async()=>{
  const a=makeDeps();
  const live=JSON.stringify({...JSON.parse(rawEvent()),livemode:true});
  check((await exerciseOfflineInvoiceException(live,await signature(live),a.deps)).status
    ===503,"live event accepted");
  const refund=rawEvent("charge.refunded");
  check((await exerciseOfflineInvoiceException(refund,await signature(refund),a.deps)).status
    ===503,"refund accepted without chain");
  check(a.counters.invoices===0 && a.counters.persists===0,
    "wrong events caused side effects");
  const b=makeDeps();
  b.deps.getFreshInvoice=async()=>({id:invoiceId,livemode:false,billing_reason:"subscription_cycle",
    customer:"cus_Wrong",parent:{subscription_details:{subscription:sub}}});
  const raw=rawEvent();
  const result=await exerciseOfflineInvoiceException(raw,await signature(raw),b.deps);
  check(result.status===503 && b.counters.persists===0,"wrong owner persisted");
});

Deno.test("Stripe read failures and DB outage return retryable 503",async()=>{
  const raw=rawEvent(),sig=await signature(raw);
  const a=makeDeps();
  a.deps.getFreshInvoice=async()=>{throw Error("Stripe unavailable");};
  check((await exerciseOfflineInvoiceException(raw,sig,a.deps)).status===503,
    "failed Stripe invoice lookup acknowledged");
  check(a.counters.persists===0,"write after Stripe failure");
  const b=makeDeps();
  b.deps.recordPendingReview=async()=>{throw Error("Postgres unavailable");};
  check((await exerciseOfflineInvoiceException(raw,sig,b.deps)).status===503,
    "failed DB write acknowledged");
});

Deno.test("unrecognized persistence outcome never returns 200",async()=>{
  const {deps}=makeDeps();
  deps.recordPendingReview=async()=>("not_really_recorded" as
    "recorded_pending_review");
  const raw=rawEvent();
  check((await exerciseOfflineInvoiceException(raw,await signature(raw),deps)).status
    ===503,"unknown DB status acknowledged");
});
