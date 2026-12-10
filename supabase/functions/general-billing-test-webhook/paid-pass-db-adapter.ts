import {privateServerKey} from "./private-server-key.ts";
// Locked-down Supabase PostgREST transport for TEST receipt recording.
// The service key is supplied only by the Edge runtime, never by a browser.
// Database functions are SECURITY INVOKER and grant access solely to
// service_role. This adapter never writes directly to any user-facing table.
import type {PaidPassLedger} from "./paid-pass-ingestion.ts";

const expectedUrl="https://trfnodkchvztuomvvtkm.supabase.co";
const callJson=async(fn:string,params:Record<string,unknown>)=>{
  const url=Deno.env.get("SUPABASE_URL")??"";
  const serviceKey=privateServerKey();
  if(url!==expectedUrl||serviceKey.length<24)
    throw new Error("Unapproved private Supabase service configuration");
  const response=await fetch(url+"/rest/v1/rpc/"+fn,{
    method:"POST",headers:{"apikey":serviceKey,
      "Authorization":"Bearer "+serviceKey,"Content-Type":"application/json",
      "Accept":"application/json"},
    body:JSON.stringify(params),cache:"no-store",
  });
  if(!response.ok)throw new Error("Private TEST ledger RPC rejected");
  return await response.json() as unknown;
};
export function makePrivateTestPaidPassLedger():PaidPassLedger {
  return {
    async userForCustomer(customerId){
      if(!/^cus_[A-Za-z0-9]+$/.test(customerId))
        throw new Error("Invalid TEST customer");
      const id=await callJson("general_test_bound_user_for_customer",
        {p_customer_id:customerId});
      if(id===null)return null;
      if(typeof id!=="string"||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
        throw new Error("Unexpected private bound identity");
      return id;
    },
    async reservationValid(userId,sessionId){
      if(!/^cs_test_[A-Za-z0-9]+$/.test(sessionId))
        throw new Error("Invalid TEST Checkout session");
      const value=await callJson("general_test_paid_pass_reservation_matches",
        {p_user_id:userId,p_session_id:sessionId});
      if(typeof value!=="boolean")throw new Error("Invalid reservation response");
      return value;
    },
    async record(payload){
      const result=await callJson("general_test_record_verified_paid_pass",{
        p_event_id:payload.eventId,p_user_id:payload.userId,
        p_customer_id:payload.customerId,p_session_id:payload.sessionId,
        p_period_starts_at:payload.periodStartsAt,
        p_period_ends_at:payload.periodEndsAt,
      });
      if(result!=="recorded"&&result!=="already_recorded")
        throw new Error("Unconfirmed TEST receipt commit");
      return result;
    },
  };
}
