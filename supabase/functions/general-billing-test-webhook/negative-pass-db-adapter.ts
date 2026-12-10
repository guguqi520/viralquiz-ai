import {privateServerKey} from "./private-server-key.ts";
// Privileged Stripe TEST refund/dispute ledger transport. Only used AFTER
// signature verification and fresh Stripe API evidence checks. No public writes.
import type {NegativePassLedger} from "./negative-pass-ingestion.ts";
const EXPECTED="https://trfnodkchvztuomvvtkm.supabase.co";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION=/^cs_test_[A-Za-z0-9]+$/;
const CUSTOMER=/^cus_[A-Za-z0-9]+$/;
const CHARGE=/^ch_[A-Za-z0-9]+$/;
const EVENT=/^evt_[A-Za-z0-9]{8,}$/;
async function rpc(fn:string,params:Record<string,unknown>):Promise<unknown>{
 const url=Deno.env.get("SUPABASE_URL")??"";
 const key=privateServerKey();
 if(url!==EXPECTED||key.length<24)throw Error("Restricted TEST database unavailable");
 const response=await fetch(url+"/rest/v1/rpc/"+fn,{
   method:"POST",headers:{"apikey":key,"Authorization":"Bearer "+key,
      "Content-Type":"application/json","Accept":"application/json"},
   body:JSON.stringify(params),cache:"no-store",
 });
 if(!response.ok)throw Error("Restricted TEST database RPC declined");
 return await response.json() as unknown;
}
export function makeNegativePassLedger():NegativePassLedger{
 return {
   async userForCustomer(customerId){
     if(!CUSTOMER.test(customerId))throw Error("Invalid customer ID");
     const result=await rpc("general_test_bound_user_for_customer",
       {p_customer_id:customerId});
     if(result===null)return null;
     if(typeof result!=="string"||!UUID.test(result))
       throw Error("Invalid private identity result");
     return result;
   },
   async reservationValid(userId,sessionId){
     if(!UUID.test(userId)||!SESSION.test(sessionId))throw Error("Invalid Checkout identity");
     const result=await rpc("general_test_paid_pass_reservation_matches",
       {p_user_id:userId,p_session_id:sessionId});
     if(typeof result!=="boolean")throw Error("Invalid reservation proof");
     return result;
   },
   async verifiedPaidReceipt(userId,sessionId,customerId){
     if(!UUID.test(userId)||!SESSION.test(sessionId)||!CUSTOMER.test(customerId))
       throw Error("Invalid original payment identity");
     const result=await rpc("general_test_paid_pass_receipt_matches",
       {p_user_id:userId,p_session_id:sessionId,p_customer_id:customerId});
     if(typeof result!=="boolean")throw Error("Invalid original receipt proof");
     return result;
   },
   async record(input){
     if(!EVENT.test(input.eventId)||!UUID.test(input.userId)||
        !CUSTOMER.test(input.customerId)||!SESSION.test(input.sessionId)||
        !CHARGE.test(input.chargeId)||
        !["charge.refunded","charge.dispute.created"].includes(input.sourceType))
       throw Error("Invalid suppression evidence");
     const status=await rpc("general_test_record_pass_suppression",{
       p_event_id:input.eventId,p_user_id:input.userId,
       p_customer_id:input.customerId,p_session_id:input.sessionId,
       p_charge_id:input.chargeId,
       p_source_type:input.sourceType==="charge.refunded"?"charge_refunded":"charge_disputed",
     });
     if(status!=="recorded"&&status!=="already_recorded")
       throw Error("TEST suppression commit not confirmed");
     return status;
   },
 };
}
