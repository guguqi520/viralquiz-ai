import {privateServerKey} from "./private-server-key.ts";
// Service-role-only suppression transport, no browser, no live or course grants.
import type {CancellationLedger} from "./recurring-cancellation-ingestion.ts";
const ROOT="https://trfnodkchvztuomvvtkm.supabase.co";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const rpc=async(fn:string,args:Record<string,unknown>):Promise<unknown>=>{
 const url=Deno.env.get("SUPABASE_URL")??"";
 const key=privateServerKey();
 if(url!==ROOT||key.length<24)throw Error("Restricted TEST suppression unavailable");
 const res=await fetch(url+"/rest/v1/rpc/"+fn,{
   method:"POST",headers:{"apikey":key,"Authorization":"Bearer "+key,
     "Content-Type":"application/json","Accept":"application/json"},
   body:JSON.stringify(args),cache:"no-store",
 });
 if(!res.ok)throw Error("Restricted suppression RPC failed");
 return await res.json() as unknown;
};
export function makeCancellationLedger():CancellationLedger{
 return {
  async boundUser(customerId){
   if(!/^cus_[A-Za-z0-9]+$/.test(customerId))throw Error("Invalid TEST customer");
   const value=await rpc("general_test_bound_user_for_customer",{p_customer_id:customerId});
   if(value===null)return null;
   if(typeof value!=="string"||!UUID.test(value))throw Error("Invalid bound user");
   return value;
  },
  async record(row){
   if(!UUID.test(row.userId)||!/^evt_[A-Za-z0-9]{8,}$/.test(row.eventId)||
      !/^cus_[A-Za-z0-9]+$/.test(row.customerId)||
      !/^sub_[A-Za-z0-9]+$/.test(row.subscriptionId)||
      row.sourceType!=="subscription_cancelled"||
      row.sourceObjectId!==row.subscriptionId)
      throw Error("Invalid verified cancellation input");
   const value=await rpc("general_test_record_membership_suppression",{
     p_event_id:row.eventId,p_user_id:row.userId,
     p_customer_id:row.customerId,p_subscription_id:row.subscriptionId,
     p_source_type:"subscription_cancelled",p_source_object_id:row.subscriptionId,
   });
   if(value!=="recorded"&&value!=="already_recorded")
      throw Error("Unconfirmed cancellation suppression");
   return value;
  },
 };
}
