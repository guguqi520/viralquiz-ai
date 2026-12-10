import {matchingRefundSnapshot} from "./refund-snapshot.ts";
const base=()=>({object:"charge",id:"ch_Fixture",livemode:true,
 customer:"cus_Fixture",payment_intent:"pi_Fixture",currency:"aud",
 amount:999,amount_refunded:0,refunded:false});
const valid=(s:unknown,c:unknown,expect:boolean)=>{if(matchingRefundSnapshot(s,c)!==expect)throw Error("refund snapshot result mismatch");};
Deno.test("partial refunds are valid despite refunded=false",()=>{
 const s={...base(),amount_refunded:199};
 valid(s,s,true);
});
Deno.test("full refunds and delayed earlier partial refunds remain valid",()=>{
 const full={...base(),amount_refunded:999,refunded:true};
 const partial={...base(),amount_refunded:199};
 valid(full,full,true);valid(partial,full,true);
});
Deno.test("invalid charge states and spoofed ownership are denied",()=>{
 const s={...base(),amount_refunded:199},c={...s};
 const bad:[unknown,unknown][]=[
 [{...s,refunded:true},c],[s,{...c,refunded:true}],
 [{...s,amount_refunded:999,refunded:false},{...c,amount_refunded:999,refunded:true}],
 [s,{...c,amount_refunded:0}],[s,{...c,amount_refunded:100}],
 [s,{...c,amount_refunded:1000}],[s,{...c,amount:1000}],
 [{...s,amount_refunded:-1},c],[{...s,amount_refunded:1.5},c],
 [{...s,customer:"cus_Other"},c],[s,{...c,payment_intent:"pi_Other"}],
 [{...s,id:"ch_Other"},c],[{...s,livemode:false},c],
 [s,{...c,livemode:false}],[s,{...c,currency:"usd"}],
 [null,c],[{...s,refunded:"false"},c]
 ];
 for(const [a,b] of bad)valid(a,b,false);
});
