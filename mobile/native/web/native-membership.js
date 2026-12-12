/* Preserve authoritative access reads; restore is a bounded recovery step. */
(function(root){'use strict';
 async function read(authoritative,restore,{timeoutMs=8000,subscribe,scope}={}){
  // Bind the whole read, including its initial request, to this account scope.
  // Android's memory scope survives only its own authenticated refresh;
  // signing out, choosing another account or leaving the page invalidates it.
  const owner=typeof scope==='function'?scope():undefined;
  function current(){
   if(typeof scope!=='function')return true;
   try{
    const value=scope();
    return owner!=null&&value!=null&&(owner===value||
     (typeof owner==='object'&&typeof value==='object'&&owner.token===value.token&&owner.refresh===value.refresh));
   }catch{return false;}
  }
  try{
   const value=await authoritative();if(!current())throw Error('session_changed');return value;
  }catch(original){
   if(typeof restore!=='function')throw original;
   if(!current())throw original;
   return new Promise((resolve,reject)=>{
    let settled=false,restoreDone=false,reading=false,dirty=false,unsubscribe=null,timer;
    function finish(ok,value){
     if(settled)return;settled=true;clearTimeout(timer);
     try{unsubscribe?.();}catch{}
     if(ok)resolve(value);else reject(original);
    }
    async function check(){
     if(settled)return;
     if(!current()){finish(false);return;}
     dirty=true;if(reading)return;reading=true;
     try{
      while(dirty&&!settled){
       dirty=false;
       try{
        const value=await authoritative();
        // Only this new protected server read can release Checking. A Play
        // callback, successful restore or late response from another scope cannot.
        if(!current())finish(false);
        // A later receipt event or completed restore supersedes a read that
        // was already running. Its allowed response cannot skip the final
        // protected read after that event.
        else if(!dirty)finish(true,value);
       }catch{if(!current())finish(false);}
      }
     }finally{
      reading=false;if(restoreDone&&!settled)finish(false);
     }
    }
    function complete(error){
     if(settled)return;restoreDone=true;clearTimeout(timer);
     if(!current()||(typeof scope!=='function'&&['session_changed','stale_session','login_required'].includes(error?.message))){finish(false);return;}
     // An unrelated old receipt may have failed. Recheck the authoritative
     // server after the whole restore settles rather than treating that error
     // as proof that the current subscription cannot provide access.
     void check();
    }
    timer=setTimeout(()=>finish(false),timeoutMs);
    try{const stop=subscribe?.(check);if(typeof stop==='function')unsubscribe=stop;}
    catch{finish(false);}
    if(settled){try{unsubscribe?.();}catch{}return;}
    // The rejection handler stays attached even after an early successful
    // read, so finishing the UI never abandons the full restore or its locks.
    Promise.resolve().then(restore).then(()=>complete(),complete);
   });
  }
 }
 const api=Object.freeze({read});root.VQNativeMembership=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
