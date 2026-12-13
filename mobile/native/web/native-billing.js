/* Native purchase transport. Provider receipts are evidence, never access grants. */
(function(root){'use strict';
 const PRODUCTS=Object.freeze({monthly:'general_premium_monthly_google',annual:'general_premium_annual_google',three_day:'general_pass_3d_google',remove_ads:'general_remove_ads_google'});
 const ids=new Set(Object.values(PRODUCTS));
 const periods={monthly:'P1M',annual:'P1Y',three_day:'P3D',remove_ads:'lifetime'};
 const oneTime=plan=>plan==='three_day'||plan==='remove_ads';
 const allowed=(context,plan)=>plan==='remove_ads'?context?.removeAdsPurchasesEnabled===true:context?.purchasesEnabled===true;
 function bounded(operation){let timer;return Promise.race([Promise.resolve(operation),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('google_play_billing_timeout')),20000);})]).finally(()=>clearTimeout(timer));}
 function validContext(value){return value?.ok===true&&['test','production'].includes(value.mode)&&typeof value.purchasesEnabled==='boolean'&&/^[0-9a-f]{64}$/.test(value.obfuscatedAccountId||'')&&value.catalog&&typeof value.catalog==='object';}
 function sameMode(nativeMode,context){return ['test','production'].includes(nativeMode)&&context?.mode===nativeMode;}
 function supportedModes(value){
  const mode=value?.purchaseMode;
  if(!['disabled','test','production'].includes(mode))return null;
  // Old bridges advertise one mode only. Missing capability metadata must not
  // give an old production bridge permission to select a test context.
  const fallback=mode==='disabled'?[]:[mode],modes=value.supportedPurchaseModes;
  if(modes===undefined)return fallback;
  if(!Array.isArray(modes)||new Set(modes).size!==modes.length)return null;
  if(mode==='disabled')return modes.length===0?[]:null;
  if(!modes.includes(mode)||[...modes].some(item=>item!=='test'&&item!=='production'))return null;
  if(mode==='test')return modes.length===1?['test']:null;
  return modes.includes('test')?['production','test']:['production'];
 }
 function selectProducts(products,context){
  if(!Array.isArray(products)||!validContext(context))return [];
  const result=[];
  for(const [plan,productId] of Object.entries(PRODUCTS)){
   const config=context.catalog[plan];
   if(!config||config.productId!==productId)continue;
   const matches=products.filter(item=>item?.id===productId&&item.type===(oneTime(plan)?'inapp':'subs'));
   if(matches.length!==1||!Array.isArray(matches[0].offers))continue;
   const offers=matches[0].offers.filter(offer=>{
    const key=oneTime(plan)?'purchaseOptionId':'basePlanId';
    return typeof config[key]==='string'&&config[key].length>0&&offer?.[key]===config[key]&&
     typeof offer.offerToken==='string'&&offer.offerToken.length>0&&offer.offerToken.length<=4096&&
     typeof offer.formattedPrice==='string'&&offer.formattedPrice.trim().length>0&&offer.formattedPrice.length<=128&&
     /^[A-Z]{3}$/.test(offer.currency||'')&&offer.billingPeriod===periods[plan];
   });
   if(offers.length===1)result.push(Object.freeze({plan,productId,...offers[0]}));
  }
  return result;
 }
 function receipt(value){return value&&typeof value==='object'&&ids.has(value.productId)&&
  typeof value.purchaseToken==='string'&&/^[!-~]{8,4096}$/.test(value.purchaseToken)&&
  value.quantity===1&&['purchased','pending'].includes(value.state);}
 function create({plugin,request,session,ensure,beforePurchase=()=>Promise.resolve(0),checkPurchase=()=>{},changed=()=>{},activity=()=>{}}){
  let context=null,catalog=[],owner=null,enabled=false,removeAdsEnabled=false,purchaseAttempt=null,restoring=null,nativeMode='disabled',generation=0;
  const inflight=new Map(),verificationWaiters=[];let verifying=0;
  function acquireVerification(){
   if(verifying<3){verifying++;return Promise.resolve();}
   return new Promise(resolve=>verificationWaiters.push(resolve));
  }
  function releaseVerification(){
   const next=verificationWaiters.shift();if(next)next();else verifying--;
  }
  function sameOwner(snapshot){const current=session();return snapshot&&current&&current.token===snapshot.token&&current.refresh===snapshot.refresh;}
  async function signedRequest(body,snapshot){
   if(!sameOwner(snapshot))throw Error('session_changed');
   const value=await request(body,snapshot.token);
   if(!sameOwner(snapshot))throw Error('session_changed');
   return value;
  }
  async function load(){
   const revision=++generation;
   enabled=false;removeAdsEnabled=false;context=null;catalog=[];owner=null;nativeMode='disabled';
   if(!plugin)throw Error('native_billing_unavailable');
   if(!await ensure())throw Error('login_required');
   const snapshot=session();if(!snapshot)throw Error('login_required');
   const readiness=await bounded(plugin.readiness());
   if(readiness?.platform!=='google_play')throw Error('native_billing_unavailable');
    const readyModes=supportedModes(readiness);
   const value=await signedRequest({action:'context'},snapshot);
   if(revision!==generation)throw Error('billing_context_changed');
   if(!validContext(value))throw Error('billing_context_unavailable');
    if(value.active===true){context=value;owner=snapshot;return {catalog:[],active:true,buildPurchaseMode:readiness.purchaseMode,purchaseMode:readyModes?.includes(value.mode)?value.mode:'disabled',purchasesEnabled:false,removeAdsPurchasesEnabled:false,entitlementGranted:false};}
   const found=await bounded(plugin.queryProducts());
   if(!sameOwner(snapshot))throw Error('session_changed');
   if(revision!==generation)throw Error('billing_context_changed');
   context=value;owner=snapshot;catalog=selectProducts(found?.products,value);
    const productModes=supportedModes(found);
    const sameCapabilities=readyModes&&productModes&&readiness.purchaseMode===found.purchaseMode&&readyModes.join(',')===productModes.join(',');
    // A production binary can select test only when BOTH native responses
    // explicitly advertise that capability and this account's server context
    // selects it. Never retry a rejected test context as production.
    nativeMode=sameCapabilities&&readyModes.includes(value.mode)?value.mode:'disabled';
   const bridgeEnabled=readiness.purchasesEnabled===true&&found?.purchasesEnabled===true&&sameMode(nativeMode,value);
   enabled=bridgeEnabled&&value.purchasesEnabled===true;
   removeAdsEnabled=bridgeEnabled&&value.removeAdsPurchasesEnabled===true;
    return {catalog:[...catalog],active:false,buildPurchaseMode:readiness.purchaseMode,purchaseMode:nativeMode,purchasesEnabled:enabled,removeAdsPurchasesEnabled:removeAdsEnabled,passRepurchasePending:value.passRepurchasePending===true,entitlementGranted:false};
  }
  async function purchase(productId,{signal}={}){
   // Closing an offer revokes only checkout work that has not reached Play.
   // A purchase already handed to the store still completes through receipts.
   const checkCancelled=()=>{if(signal?.aborted===true)throw Error('purchase_cancelled');};
   checkCancelled();
   if(purchaseAttempt||restoring)throw Error('purchase_already_in_progress');
   if((!enabled&&!removeAdsEnabled)||!context||!sameOwner(owner))throw Error('native_purchase_release_not_approved');
   const selected=catalog.find(item=>item.productId===productId);
   if(!selected)throw Error('product_catalog_unavailable');
   if(!(selected.plan==='remove_ads'?removeAdsEnabled:enabled))throw Error('native_purchase_release_not_approved');
   const snapshot=owner,loaded=context,mode=nativeMode,revision=generation;
   const attempt={launched:false};purchaseAttempt=attempt;activity({busy:true,kind:'purchase'});
   try{
    const ageRevision=await beforePurchase();
    checkCancelled();
    // Obtain fresh server binding and gate at action time. Never accept an
    // identity supplied by a URL or infer identity from a receipt alone.
    const fresh=await signedRequest({action:'context'},snapshot);
    checkCancelled();
    if(purchaseAttempt!==attempt||revision!==generation||loaded!==context)throw Error('billing_context_changed');
    if(selected.plan==='three_day'&&fresh?.passRepurchasePending===true)
      throw Error('pass_repurchase_pending');
    if(!validContext(fresh)||!allowed(fresh,selected.plan)||fresh.active===true||!sameMode(mode,fresh)||fresh.mode!==loaded.mode||
       fresh.obfuscatedAccountId!==loaded.obfuscatedAccountId||
       selectProducts([{id:selected.productId,type:oneTime(selected.plan)?'inapp':'subs',offers:[selected]}],fresh).length!==1)
      throw Error('billing_context_changed');
    checkPurchase(ageRevision);
    checkCancelled();
    const result=await bounded(plugin.purchase({productId:selected.productId,offerToken:selected.offerToken,obfuscatedAccountId:fresh.obfuscatedAccountId,billingMode:fresh.mode}));
    if(purchaseAttempt===attempt){
     if(result?.responseCode===0)attempt.launched=true;
     else {purchaseAttempt=null;activity({busy:false,kind:'purchase'});}
    }
    return {responseCode:result?.responseCode,entitlementGranted:false};
   }catch(error){if(purchaseAttempt===attempt)purchaseAttempt=null;activity({busy:!!purchaseAttempt,kind:'purchase'});throw error;}
  }
  async function verify(values){
   if(!await ensure())throw Error('login_required');
   const snapshot=session();if(!snapshot)throw Error('login_required');
   let pending=false;const unique=new Map();
   for(const value of Array.isArray(values)?values:[]){
    if(!receipt(value))continue;
    if(value.state==='pending'){pending=true;continue;}
    const key=value.productId+':'+value.purchaseToken;
    if(!unique.has(key))unique.set(key,value);
   }
   const outcomes=await Promise.allSettled([...unique].map(async([key,value])=>{
    const prior=inflight.get(key);
    if(prior&&prior.owner.token===snapshot.token&&prior.owner.refresh===snapshot.refresh)
     return {status:await prior.promise,performed:false};
    const operation=(async()=>{
     await acquireVerification();
     try{
      const data=await signedRequest({action:'verify',productId:value.productId,purchaseToken:value.purchaseToken},snapshot);
      if(data?.ok!==true||!['verified','pending'].includes(data.status))throw Error('purchase_verification_unavailable');
      // Progress can request a fresh membership read while other receipts are
      // still being checked. It never grants access or finishes the restore.
      changed({status:data.status});return data.status;
     }finally{releaseVerification();}
    })();
    const task={owner:snapshot,promise:operation};inflight.set(key,task);
    try{return {status:await operation,performed:true};}
    finally{if(inflight.get(key)===task)inflight.delete(key);}
   }));
   // An old receipt must not prevent a current receipt from reaching the
   // server. Keep the restore/purchase reservation until every item settles.
   const failed=outcomes.find(result=>result.status==='rejected');if(failed)throw failed.reason;
   const accepted=outcomes.map(result=>result.value);
   return {verifiedRequests:accepted.filter(result=>result.performed).length,
    pending:pending||accepted.some(result=>result.status==='pending'),entitlementGranted:false};
  }
  async function restore(){
   if(restoring)return restoring;
   // A restore snapshot taken before native launch must not release an app
   // purchase that is still refreshing its context or opening the Play panel.
   if(purchaseAttempt&&!purchaseAttempt.launched)throw Error('purchase_already_in_progress');
   const restoringAttempt=purchaseAttempt;activity({busy:true,kind:'restore'});
   restoring=(async()=>{
    if(!plugin)throw Error('native_billing_unavailable');
    if(!await ensure())throw Error('login_required');
    const snapshot=session();
    const result=await bounded(plugin.restore());
    if(!sameOwner(snapshot))throw Error('session_changed');
    const verified=await verify(result?.purchases);
    // A receipt query alone cannot prove that the Play payment panel closed.
    // The native gate also checks the activity lifecycle and attempt identity.
    const purchaseFlowFinished=result?.purchaseFlowFinished===true;
    if(purchaseFlowFinished&&purchaseAttempt===restoringAttempt)purchaseAttempt=null;
    return {...verified,purchaseFlowFinished};
   })();
   try{return await restoring;}finally{restoring=null;activity({busy:!!purchaseAttempt,kind:'restore'});}
  }
  async function handleEvent(value){
   purchaseAttempt=null;
   try{
    if(value?.cancelled===true||value?.responseCode===1)return {cancelled:true,entitlementGranted:false};
    if(value?.responseCode!==0)throw Error('purchase_not_completed');
    return await verify(value.purchases);
   }finally{activity({busy:false,kind:'purchase'});}
  }
  return Object.freeze({load,purchase,restore,handleEvent,isBusy:()=>Boolean(purchaseAttempt||restoring)});
 }
 const api=Object.freeze({PRODUCTS,selectProducts,validContext,receipt,create});
 root.VQNativeBilling=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
