import {accountBinding,assessReceipt,type Catalog,providerAccount,type Receipt,sha256,UUID} from "./policy.ts";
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
  const workerApproval=()=>args.worker?{p_receipt:{environment:mode,testModeEnabled:runtime.env("GOOGLE_PLAY_TEST_MODE")==="true"}}:{};
  const claim=await rpc(prefix+"claim",{p_token_hash:hash,p_product_id:productId,p_catalog_hash:catalogHash,...workerApproval()});
  if(claim.ok!==true||!UUID.test(claim.leaseId??""))return {http:claim.reason==="verification_busy"?409:403,body:{ok:false,reason:claim.reason??"verification_unavailable",status:"denied",active:false}};
  leaseId=claim.leaseId;
  const expected=await accountBinding(userId,secret);
  const body=await provider.read(productId,token),identity=providerAccount(body,productId);
  let receipt=assessReceipt(body,productId,expected,catalog,clock());
  if(receipt.decision==="denied"||receipt.environment!==mode){await fail();return {http:403,body:{ok:false,reason:receipt.decision==="denied"?receipt.reason:"purchase_environment_mismatch",status:"denied",active:false}};}
  if(identity?.restoreOnAcknowledgement){
   // Resolve only Google's prior account binding through the private durable
   // mapping. A known old token must also have the same owner/product/mode.
   const previousHash=await sha256(identity.expiredPurchaseToken!);
   if(previousHash===hash){await fail();return {http:403,body:{ok:false,reason:"invalid_resubscription_context",status:"denied",active:false}};}
   const owner=await runtime.worker(mode==="test"?"resolve_prior":"resolve",{accountBinding:expected,tokenHash:previousHash,productId,mode,...(mode==="test"?{currentTokenHash:hash,testModeEnabled:runtime.env("GOOGLE_PLAY_TEST_MODE")==="true"}:{})});
   if(owner.ok!==true||owner.userId!==userId){await fail();return {http:403,body:{ok:false,reason:"resubscription_owner_unresolved",status:"denied",active:false}};}
  }
  const envelope=await vault.seal(token,tokenAAD(hash,userId,productId,mode));
  const commit=async(current:Receipt)=>{
   const {linkedPurchaseToken,...evidence}=current;
   return rpc(prefix+"commit",{p_token_hash:hash,p_product_id:productId,p_lease_id:leaseId,p_catalog_hash:catalogHash,p_receipt:{...evidence,accountBinding:expected,tokenEnvelope:envelope,...(args.worker?{testModeEnabled:runtime.env("GOOGLE_PLAY_TEST_MODE")==="true"}:{}),...(linkedPurchaseToken?{linkedTokenHash:await sha256(linkedPurchaseToken)}:{})}});
  };
  let stored=await commit(receipt);
  if(stored.ok!==true){await fail();return {http:403,body:{ok:false,reason:stored.reason??"receipt_not_committed",status:"denied",active:false}};}
  if(receipt.decision==="pending")return {http:200,body:{ok:true,status:"pending",active:false}};
  if(receipt.decision!=="verified")return {http:200,body:{ok:true,status:"denied",active:false,reason:receipt.reason}};
  if(identity?.restoreOnAcknowledgement){
   // The context disappears on acknowledgement. Persist its verified owner
   // first, then ask Google to retain the non-PII binding on the new purchase.
   try{await provider.acknowledge(productId,token,expected);}catch{/* A re-read can recover a lost success response. */}
   const current=await provider.read(productId,token),currentIdentity=providerAccount(current,productId);
   const confirmed=assessReceipt(current,productId,expected,catalog,clock());
   if(!currentIdentity||currentIdentity.restoreOnAcknowledgement||confirmed.decision==="denied"||confirmed.environment!==mode||(confirmed.decision==="verified"&&!confirmed.acknowledged)){
    await fail();return {http:503,body:{ok:false,reason:"resubscription_reconciliation_required",status:"pending",active:false}};
   }
   // Expiry, revocation or a changed period/order during the provider call is
   // committed as the latest evidence before any access can be reported.
   stored=await commit(confirmed);
   if(stored.ok!==true){await fail();return {http:503,body:{ok:false,reason:"receipt_reconciliation_required",status:"pending",active:false}};}
   receipt=confirmed;
   if(receipt.decision==="pending")return {http:200,body:{ok:true,status:"pending",active:false}};
   if(receipt.decision!=="verified")return {http:200,body:{ok:true,status:"denied",active:false,reason:receipt.reason}};
  }else if(!receipt.acknowledged)await provider.acknowledge(productId,token);
  const final=await rpc(prefix+"acknowledged",{p_token_hash:hash,p_lease_id:leaseId,p_product_id:productId,p_catalog_hash:catalogHash,...workerApproval()});
  if(final.ok!==true){await fail();return {http:503,body:{ok:false,reason:"receipt_reconciliation_required",status:"pending",active:false}};}
  return {http:200,body:{ok:true,status:"verified",active:final.active===true,mode,...(typeof final.isAdFree==="boolean"?{isAdFree:final.isAdFree}:{})}};
 }catch{await fail();return {http:503,body:{ok:false,reason:"purchase_verification_unavailable",status:"pending",active:false}};}
}
