import {
  recordVerifiedNegativeTestPass as process,
  type NegativePassReadGateway,type NegativePassLedger,
  type VerifiedNegativeCharge,type VerifiedNegativeIntent,
  type VerifiedNegativeSession,
} from "../supabase/functions/general-billing-test-webhook/negative-pass-ingestion.ts";
const event={id:"evt_TESTREFUND001",type:"charge.refunded",livemode:false,
  chargeId:"ch_TESTREFUND001"};
const user="de8bf95f-3efd-40fd-9d34-bb9c6e84746e";
const customer="cus_TESTPASS001",intentId="pi_TESTPASS001",sessionId="cs_test_TESTPASS001";
const charge:VerifiedNegativeCharge={
  id:event.chargeId,livemode:false,paid:true,status:"succeeded",
  customerId:customer,paymentIntentId:intentId,currency:"aud",
  amount:299,amountRefunded:100,refunded:false,disputed:false,
};
const intent:VerifiedNegativeIntent={id:intentId,livemode:false,customerId:customer,
 latestChargeId:charge.id,currency:"aud",amountReceived:299};
const session:VerifiedNegativeSession={id:sessionId,livemode:false,
 mode:"payment",status:"complete",paymentStatus:"paid",customerId:customer,
 paymentIntentId:intentId,clientReferenceId:user,currency:"aud",amountTotal:299,
 metadata:{viralquiz_scope:"general_audience_only",viralquiz_plan_id:"general_pass_3d",
  adult_access:"false",environment:"test"}};
type Changes={
  event?:Record<string,unknown>;account?:string;
  charge?:Partial<VerifiedNegativeCharge>;
  intent?:Partial<VerifiedNegativeIntent>;
  sessions?:VerifiedNegativeSession[];
  user?:string|null;reservation?:boolean;receipt?:boolean;
  record?:"recorded"|"already_recorded";
  fail?:string;
};
const check=(value:unknown,message:string)=>{if(!value)throw Error(message)};
function fixture(changes:Changes={}){
 const calls={account:0,charge:0,intent:0,sessions:0,user:0,
  reservation:0,receipt:0,record:0};
 const mightFail=(name:string)=>{if(changes.fail===name)throw Error("offline failure")};
 const stripe:NegativePassReadGateway={
  async accountId(){calls.account++;mightFail("account");return changes.account??"acct_1Ujciy6Y3OnFo1tH"},
  async charge(){calls.charge++;mightFail("charge");return {...charge,...changes.charge}},
  async intent(){calls.intent++;mightFail("intent");return {...intent,...changes.intent}},
  async sessionsForIntent(){calls.sessions++;mightFail("sessions");return changes.sessions??[session]},
 };
 const db:NegativePassLedger={
  async userForCustomer(){calls.user++;mightFail("user");return changes.user===undefined?user:changes.user},
  async reservationValid(){calls.reservation++;mightFail("reservation");return changes.reservation??true},
  async verifiedPaidReceipt(){calls.receipt++;mightFail("receipt");return changes.receipt??true},
  async record(){calls.record++;mightFail("record");return changes.record??"recorded"},
 };
 return {stripe,db,calls};
}
async function denied(changes:Changes,label:string){
 const f=fixture(changes);
 const r=await process({...event,...changes.event} as typeof event,f.stripe,f.db);
 check(r.status==="blocked"&&!r.acknowledge&&!r.grantAccess&&!r.adultAccess,label);
 check(f.calls.record===0,label+" wrote a false suppression");
}
Deno.test("partial refund can suppress after independent Stripe and DB verification",async()=>{
 const f=fixture(),r=await process(event,f.stripe,f.db);
 check(r.status==="recorded"&&r.acknowledge&&!r.grantAccess&&!r.adultAccess,"verified refund");
 check(f.calls.record===1&&f.calls.reservation===1&&f.calls.receipt===1,
   "missing independent prior receipt checks");
});
Deno.test("verified dispute and idempotent delivery are supported",async()=>{
 const f=fixture({charge:{disputed:true,amountRefunded:0},record:"already_recorded"});
 const r=await process({...event,type:"charge.dispute.created"},f.stripe,f.db);
 check(r.status==="already_recorded"&&r.acknowledge&&!r.grantAccess,"dispute retry");
});
Deno.test("unsupported, unsigned-equivalent and LIVE events fail before any API",async()=>{
 for(const patch of [
  {livemode:true},{type:"charge.dispute.closed"},{type:"invoice.paid"},
  {id:"evt_bad"},{chargeId:"ch_live_ABC"},{chargeId:"invalid"},
 ]){
  const f=fixture(),r=await process({...event,...patch},f.stripe,f.db);
  check(r.status==="blocked"&&!r.acknowledge&&f.calls.account===0,
   "unsafe signed event "+JSON.stringify(patch));
 }
});
Deno.test("false refund or dispute financial state never suppresses",async()=>{
 await denied({charge:{amountRefunded:0}},"zero refund");
 await denied({charge:{amountRefunded:300}},"excess refund");
 await denied({charge:{amountRefunded:1.5}},"fractional refund");
 await denied({event:{type:"charge.dispute.created"},charge:{disputed:false}},
  "unverified dispute");
});
Deno.test("wrong Stripe account, charge, intent or session always blocks",async()=>{
 await denied({account:"acct_WRONG"},"account");
 for(const patch of [
  {livemode:true},{status:"failed"},{paid:false},{customerId:"cus_WRONG"},
  {paymentIntentId:"pi_WRONG"},{currency:"usd"},{amount:999},
  {id:"ch_WRONG"},
 ] as Partial<VerifiedNegativeCharge>[]){
  await denied({charge:patch},"charge "+JSON.stringify(patch));
 }
 for(const patch of [
  {livemode:true},{customerId:"cus_WRONG"},{latestChargeId:"ch_WRONG"},
  {amountReceived:0},{currency:"usd"},{id:"pi_WRONG"},
 ] as Partial<VerifiedNegativeIntent>[]){
  await denied({intent:patch},"intent "+JSON.stringify(patch));
 }
 for(const patch of [
  {livemode:true},{mode:"subscription"},{status:"open"},
  {paymentStatus:"unpaid"},{customerId:"cus_WRONG"},{amountTotal:999},
  {clientReferenceId:"somebody"},{paymentIntentId:"pi_WRONG"},
  {metadata:{...session.metadata,adult_access:"true"}},
  {metadata:{...session.metadata,viralquiz_plan_id:"general_premium_monthly"}},
 ] as Partial<VerifiedNegativeSession>[]){
  await denied({sessions:[{...session,...patch}]},"session "+JSON.stringify(patch));
 }
 await denied({sessions:[]},"zero checkout sessions");
 await denied({sessions:[session,session]},"multiple checkout sessions");
});
Deno.test("unverified identity, prior paid receipt or DB failures never write",async()=>{
 await denied({user:null},"missing user");
 await denied({user:"f3e6ca48-ef11-40e9-a471-4e47fc188cc4"},"wrong user");
 await denied({reservation:false},"unmatched reservation");
 await denied({receipt:false},"unverified original receipt");
 for(const fail of ["account","charge","intent","sessions","user",
  "reservation","receipt","record"]){
  const f=fixture({fail});
  const r=await process(event,f.stripe,f.db);
  check(r.status==="blocked"&&!r.acknowledge,fail+" falsely acknowledged");
 }
});
