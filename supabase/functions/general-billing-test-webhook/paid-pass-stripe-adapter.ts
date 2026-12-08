// Server-side Stripe TEST reads for a signed 3-day pass event.
// Every observation is re-fetched from Stripe; browser-supplied IDs are NEVER
// used as verification. Caller must construct Stripe with an sk_test_ key.
import type Stripe from "npm:stripe@22.0.0";
import type {
  VerifiedPassReads,PassSession,PassLine,PassIntent,PassCharge,
  PassPrice,PassProduct,PassCustomer,
} from "./paid-pass-ingestion.ts";
const getId=(v:unknown):string|null=>
  typeof v==="string"?v: v&&typeof v==="object"&&"id" in v&&
  typeof (v as {id:unknown}).id==="string"?(v as {id:string}).id:null;
const sentinel=(v:unknown):number=>typeof v==="number"?v:-1;
export function makePassStripeTestReads(stripe:Stripe):VerifiedPassReads {
  return {
    async accountId(){
      const account=await stripe.accounts.retrieve(null);
      return account.id;
    },
    async session(sessionId):Promise<PassSession>{
      const s=await stripe.checkout.sessions.retrieve(sessionId);
      return {id:s.id,status:s.status,livemode:s.livemode,mode:s.mode,
        paymentStatus:s.payment_status,
        customerId:getId(s.customer),
        paymentIntentId:getId(s.payment_intent),
        clientReferenceId:s.client_reference_id,
        metadata:s.metadata??{},currency:s.currency,
        amountSubtotal:s.amount_subtotal,amountTotal:s.amount_total,
        discount:sentinel(s.total_details?.amount_discount),
        tax:sentinel(s.total_details?.amount_tax),
        shipping:sentinel(s.total_details?.amount_shipping)};
    },
    async lines(sessionId):Promise<PassLine[]>{
      const list=await stripe.checkout.sessions.listLineItems(sessionId,{limit:10});
      if(list.has_more)return [];
      return list.data.map(row=>({
        priceId:row.price?.id??"",
        quantity:row.quantity??0,
        currency:row.currency,
        amount:row.amount_total,
      }));
    },
    async intent(intentId):Promise<PassIntent>{
      const p=await stripe.paymentIntents.retrieve(intentId);
      return {id:p.id,livemode:p.livemode,customerId:getId(p.customer),
        status:p.status,amountReceived:p.amount_received,
        currency:p.currency,chargeId:getId(p.latest_charge)};
    },
    async charge(chargeId):Promise<PassCharge>{
      const c=await stripe.charges.retrieve(chargeId);
      return {id:c.id,livemode:c.livemode,status:c.status,paid:c.paid,
        refunded:c.refunded,disputed:c.disputed,amount:c.amount,
        amountRefunded:c.amount_refunded,currency:c.currency,
        intentId:getId(c.payment_intent),createdSeconds:c.created};
    },
    async customer(customerId):Promise<PassCustomer>{
      const c=await stripe.customers.retrieve(customerId);
      if(c.deleted)return {id:c.id,deleted:true,livemode:true,metadata:{}};
      return {id:c.id,deleted:false,livemode:c.livemode,metadata:c.metadata};
    },
    async price(priceId):Promise<PassPrice>{
      const p=await stripe.prices.retrieve(priceId);
      return {id:p.id,productId:getId(p.product)??"",
        livemode:p.livemode,type:p.type,currency:p.currency,
        amount:p.unit_amount,taxBehavior:p.tax_behavior??"",
        metadata:p.metadata};
    },
    async product(productId):Promise<PassProduct>{
      const p=await stripe.products.retrieve(productId);
      return {id:p.id,livemode:p.livemode,metadata:p.metadata};
    },
  };
}
