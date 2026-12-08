// Independent Stripe TEST API retrieval for signed refund/dispute reconciliation.
// Never uses the webhook event's customer/user/amount as trusted evidence.
import type Stripe from "npm:stripe@22.0.0";
import type {NegativePassReadGateway} from "./negative-pass-ingestion.ts";
const id=(x:unknown):string|null=>
  typeof x==="string"?x: x&&typeof x==="object"&&"id" in x&&
  typeof (x as {id?:unknown}).id==="string"?(x as {id:string}).id:null;

export function makeNegativePassStripeReads(stripe:Stripe):NegativePassReadGateway {
  return {
    async accountId(){
      return (await stripe.accounts.retrieve(null)).id;
    },
    async charge(chargeId){
      const c=await stripe.charges.retrieve(chargeId);
      return {
        id:c.id,livemode:c.livemode,paid:c.paid,status:c.status,
        customerId:id(c.customer),paymentIntentId:id(c.payment_intent),
        currency:c.currency,amount:c.amount,amountRefunded:c.amount_refunded,
        refunded:c.refunded,disputed:c.disputed,
      };
    },
    async intent(intentId){
      const p=await stripe.paymentIntents.retrieve(intentId);
      return {
        id:p.id,livemode:p.livemode,customerId:id(p.customer),
        latestChargeId:id(p.latest_charge),currency:p.currency,
        amountReceived:p.amount_received,
      };
    },
    async sessionsForIntent(intentId){
      const list=await stripe.checkout.sessions.list({payment_intent:intentId,limit:2});
      // Zero or multiple sessions is ambiguous. Pagination is also rejected.
      if(list.has_more)return [];
      return list.data.map(s=>({
        id:s.id,livemode:s.livemode,mode:s.mode,status:s.status,
        paymentStatus:s.payment_status,customerId:id(s.customer),
        paymentIntentId:id(s.payment_intent),
        clientReferenceId:s.client_reference_id,currency:s.currency,
        amountTotal:s.amount_total,metadata:s.metadata??{},
      }));
    },
  };
}
