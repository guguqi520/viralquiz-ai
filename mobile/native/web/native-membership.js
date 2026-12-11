/* Preserve authoritative access reads; restore is a bounded recovery step. */
(function(root){'use strict';
 async function read(authoritative,restore,{timeoutMs=8000}={}){
  try{return await authoritative();}
  catch(original){
   if(typeof restore!=='function')throw original;
   let timer;
   try{
    await Promise.race([Promise.resolve().then(restore),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('native_restore_timeout')),timeoutMs);})]);
   }catch{throw original;}finally{clearTimeout(timer);}
   // Verification or a client callback is never permission. A fresh server
   // entitlement check must succeed before the player can receive a question.
   return authoritative();
  }
 }
 const api=Object.freeze({read});root.VQNativeMembership=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
