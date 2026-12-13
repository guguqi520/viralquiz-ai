import {accountBinding,assessReceipt,catalogFrom,HASH,object,planFor,PRODUCTS,providerAccount,sha256,TOKEN,UUID} from "./policy.ts";
import {assertToken,notificationAAD,tokenAAD} from "./crypto.ts";
import {consumeExpiredPass} from "./consumption.ts";
import {parseNotification} from "./rtdn.ts";
import type {Runtime} from "./runtime.ts";
import {verifyPurchase} from "./verification.ts";
// A subscription RTDN is only a signal. An explicit REVOKED event can fence
// its exact latest order only when the freshly fetched provider state is also
// expired at that event time. A delayed event about an older renewal cannot
// revoke a newer current order; the exact-order voided scan handles that case.
export function explicitRevokedOrder(message:{kind:string;notificationType?:number;eventAt:string},body:unknown):string|null{
 if(message.kind!=="subscription"||message.notificationType!==12||!object(body)||body.subscriptionState!=="SUBSCRIPTION_STATE_EXPIRED"||
  !Array.isArray(body.lineItems)||body.lineItems.length!==1)return null;
 const item=body.lineItems[0],eventAt=Date.parse(message.eventAt),expiry=Date.parse(item?.expiryTime);
 return typeof item?.latestSuccessfulOrderId==="string"&&/^GPA\.[A-Za-z0-9.-]{5,128}$/.test(item.latestSuccessfulOrderId)&&
  Number.isFinite(eventAt)&&Number.isFinite(expiry)&&Math.abs(eventAt-expiry)<=5000?item.latestSuccessfulOrderId:null;
}
export async function parseVoidedPage(value:unknown,now:number){
 if(!object(value)||(value.voidedPurchases!=null&&!Array.isArray(value.voidedPurchases)))throw Error("invalid_voided_page");
 const records=value.voidedPurchases??[];if(records.length>100)throw Error("invalid_voided_page");
 const next=value.tokenPagination?.nextPageToken;
 if(next!=null&&(typeof next!=="string"||!/^[\x21-\x7e]{1,8192}$/.test(next)))throw Error("invalid_voided_pagination");
 const entries=[];
 for(const v of records){
  if(!object(v)||v.kind!=="androidpublisher#voidedPurchase"||typeof v.purchaseToken!=="string"||!TOKEN.test(v.purchaseToken)||typeof v.orderId!=="string"||!/^GPA\.[A-Za-z0-9.-]{5,128}$/.test(v.orderId)||typeof v.voidedTimeMillis!=="string"||!/^\d{1,16}$/.test(v.voidedTimeMillis)||!Number.isSafeInteger(Number(v.voidedTimeMillis))||Number(v.voidedTimeMillis)<=0||Number(v.voidedTimeMillis)>now+300000||![0,1,2].includes(v.voidedSource)||!Number.isInteger(v.voidedReason)||v.voidedReason<0||v.voidedReason>8||(v.voidedQuantity!=null&&(!Number.isSafeInteger(v.voidedQuantity)||v.voidedQuantity<1)))throw Error("invalid_voided_record");
  entries.push({orderId:v.orderId,tokenHash:await sha256(v.purchaseToken),voidedAt:new Date(Number(v.voidedTimeMillis)).toISOString(),reason:v.voidedReason===7?"chargeback":"voided_order",providerReason:v.voidedReason,providerSource:v.voidedSource,...(v.voidedQuantity!=null?{quantity:v.voidedQuantity}:{})});
 }
 return {entries,nextPageToken:next??null};
}
export async function runReconciliation(runtime:Runtime){
 const {provider,vault,worker,clock}=runtime;
 if(!runtime.configured||!provider||!vault||runtime.env("GOOGLE_PLAY_RECONCILIATION_ENABLED")!=="true")throw Error("reconciliation_not_configured");
 const settings=await worker("context"),catalog=catalogFrom(settings.catalog);
 if(settings.workerEnabled!==true||!catalog||!HASH.test(settings.catalogHash??""))throw Error("reconciliation_not_ready");
 const deadline=clock()+45000,counts={scannedPages:0,notifications:0,quarantinedNotifications:0,receipts:0,consumedPasses:0,failures:0};
 let scan:any;
 try{
  scan=await worker("scan_claim");
  if(scan.ok===true){
   if(!UUID.test(scan.leaseId??""))throw Error("invalid_scan_lease");
   const page=await parseVoidedPage(await provider.scanVoidedPage(Date.parse(scan.start),Date.parse(scan.end),scan.pageToken??undefined),clock());
   if(page.nextPageToken&&page.nextPageToken===scan.pageToken)throw Error("repeated_voided_page");
   const committed=await worker("scan_page",{leaseId:scan.leaseId,...page});if(committed.ok!==true)throw Error("voided_page_not_committed");counts.scannedPages++;
  }else if(scan.reason!=="scan_busy")throw Error("voided_scan_blocked");
 }catch{counts.failures++;if(UUID.test(scan?.leaseId??""))try{await worker("scan_fail",{leaseId:scan.leaseId});}catch{}}
 // RTDN conveys a token, never positive payment authority. Resolve its owner
 // from Google's current API, then re-read under the normal verification lease.
 for(let n=0;n<4&&clock()<deadline;n++){
  let job:any;
  try{
   job=await worker("notification_claim");if(job.ok!==true||!job.notification)break;
   const j=job.notification;if(!UUID.test(j.leaseId??""))throw Error("invalid_notification_lease");
   const canonical=await vault.open(j.envelope,notificationAAD(j.subscription,j.id));
   if(await sha256(canonical)!==j.digest)throw Error("notification_digest_mismatch");
   const message=await parseNotification({subscription:j.subscription,message:{messageId:j.id,data:btoa(String.fromCharCode(...new TextEncoder().encode(canonical)))}},j.subscription,clock());
   let completed=false;
   if(message.kind==="voided"){
    const state=await worker("order_fenced",{orderId:message.orderId,tokenHash:await sha256(message.token!)});completed=state.fenced===true;
   }else if(message.kind==="subscription"||message.kind==="one_time"){
    const token=message.token!,body=await provider.read(message.productId??PRODUCTS.monthly,token);
    const productId=message.kind==="one_time"?message.productId:Array.isArray(body?.lineItems)&&body.lineItems.length===1?body.lineItems[0]?.productId:null;
    const binding=providerAccount(body,productId)?.binding;
    const mode=body?.testPurchase!=null||body?.testPurchaseContext!=null?"test":"production";
    if(!planFor(productId)||!HASH.test(binding??""))throw Error("unapproved_notification_receipt");
    // A provider-validated test marker alone cannot admit a new purchase after
    // approval closes. Existing receipts are identified by the exact token,
    // owner, product and encrypted token, never just an old account binding.
    const evidence=assessReceipt(body,productId,binding!,catalog,clock());
    if(evidence.decision==="denied"||evidence.environment!==mode)throw Error("invalid_notification_receipt");
    const resolution={accountBinding:binding,tokenHash:await sha256(token),productId,mode,testModeEnabled:runtime.env("GOOGLE_PLAY_TEST_MODE")==="true"};
    const owner=await worker("resolve",resolution);
    if(mode==="test"&&owner.ok===false&&owner.reason==="test_intake_closed"){
     // This is retained for review, not acknowledged as processed payment
     // evidence. SQL rechecks the lease and closure, including a concurrent
     // receipt admission, before removing it from the automatic retry queue.
     const review=await worker("notification_review",{...resolution,testModeEnabled:runtime.env("GOOGLE_PLAY_TEST_MODE")==="true",subscription:j.subscription,id:j.id,leaseId:j.leaseId,observedAt:evidence.observedAt});
     if(review.ok!==true||review.status!=="manual_review")throw Error("notification_review_not_committed");
     counts.quarantinedNotifications++;continue;
    }
    if(owner.ok!==true||!UUID.test(owner.userId??"")||await accountBinding(owner.userId,runtime.secret)!==binding)throw Error("notification_owner_unresolved");
    if(mode==="test"){
     if(owner.maintenance===true){
      const stored=assertToken(await vault.open(owner.envelope,tokenAAD(resolution.tokenHash,owner.userId,productId,mode)));
      if(stored!==token)throw Error("notification_token_mismatch");
     }else if(runtime.env("GOOGLE_PLAY_TEST_MODE")!=="true")throw Error("test_intake_closed");
    }
    const revokedOrder=explicitRevokedOrder(message,body);
    if(revokedOrder){
     const revoked=await runtime.revokeAdOrder(revokedOrder,resolution.tokenHash);
     if(revoked.ok!==true)throw Error("revocation_not_committed");
    }
    const selectedHash=productId===PRODUCTS.remove_ads?settings.removeAdsCatalogHash:settings.catalogHash;
    if(!HASH.test(selectedHash??""))throw Error("unapproved_notification_catalog");
    const result=await verifyPurchase(runtime,runtime.billing(owner.userId),{userId:owner.userId,productId,token,catalog,catalogHash:selectedHash,mode,worker:true});
    completed=result.http===200||result.body.reason==="receipt_suppressed";
   }
   if(!completed)throw Error("notification_requires_retry");
   const done=await worker("notification_done",{subscription:j.subscription,id:j.id,leaseId:j.leaseId});if(done.ok!==true)throw Error("notification_lease_expired");counts.notifications++;
  }catch{counts.failures++;const j=job?.notification;if(j)try{await worker("notification_fail",{subscription:j.subscription,id:j.id,leaseId:j.leaseId});}catch{}else break;}
 }
 if(clock()<deadline){
  const due=await worker("due");if(due.ok!==true||!Array.isArray(due.purchases)||due.purchases.length>4)throw Error("invalid_due_receipts");
  for(const item of due.purchases){
   if(clock()>=deadline)break;
   try{
    if(!UUID.test(item.userId??"")||!HASH.test(item.tokenHash??"")||!planFor(item.productId)||!["production","test"].includes(item.mode)||(item.mode==="test"&&item.maintenance!==true))throw Error("invalid_due_receipt");
    const token=assertToken(await vault.open(item.envelope,tokenAAD(item.tokenHash,item.userId,item.productId,item.mode)));
    if(await sha256(token)!==item.tokenHash)throw Error("token_fingerprint_mismatch");
    const selectedHash=item.productId===PRODUCTS.remove_ads?settings.removeAdsCatalogHash:settings.catalogHash;
    if(!HASH.test(selectedHash??""))throw Error("unapproved_receipt_catalog");
    const args={userId:item.userId,token,catalog,catalogHash:selectedHash,mode:item.mode as "production"|"test"};
    if(item.productId===PRODUCTS.three_day&&item.acknowledged===true&&Date.parse(item.periodEnd)<=clock()){
     if(await consumeExpiredPass(runtime,runtime.billing(item.userId),args)){counts.consumedPasses++;continue;}
    }
    const result=await verifyPurchase(runtime,runtime.billing(item.userId),{...args,productId:item.productId,worker:true});if(result.http!==200)throw Error("receipt_requires_retry");counts.receipts++;
   }catch{counts.failures++;if(HASH.test(item.tokenHash??""))try{await worker("receipt_failed",{tokenHash:item.tokenHash});}catch{}}
  }
 }
 return {ok:true,...counts};
}
