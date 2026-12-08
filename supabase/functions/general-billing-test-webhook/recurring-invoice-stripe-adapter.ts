// Stripe v22 TEST-only recurring invoice data adapter.
// Normalize recent Stripe Invoice.parent, InvoicePayment and Subscription Item
// billing periods to strict evidence. Missing/changed fields fail closed.
import type Stripe from "npm:stripe@22.0.0";
import type {
 RecurringTestStripeReader,SubscriptionInvoice,RecurringLine,
 InvoicePayment,RecurringSubscription,RecurringCustomer,
 RecurringIntent,RecurringCharge,RecurringPrice,RecurringProduct,
} from "./recurring-invoice-ingestion.ts";

type Dict=Record<string,unknown>;
const obj=(x:unknown):Dict=>x&&typeof x==="object"?x as Dict:{};
const str=(x:unknown):string=>typeof x==="string"?x:"";
const nullable=(x:unknown):string|null=>{
 if(typeof x==="string")return x;
 if(x&&typeof x==="object")return str(obj(x).id)||null;
 return null;
};
const num=(x:unknown):number=>typeof x==="number"&&Number.isFinite(x)?x:-1;
const metadata=(x:unknown):Record<string,string>=>{
 const value=obj(x);const data:Record<string,string>={};
 for(const [k,v] of Object.entries(value))
  if(typeof v==="string")data[k]=v;
 return data;
};
const taxAmount=(values:unknown)=>Array.isArray(values)?
 values.reduce((sum: number,x:unknown)=>sum+num(obj(x).amount),0):-1;

export function makeRecurringStripeTestReads(stripe:Stripe):RecurringTestStripeReader{
 return {
  async accountId(){
   const account=await stripe.accounts.retrieve(null);
   return account.id;
  },
  async invoice(invoiceId):Promise<SubscriptionInvoice>{
   const inv=await stripe.invoices.retrieve(invoiceId);
   const i=obj(inv),parent=obj(i.parent);
   const sub=nullable(obj(parent.subscription_details).subscription);
   return {
    id:inv.id??"",livemode:inv.livemode,status:inv.status,
    customerId:nullable(inv.customer),subscriptionId:sub,
    collectionMethod:inv.collection_method,billingReason:inv.billing_reason,
    currency:inv.currency,amountDue:inv.amount_due,
    amountPaid:inv.amount_paid,amountRemaining:inv.amount_remaining,
    amountOverpaid:num(i.amount_overpaid),
    subtotal:inv.subtotal,total:inv.total,
    // Stripe API 2026-11-18.endive exposes invoice.total_taxes.
    // Do not substitute zero for missing tax evidence; missing fields remain -1.
    totalTax:taxAmount(i.total_taxes),
    totalDiscount:taxAmount(i.total_discount_amounts),
    automaticTaxEnabled:inv.automatic_tax?.enabled===true,
   };
  },
  async invoiceLines(invoiceId):Promise<RecurringLine[]>{
   const lines=await stripe.invoices.listLineItems(invoiceId,{limit:10});
   if(lines.has_more)return [];
   return lines.data.map((value)=>{
    const raw=obj(value),pricing=obj(raw.pricing),
      priceDetails=obj(pricing.price_details),period=obj(raw.period),
      parent=obj(raw.parent),subDetails=obj(parent.subscription_item_details);
    return {
     priceId:str(priceDetails.price),
     productId:str(priceDetails.product),
     currency:str(raw.currency),amount:num(raw.amount),quantity:num(raw.quantity),
     periodStart:num(period.start),periodEnd:num(period.end),
     subscriptionId:nullable(subDetails.subscription),
     proration:subDetails.proration===false?false:true,
     livemode:raw.livemode===false?false:true,
    };
   });
  },
  async invoicePayments(invoiceId):Promise<InvoicePayment[]>{
   const payments=await stripe.invoicePayments.list({invoice:invoiceId,limit:10});
   if(payments.has_more)return [];
   return payments.data.map((p)=>{
    const raw=obj(p),payment=obj(raw.payment);
    return {invoiceId:nullable(raw.invoice)??"",
     status:str(raw.status),amountPaid:num(raw.amount_paid),
     paymentIntentId:payment.type==="payment_intent"?
       nullable(payment.payment_intent):null,
    };
   });
  },
  async subscription(subId):Promise<RecurringSubscription>{
   const sub=await stripe.subscriptions.retrieve(subId);
   const raw=obj(sub);
   if(sub.items.has_more)return {id:sub.id,livemode:sub.livemode,
     status:"unknown",customerId:null,canceledAt:null,cancelAtPeriodEnd:true,
     pauseCollection:true,metadata:{},items:[]};
   return {
    id:sub.id,livemode:sub.livemode,status:sub.status,
    customerId:nullable(sub.customer),
    canceledAt:sub.canceled_at,cancelAtPeriodEnd:sub.cancel_at_period_end,
    pauseCollection:sub.pause_collection!==null,
    metadata:sub.metadata,
    items:sub.items.data.map((item)=>{
     const rawItem=obj(item);
     return {priceId:item.price.id,productId:nullable(item.price.product)??"",
       quantity:num(item.quantity),
       periodStart:num(rawItem.current_period_start),
       periodEnd:num(rawItem.current_period_end)};
    }),
   };
  },
  async customer(customerId):Promise<RecurringCustomer>{
   const c=await stripe.customers.retrieve(customerId);
   if(c.deleted)return {id:c.id,livemode:true,deleted:true,metadata:{}};
   return {id:c.id,livemode:c.livemode,deleted:false,metadata:c.metadata};
  },
  async intent(intentId):Promise<RecurringIntent>{
   const p=await stripe.paymentIntents.retrieve(intentId);
   return {id:p.id,livemode:p.livemode,status:p.status,
    customerId:nullable(p.customer),amountReceived:p.amount_received,
    currency:p.currency,chargeId:nullable(p.latest_charge)};
  },
  async charge(chargeId):Promise<RecurringCharge>{
   const c=await stripe.charges.retrieve(chargeId);
   return {id:c.id,livemode:c.livemode,status:c.status,paid:c.paid,
    refunded:c.refunded,disputed:c.disputed,amount:c.amount,
    amountRefunded:c.amount_refunded,currency:c.currency,
    intentId:nullable(c.payment_intent)};
  },
  async price(priceId):Promise<RecurringPrice>{
   const p=await stripe.prices.retrieve(priceId);
   return {id:p.id,productId:nullable(p.product)??"",livemode:p.livemode,
    type:p.type,currency:p.currency,amount:p.unit_amount,
    taxBehavior:p.tax_behavior??"",interval:p.recurring?.interval??null,
    intervalCount:p.recurring?.interval_count??null,metadata:p.metadata};
  },
  async product(productId):Promise<RecurringProduct>{
   const p=await stripe.products.retrieve(productId);
   return {id:p.id,livemode:p.livemode,metadata:p.metadata};
  },
 };
}
