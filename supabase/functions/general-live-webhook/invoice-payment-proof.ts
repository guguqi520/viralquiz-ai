/** Fail closed: invoice.paid alone is not evidence of captured Stripe funds. */
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const oid=(v:unknown)=>typeof v==="string"?v:row(v).id;
const ident=(v:unknown,prefix:string):v is string=>typeof v==="string"&&
 new RegExp("^"+prefix+"[A-Za-z0-9]+$").test(v);
export function verifiedInvoicePaymentProof(
 invoice:unknown,invoicePayment:unknown,intent:unknown,charge:unknown,
 expectedInvoice:string,expectedCustomer:string,expectedCents:number
):boolean{
 const v=row(invoice),pay=row(invoicePayment),pi=row(intent),ch=row(charge);
 const payment=row(pay.payment),customer=oid(v.customer),chargeId=oid(pi.latest_charge);
 return ident(expectedInvoice,"in_")&&ident(expectedCustomer,"cus_")&&
  Number.isSafeInteger(expectedCents)&&expectedCents>0&&
  v.id===expectedInvoice&&v.object==="invoice"&&v.livemode===true&&
  customer===expectedCustomer&&v.status==="paid"&&v.paid_out_of_band!==true&&
  v.collection_method==="charge_automatically"&&
  (v.billing_reason==="subscription_create"||v.billing_reason==="subscription_cycle")&&
  v.currency==="aud"&&v.amount_due===expectedCents&&
  v.amount_paid===expectedCents&&v.amount_remaining===0&&
  pay.object==="invoice_payment"&&pay.livemode===true&&
  oid(pay.invoice)===expectedInvoice&&pay.status==="paid"&&
  pay.currency==="aud"&&pay.amount_paid===expectedCents&&
  payment.type==="payment_intent"&&ident(oid(payment.payment_intent),"pi_")&&
  pi.id===oid(payment.payment_intent)&&pi.object==="payment_intent"&&
  pi.livemode===true&&pi.status==="succeeded"&&
  oid(pi.customer)===expectedCustomer&&
  pi.currency==="aud"&&pi.amount===expectedCents&&
  pi.amount_received===expectedCents&&ident(chargeId,"ch_")&&
  ch.id===chargeId&&ch.object==="charge"&&ch.livemode===true&&
  ch.status==="succeeded"&&ch.paid===true&&ch.captured===true&&
  oid(ch.customer)===expectedCustomer&&
  oid(ch.payment_intent)===pi.id&&ch.currency==="aud"&&
  ch.amount===expectedCents&&ch.amount_captured===expectedCents&&
  // A delayed positive invoice event must not resurrect a refunded or
  // disputed payment while its negative webhook is still in transit.
  ch.refunded===false&&ch.disputed===false&&ch.amount_refunded===0;
}
