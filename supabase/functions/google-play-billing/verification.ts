import {accountBinding,assessReceipt,type Catalog,sha256,UUID} from "./policy.ts";
import {tokenAAD} from "./crypto.ts";
import type {BillingRPC,Runtime} from "./runtime.ts";
export type VerificationResult={http:number;body:Record<string,unknown>};
// The same account-bound, leased provider check is used by the app and worker.
// Only the trusted server chooses worker=true; user JSON never reaches it.
export async function verifyPurchase(runtime:Runtime,rpc:BillingRPC,args:{userId:string;productId:string;token:string;catalog:Catalog;catalogHash:string;mode:"production"|"test";worker?:boolean}):Promise<VerificationResult>{
 const {provider,vault,secret,clock}=runtime;if(!provider||!vault)throw Error("native_billing_not_configured");
 const {userId,productId,token,catalog,catalogHash,mode}=args;
 const hash=await sha256(token),prefix=args.worker?"worker_":"";let leaseId:string|undefined;
 const fail=async()=>{if(leaseId)try{await rpc("fail",{p_token_hash:hash,p_lease_id:leaseId});}catch{}};
 try{
  const claim=await rpc(prefix+"claim",{p_token_hash:hash,p_product_id:productId,p_catalog_hash:catalogHash});
  if(claim.ok!==true||!UUID.test(claim.leaseId??""))return {http:claim.reason==="verification_busy"?409:403,body:{ok:false,reason:claim.reason??"verification_unavailable",status:"denied",active:false}};
  leaseId=claim.leaseId;
  const expected=await accountBinding(userId,secret);
  const receipt=assessReceipt(await provider.read(productId,token),productId,expected,catalog,clock());
  if(receipt.decision==="denied"||receipt.environment!==mode){await fail();return {http:403,body:{ok:false,reason:receipt.decision==="denied"?receipt.reason:"purchase_environment_mismatch",status:"denied",active:false}};}
  const {linkedPurchaseToken,...evidence}=receipt;
  const envelope=await vault.seal(token,tokenAAD(hash,userId,productId,mode));
  const stored=await rpc(prefix+"commit",{p_token_hash:hash,p_product_id:productId,p_lease_id:leaseId,p_catalog_hash:catalogHash,p_receipt:{...evidence,accountBinding:expected,tokenEnvelope:envelope,...(linkedPurchaseToken?{linkedTokenHash:await sha256(linkedPurchaseToken)}:{})}});
  if(stored.ok!==true){await fail();return {http:403,body:{ok:false,reason:stored.reason??"receipt_not_committed",status:"denied",active:false}};}
  if(receipt.decision==="pending")return {http:200,body:{ok:true,status:"pending",active:false}};
  if(receipt.decision!=="verified")return {http:200,body:{ok:true,status:"denied",active:false,reason:receipt.reason}};
  if(!receipt.acknowledged)await provider.acknowledge(productId,token);
  const final=await rpc(prefix+"acknowledged",{p_token_hash:hash,p_lease_id:leaseId,p_product_id:productId,p_catalog_hash:catalogHash});
  if(final.ok!==true){await fail();return {http:503,body:{ok:false,reason:"receipt_reconciliation_required",status:"pending",active:false}};}
  return {http:200,body:{ok:true,status:"verified",active:final.active===true,mode}};
 }catch{await fail();return {http:503,body:{ok:false,reason:"purchase_verification_unavailable",status:"pending",active:false}};}
}
