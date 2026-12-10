/** Fail-closed LIVE negative-event recovery guard contracts.
 * This fixture has zero Stripe connections and never stages a suppression.
 */
import {readFileSync} from "node:fs";
const code=readFileSync(new URL("../supabase/functions/general-live-webhook/index.ts",import.meta.url),"utf8");
function check(flag:boolean,what:string){if(!flag)throw Error(what)}
Deno.test("expired/settled failed invoice cannot suppress after newer payment",()=>{
 for(const required of [
  'latest!==invoiceId',
  'current.status!=="open"',
  'current.amount_paid!==0',
  'current.amount_remaining<=0',
  'current.amount_due!==current.amount_remaining',
  'current.billing_reason!=="subscription_cycle"',
  'current.collection_method!=="charge_automatically"',
  'current.currency!=="aud"',
  '!["past_due","unpaid"].includes(verified.status)',
  'currentCustomer!==customer',
  'ownedSubId!==subscription',
  'verified.status!=="canceled"',
  'return reply("Failed invoice is stale, settled or not current; retry without suppression",503)',
 ])check(code.includes(required),"missing fresh-negative guard "+required);
 const start=code.indexOf('if(reason==="failed_renewal"){');
 const staging=code.indexOf('const staged=await rpc("vq_live_staging_gateway_v1"',start);
 check(start>=0&&staging>start,"guard should precede staging");
 check(code.indexOf("latest!==invoiceId",start)<staging,"check latest before revocation");
});
Deno.test("no billing authority or silent write added",()=>{
 check(!code.includes("stripe.refunds.create("),"no new refunds");
 check(!code.includes("stripe.subscriptions.update("),"no subscription mutations");
 check(code.includes('GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED'),"intake gate retained");
 check(code.includes("constructEventAsync(raw,sig,secret"),"signature check retained");
});
