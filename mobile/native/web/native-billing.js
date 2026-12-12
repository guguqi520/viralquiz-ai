/* Native purchase transport. Provider receipts are evidence, never access grants. */
(function(root){'use strict';
 const PRODUCTS=Object.freeze({monthly:'general_premium_monthly_google',annual:'general_premium_annual_google',three_day:'general_pass_3d_google'});
 const ids=new Set(Object.values(PRODUCTS));
 const periods={monthly:'P1M',annual:'P1Y',three_day:'P3D'};
 function bounded(operation){let timer;return Promise.race([Promise.resolve(operation),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('google_play_billing_timeout')),20000);})]).finally(()=>clearTimeout(timer));}
 function validContext(value){return value?.ok===true&&['test','production'].includes(value.mode)&&typeof value.purchasesEnabled==='boolean'&&/^[0-9a-f]{64}$/.test(value.obfuscatedAccountId||'')&&value.catalog&&typeof value.catalog==='object';}
 function sameMode(nativeMode,context){return ['test','production'].includes(nativeMode)&&context?.mode===nativeMode;}
 function selectProducts(products,context){
  if(!Array.isArray(products)||!validContext(context))return [];
  const result=[];
  for(const [plan,productId] of Object.entries(PRODUCTS)){
   const config=context.catalog[plan];
   if(!config||config.productId!==productId)continue;
   const matches=products.filter(item=>item?.id===productId&&item.type===(plan==='three_day'?'inapp':'subs'));
   if(matches.length!==1||!Array.isArray(matches[0].offers))continue;
   const offers=matches[0].offers.filter(offer=>{
    const key=plan==='three_day'?'purchaseOptionId':'basePlanId';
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
 function create({plugin,request,session,ensure,changed=()=>{}}){
  let context=null,catalog=[],owner=null,enabled=false,purchaseAttempt=null,restoring=null,nativeMode='disabled',generation=0;
  const inflight=new Map();
  function sameOwner(snapshot){const current=session();return snapshot&&current&&current.token===snapshot.token&&current.refresh===snapshot.refresh;}
  async function signedRequest(body,snapshot){
   if(!sameOwner(snapshot))throw Error('session_changed');
   const value=await request(body,snapshot.token);
   if(!sameOwner(snapshot))throw Error('session_changed');
   return value;
  }
  async function load(){
   const revision=++generation;
   enabled=false;context=null;catalog=[];owner=null;nativeMode='disabled';
   if(!plugin)throw Error('native_billing_unavailable');
   if(!await ensure())throw Error('login_required');
   const snapshot=session();if(!snapshot)throw Error('login_required');
   const readiness=await bounded(plugin.readiness());
   if(readiness?.platform!=='google_play')throw Error('native_billing_unavailable');
   const value=await signedRequest({action:'context'},snapshot);
   if(revision!==generation)throw Error('billing_context_changed');
   if(!validContext(value))throw Error('billing_context_unavailable');
   if(value.active===true){context=value;owner=snapshot;return {catalog:[],active:true,purchaseMode:readiness.purchaseMode,purchasesEnabled:false,entitlementGranted:false};}
   const found=await bounded(plugin.queryProducts());
   if(!sameOwner(snapshot))throw Error('session_changed');
   if(revision!==generation)throw Error('billing_context_changed');
   context=value;owner=snapshot;catalog=selectProducts(found?.products,value);
   nativeMode=readiness.purchaseMode;
   enabled=readiness.purchasesEnabled===true&&found?.purchasesEnabled===true&&value.purchasesEnabled===true&&
    sameMode(nativeMode,value)&&found.purchaseMode===nativeMode;
   return {catalog:[...catalog],active:false,purchaseMode:nativeMode,purchasesEnabled:enabled,passRepurchasePending:value.passRepurchasePending===true,entitlementGranted:false};
  }
  async function purchase(productId){
   if(purchaseAttempt||restoring)throw Error('purchase_already_in_progress');
   if(!enabled||!context||!sameOwner(owner))throw Error('native_purchase_release_not_approved');
   const selected=catalog.find(item=>item.productId===productId);
   if(!selected)throw Error('product_catalog_unavailable');
   const snapshot=owner,loaded=context,mode=nativeMode,revision=generation;
   const attempt={launched:false};purchaseAttempt=attempt;
   try{
    // Obtain fresh server binding and gate at action time. Never accept an
    // identity supplied by a URL or infer identity from a receipt alone.
    const fresh=await signedRequest({action:'context'},snapshot);
    if(purchaseAttempt!==attempt||revision!==generation||loaded!==context)throw Error('billing_context_changed');
    if(selected.plan==='three_day'&&fresh?.passRepurchasePending===true)
      throw Error('pass_repurchase_pending');
    if(!validContext(fresh)||fresh.purchasesEnabled!==true||fresh.active===true||!sameMode(mode,fresh)||fresh.mode!==loaded.mode||
       fresh.obfuscatedAccountId!==loaded.obfuscatedAccountId||
       selectProducts([{id:selected.productId,type:selected.plan==='three_day'?'inapp':'subs',offers:[selected]}],fresh).length!==1)
      throw Error('billing_context_changed');
    const result=await bounded(plugin.purchase({productId:selected.productId,offerToken:selected.offerToken,obfuscatedAccountId:fresh.obfuscatedAccountId,billingMode:fresh.mode}));
    if(purchaseAttempt===attempt){
     if(result?.responseCode===0)attempt.launched=true;
     else purchaseAttempt=null;
    }
    return {responseCode:result?.responseCode,entitlementGranted:false};
   }catch(error){if(purchaseAttempt===attempt)purchaseAttempt=null;throw error;}
  }
  async function verify(values){
   if(!await ensure())throw Error('login_required');
   const snapshot=session();if(!snapshot)throw Error('login_required');
   let count=0,pending=false;
   for(const value of Array.isArray(values)?values:[]){
    if(!receipt(value))continue;
    if(value.state==='pending'){pending=true;continue;}
    const key=value.productId+':'+value.purchaseToken;
    if(inflight.has(key)){await inflight.get(key);continue;}
    const operation=(async()=>{
     const data=await signedRequest({action:'verify',productId:value.productId,purchaseToken:value.purchaseToken},snapshot);
     if(data?.ok!==true||!['verified','pending'].includes(data.status))throw Error('purchase_verification_unavailable');
     if(data.status==='pending')pending=true;
     // Even a valid provider response never sets membership in browser state.
     // Existing member-status/content endpoints remain authoritative.
     changed({status:data.status});
    })();
    inflight.set(key,operation);
    try{await operation;count++;}finally{inflight.delete(key);}
   }
   return {verifiedRequests:count,pending,entitlementGranted:false};
  }
  async function restore(){
   if(restoring)return restoring;
   // A restore snapshot taken before native launch must not release an app
   // purchase that is still refreshing its context or opening the Play panel.
   if(purchaseAttempt&&!purchaseAttempt.launched)throw Error('purchase_already_in_progress');
   const restoringAttempt=purchaseAttempt;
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
   try{return await restoring;}finally{restoring=null;}
  }
  async function handleEvent(value){
   purchaseAttempt=null;
   if(value?.cancelled===true||value?.responseCode===1)return {cancelled:true,entitlementGranted:false};
   if(value?.responseCode!==0)throw Error('purchase_not_completed');
   return verify(value.purchases);
  }
  return Object.freeze({load,purchase,restore,handleEvent});
 }
 const api=Object.freeze({PRODUCTS,selectProducts,validContext,receipt,create});
 root.VQNativeBilling=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
