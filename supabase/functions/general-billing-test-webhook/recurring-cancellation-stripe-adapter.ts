// Independent Stripe TEST reads for signed subscription.deleted events.
import type Stripe from "npm:stripe@22.0.0";
import type {CancellationStripeReads} from "./recurring-cancellation-ingestion.ts";
const id=(v:unknown):string|null=>
 typeof v==="string"?v:
 v&&typeof v==="object"&&"id" in v&&typeof (v as {id:unknown}).id==="string"?
 (v as {id:string}).id:null;
export function makeCancellationStripeReads(stripe:Stripe):CancellationStripeReads {
 return {
  async accountId(){return (await stripe.accounts.retrieve(null)).id;},
  async subscription(subscriptionId){
   const sub=await stripe.subscriptions.retrieve(subscriptionId);
   if(sub.items.has_more)throw Error("Ambiguous Stripe TEST subscription items");
   return {
     id:sub.id,livemode:sub.livemode,status:sub.status,
     customerId:id(sub.customer),canceledAt:sub.canceled_at,
     cancelAtPeriodEnd:sub.cancel_at_period_end,
     metadata:sub.metadata??{},
     items:sub.items.data.map(i=>({priceId:i.price.id,
       productId:id(i.price.product)??"",quantity:i.quantity??0})),
   };
  },
  async customer(customerId){
   const c=await stripe.customers.retrieve(customerId);
   if(c.deleted)return {id:c.id,livemode:true,deleted:true,metadata:{}};
   return {id:c.id,livemode:c.livemode,deleted:false,metadata:c.metadata??{}};
  },
 };
}
