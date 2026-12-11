"use strict";
// Offline transport tests: no real sign-in, questions, member records or payments.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const source=fs.readFileSync(path.resolve(__dirname,"../training-api.js"),"utf8");
const KEY="viralquiz_auth_tab_session";
const old={token:"old.jwt.signature",refresh:"old-refresh-token"};
const response=(status,data)=>({status,ok:status>=200&&status<300,json:async()=>data});
async function settle(){for(let i=0;i<50;i++)await Promise.resolve();}
function deferred(){let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};}
function fixture(handler,{session=old}={}){
 const values=new Map(session?[[KEY,JSON.stringify(session)]]:[]),calls=[],writes=[],removes=[];
 const box={
  sessionStorage:{getItem:key=>values.get(key)??null,setItem:(key,value)=>{writes.push({key,value});values.set(key,value);},removeItem:key=>{removes.push(key);values.delete(key);}},
  localStorage:{getItem(){throw Error("Training must not read a local progress cache");},setItem(){throw Error("Training must not persist local progress");}},
  fetch:async(url,options)=>{calls.push({url,options,body:JSON.parse(options.body)});return handler(url,options,calls.length);},
  AbortController,console,setTimeout:()=>1,clearTimeout(){},
 };
 box.window=box;vm.createContext(box);vm.runInContext(source,box);
 return {api:box.VQTrainingAPI,values,calls,writes,removes};
}
(async()=>{
 for(const action of ["overview","get"]){
  let requests=0;
  const f=fixture(async(url,options)=>{
   if(url.includes("token?grant_type=refresh_token")){
    assert.equal(JSON.parse(options.body).refresh_token,old.refresh);
    return response(200,{access_token:"new.jwt.signature",refresh_token:"new-refresh-token"});
   }
   requests++;
   assert.equal(options.headers.Authorization,"Bearer "+(requests===1?old.token:"new.jwt.signature"));
   return requests===1?response(401,{ok:false,reason:"login_required"}):response(200,{ok:true,marker:"verified"});
  });
  const result=await f.api.request(action,{locale:"fr"});
  assert.equal(result.marker,"verified");
  assert.deepEqual(f.calls.filter(x=>x.url.includes("premium-training")).map(x=>x.body.action),[action,action]);
  assert.equal(f.calls.filter(x=>x.url.includes("token?grant_type")).length,1);
  assert.deepEqual(f.writes.map(x=>x.key),[KEY],"Only renewed credentials may be stored, never training progress");
 }

 for(const action of ["start","hint","answer","reset"]){
  const f=fixture(async()=>response(401,{ok:false,reason:"login_required"}));
  await assert.rejects(f.api.request(action,{session_id:"fixture"}),error=>error.message==="login_required"&&error.status===401);
  assert.equal(f.calls.length,1,action+" must never automatically refresh or replay a write");
  assert.equal(f.writes.length,0);assert.equal(f.removes.length,0);
 }
 const denied=fixture(async()=>response(403,{ok:false,reason:"entitlement_not_available"}));
 await assert.rejects(denied.api.request("overview"),/entitlement_not_available/);
 assert.equal(denied.calls.length,1,"Membership denial cannot be retried as a token issue");

 const anonymous=fixture(async()=>{throw Error("Unexpected request");},{session:null});
 assert.equal(anonymous.api.hasSession(),false);
 await assert.rejects(anonymous.api.request("get"),/login_required/);
 assert.equal(anonymous.calls.length,0);

 const ownerResponse=deferred(),owner=fixture(()=>ownerResponse.promise);
 const staleOwner=owner.api.request("overview");
 owner.values.set(KEY,JSON.stringify({token:"other.jwt.signature",refresh:"other-refresh-token"}));
 ownerResponse.resolve(response(200,{ok:true,private_marker:"old-owner"}));
 await assert.rejects(staleOwner,/session_changed/,"An old owner's response must not reach the UI");
 assert.equal(owner.writes.length,0);

 const hiddenResponse=deferred(),hidden=fixture(()=>hiddenResponse.promise);
 const pending=hidden.api.request("get");
 hidden.api.forget();
 assert.equal(hidden.calls[0].options.signal.aborted,true,"Page lifecycle invalidation aborts pending transport");
 hiddenResponse.resolve(response(200,{ok:true,private_marker:"hidden-page"}));
 await assert.rejects(pending,/session_changed/,"A late response stays suppressed even if transport ignores abort");

 const renewedResponse=deferred();
 const changeDuringRenew=fixture(async(url)=>url.includes("token?grant_type")?renewedResponse.promise:response(401,{ok:false,reason:"login_required"}));
 const renewing=changeDuringRenew.api.request("overview");await settle();
 changeDuringRenew.values.set(KEY,JSON.stringify({token:"other.jwt.signature",refresh:"other-refresh-token"}));
 renewedResponse.resolve(response(200,{access_token:"new.jwt.signature",refresh_token:"new-refresh-token"}));
 await assert.rejects(renewing,/session_changed/);
 assert.equal(JSON.parse(changeDuringRenew.values.get(KEY)).token,"other.jwt.signature","Refresh cannot overwrite a newer owner/session");
 assert.equal(changeDuringRenew.removes.length,0);assert.equal(changeDuringRenew.writes.length,0);

 const failed=fixture(async(url)=>url.includes("token?grant_type")?response(400,{error:"invalid_grant"}):response(401,{ok:false,reason:"login_required"}));
 await assert.rejects(failed.api.request("get"),/login_required/);
 assert.equal(failed.api.hasSession(),false);assert.deepEqual(failed.removes,[KEY]);

 const twiceDenied=fixture(async(url)=>url.includes("token?grant_type")?response(200,{access_token:"new.jwt.signature",refresh_token:"new-refresh-token"}):response(401,{ok:false,reason:"login_required"}));
 await assert.rejects(twiceDenied.api.request("overview"),/login_required/);
 assert.equal(twiceDenied.calls.length,3,"Read renewal is bounded to one refresh and one retry");

 const successful=fixture(async()=>response(200,{ok:true,tracks:[{id:"logic",independent_correct:5}]}));
 await successful.api.request("overview");
 await successful.api.request("answer",{action:"overview",selected_index:1});
 assert.equal(successful.calls.at(-1).body.action,"answer","Params cannot silently change a write into a replayable read");
 assert.equal(successful.writes.length,0,"Successful progress responses are not persisted in browser storage");
 await assert.rejects(successful.api.request("delete_everything"),/invalid_request/);
 assert.equal(successful.calls.length,2);
 const practiceParams={track:"logic",mode:"practice",locale:"zh-CN",request_id:"00000000-0000-4000-8000-000000000001",unit_id:"logic-ordering"};
 const practice=fixture(async()=>response(200,{ok:true,session:{id:"synthetic-practice",mode:"practice",unit_id:"logic-ordering"}}));
 await practice.api.request("start",practiceParams);
 assert.deepEqual(practice.calls[0].body,{...practiceParams,action:"start"},"The existing transport preserves the additive unit-practice request without a new endpoint");
 assert.equal(practice.writes.length,0,"Practice does not add a browser progress cache");
 const practiceDenied=fixture(async()=>response(401,{ok:false,reason:"login_required"}));
 await assert.rejects(practiceDenied.api.request("start",practiceParams),/login_required/);
 assert.equal(practiceDenied.calls.length,1,"A practice start remains a non-replayed write");
 console.log("PASS: training read-only refresh, no write replay, owner/lifecycle guards, bounded renewal and no browser progress cache.");
})().catch(error=>{console.error(error);process.exitCode=1;});
