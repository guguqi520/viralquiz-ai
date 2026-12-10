import {privateServerKey} from "./private-server-key.ts";
// Restricted service-role TEST invoice ledger, called only after Stripe
// signature verification and fresh Stripe evidence verification.
import type {RecurringTestLedger} from "./recurring-invoice-ingestion.ts";

const ORIGIN="https://trfnodkchvztuomvvtkm.supabase.co";
const UID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function post(fn:string,params:Record<string,unknown>):Promise<unknown>{
 const base=Deno.env.get("SUPABASE_URL")??"";
 const key=privateServerKey();
 if(base!==ORIGIN||key.length<24)
  throw new Error("Invalid private TEST invoice ledger destination");
 const r=await fetch(base+"/rest/v1/rpc/"+fn,{
  method:"POST",headers:{"apikey":key,
   "Authorization":"Bearer "+key,
   "Content-Type":"application/json","Accept":"application/json"},
  body:JSON.stringify(params),cache:"no-store",
 });
 if(!r.ok)throw new Error("Restricted TEST invoice DB RPC failed");
 return await r.json() as unknown;
}
export function makeRecurringPrivateTestLedger():RecurringTestLedger{
 return {
  async boundUser(customerId){
   if(!/^cus_[A-Za-z0-9]+$/.test(customerId))
    throw new Error("Invalid TEST customer");
   const user=await post("general_test_bound_user_for_customer",
    {p_customer_id:customerId});
   if(user===null)return null;
   if(typeof user!=="string"||!UID.test(user))
    throw new Error("Invalid verified user from private database");
   return user;
  },
  async record(row){
   if(!UID.test(row.userId)||!/^in_[A-Za-z0-9]+$/.test(row.invoiceId))
    throw new Error("Invalid verified TEST invoice identity");
   const r=await post("general_test_record_subscription_invoice",{
    p_event_id:row.eventId,p_invoice_id:row.invoiceId,
    p_user_id:row.userId,p_customer_id:row.customerId,
    p_subscription_id:row.subscriptionId,p_charge_id:row.chargeId,
    p_plan_id:row.planId,p_amount_minor:row.amountMinor,
    p_period_starts_at:row.periodStart,p_period_ends_at:row.periodEnd,
   });
   if(r!=="recorded"&&r!=="already_recorded")
    throw new Error("TEST invoice commit not confirmed");
   return r;
  },
 };
}
