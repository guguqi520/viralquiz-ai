import {accountBinding,type Catalog,HASH,object,PRODUCTS,sha256,UUID} from "./policy.ts";
import type {BillingRPC,Runtime} from "./runtime.ts";
export type ExpiredPass={orderId:string;periodStart:string;periodEnd:string;environment:"production"|"test";consumed:boolean;observedAt:string};
// Separate from the grant assessor: historical consumption cannot create access.
export function assessExpiredPass(value:unknown,binding:string,catalog:Catalog,now:number):ExpiredPass|null{
 if(!object(value)||!HASH.test(binding)||value.obfuscatedExternalAccountId!==binding||value.acknowledgementState!=="ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED"||value.purchaseStateContext?.purchaseState!=="PURCHASED"||!Array.isArray(value.productLineItem)||value.productLineItem.length!==1||typeof value.orderId!=="string"||!/^GPA\.[A-Za-z0-9.-]{5,128}$/.test(value.orderId))return null;
 const i=value.productLineItem[0],o=i?.productOfferDetails;
 if(i?.productId!==PRODUCTS.three_day||!object(o)||o.purchaseOptionId!==catalog.three_day.purchaseOptionId||o.offerId!=null||o.rentOfferDetails!=null||o.preorderOfferDetails!=null||o.quantity!==1||o.refundableQuantity!==1||!["CONSUMPTION_STATE_CONSUMED","CONSUMPTION_STATE_YET_TO_BE_CONSUMED"].includes(o.consumptionState))return null;
 if(typeof value.purchaseCompletionTime!=="string"||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(value.purchaseCompletionTime)||!Number.isSafeInteger(now))return null;
 const starts=Date.parse(value.purchaseCompletionTime),ends=starts+72*3600000;if(!Number.isFinite(starts)||ends>now)return null;
 return {orderId:value.orderId,periodStart:new Date(starts).toISOString(),periodEnd:new Date(ends).toISOString(),environment:value.testPurchaseContext!=null?"test":"production",consumed:o.consumptionState==="CONSUMPTION_STATE_CONSUMED",observedAt:new Date(now).toISOString()};
}
export async function consumeExpiredPass(runtime:Runtime,rpc:BillingRPC,args:{userId:string;token:string;catalog:Catalog;catalogHash:string;mode:"production"|"test"}):Promise<boolean>{
 const {provider,clock}=runtime;if(!provider)return false;
 const hash=await sha256(args.token),binding=await accountBinding(args.userId,runtime.secret);let lease:string|undefined;
 try{
  const claim=await rpc("worker_claim",{p_token_hash:hash,p_product_id:PRODUCTS.three_day,p_catalog_hash:args.catalogHash});
  if(claim.ok!==true||!UUID.test(claim.leaseId??""))return false;lease=claim.leaseId;
  const read=()=>provider.read(PRODUCTS.three_day,args.token);
  let current=assessExpiredPass(await read(),binding,args.catalog,clock());
  if(!current||current.environment!==args.mode)return false;
  const common={p_token_hash:hash,p_product_id:PRODUCTS.three_day,p_catalog_hash:args.catalogHash,p_lease_id:lease};
  const intent=await rpc("worker_consume_intent",{...common,p_receipt:{...current,accountBinding:binding}});
  if(intent.ok!==true)return false;
  if(!current.consumed){
   try{await provider.consume(PRODUCTS.three_day,args.token);}catch{/* Re-read recovers a lost success response. */}
   current=assessExpiredPass(await read(),binding,args.catalog,clock());
  }
  if(!current||!current.consumed||current.environment!==args.mode)return false;
  const complete=await rpc("worker_consume_complete",{...common,p_receipt:{...current,accountBinding:binding}});
  return complete.ok===true;
 }catch{return false;}
 finally{if(lease)try{await rpc("fail",{p_token_hash:hash,p_lease_id:lease});}catch{}}
}
