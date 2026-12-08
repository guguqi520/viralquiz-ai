"use strict";
// Node VM regression for the noindex TEST console's per-tab JWT refresh.
// All requests are fake; no Stripe, Supabase or external network access.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const code = fs.readFileSync("general-test-console.js", "utf8");
const encode = x => Buffer.from(JSON.stringify(x)).toString("base64url");
const token = exp => `${encode({alg:"HS256",typ:"JWT"})}.${encode({exp})}.signature`;
const previewResponse = () => ({
  ok:true, mode:"stripe_test", billingTestCandidate:true,
  planId:"general_pass_3d",
  expiresAt:new Date(Date.now()+3600_000).toISOString(),
  entitlementGranted:false,adultAccess:false,
  paymentCreated:false,checkoutCreated:false,
});
function fixture({oldToken=token(Math.floor(Date.now()/1000)-120),
                  refreshWorks=true,firstPreview401=false}={}){
  const oldRefresh="old-token-refresh-at-least-10";
  const newRefresh="new-token-refresh-at-least-10";
  const newToken=token(Math.floor(Date.now()/1000)+3600);
  const storage=new Map([["viralquiz_auth_tab_session",
    JSON.stringify({token:oldToken,refresh:oldRefresh})]]);
  const sessionStorage={
    getItem(k){return storage.has(k)?storage.get(k):null;},
    setItem(k,v){storage.set(k,String(v));},
    removeItem(k){storage.delete(k);},
  };
  const nodes=new Map(),handlers=new Map(),calls=[];
  function element(id){
    if(!nodes.has(id)) nodes.set(id,{
      disabled:false,textContent:"",value:"general_pass_3d",
      addEventListener(name,fn){handlers.set(id+":"+name,fn);},
    });
    return nodes.get(id);
  }
  const document={getElementById:element};
  let previewAttempts=0;
  async function fetch(url,params){
    calls.push({url,method:params.method,authorization:params.headers?.Authorization,
       body:params.body});
    if(url.includes("/auth/v1/token?grant_type=refresh_token")){
      assert.equal(JSON.parse(params.body).refresh_token,oldRefresh);
      return refreshWorks ?
        {ok:true,status:200,json:async()=>({
          access_token:newToken,refresh_token:newRefresh,
        })} :
        {ok:false,status:401,json:async()=>({})};
    }
    if(url.includes("/functions/v1/general-billing-test-access")){
      previewAttempts++;
      if(firstPreview401&&previewAttempts===1)
        return {ok:false,status:401,json:async()=>({})};
      assert.equal(params.headers?.Authorization,"Bearer "+newToken);
      return {ok:true,status:200,json:async()=>previewResponse()};
    }
    if(url.includes("/functions/v1/general-billing-test-customer")){
      return {ok:false,status:401,json:async()=>({})};
    }
    throw Error("Unexpected external call: "+url);
  }
  vm.runInNewContext(code,{
    document,fetch,sessionStorage,
    atob:x=>Buffer.from(x,"base64").toString("binary"),
    Date,JSON,Math,Number,String,Set,AbortController,
    setTimeout,clearTimeout,console,
    confirm:()=>true,
  },{timeout:2000});
  async function click(id){
    const fn=handlers.get(id+":click");
    assert.equal(typeof fn,"function","Missing control: "+id);
    return await fn();
  }
  return {click,storage,calls,nodes,oldRefresh,newToken,newRefresh};
}

async function run(){
  {
    const f=fixture();
    await f.click("test-access-preview");
    assert.match(f.nodes.get("test-access-preview-status").textContent,
      /已找到普通会员测试账单候选记录/);
    assert.equal(f.calls.filter(c=>c.url.includes("/auth/v1/token")).length,1);
    assert.equal(f.calls.filter(c=>c.url.includes("general-billing-test-access")).length,1);
    assert.equal(JSON.parse(f.storage.get("viralquiz_auth_tab_session")).refresh,
      f.newRefresh);
    await f.click("test-access-preview");
    assert.equal(f.calls.filter(c=>c.url.includes("/auth/v1/token")).length,1,
      "Fresh JWT should be reused for read-only checks");
  }
  {
    const f=fixture({oldToken:token(Math.floor(Date.now()/1000)+3600),
                     firstPreview401:true});
    await f.click("test-access-preview");
    assert.equal(f.calls.filter(c=>c.url.includes("general-billing-test-access")).length,2);
    assert.equal(f.calls.filter(c=>c.url.includes("/auth/v1/token")).length,1,
      "A failed read-only request may refresh exactly once");
    assert.match(f.nodes.get("test-access-preview-status").textContent,
      /已找到普通会员测试账单候选记录/);
  }
  {
    const f=fixture({oldToken:token(Math.floor(Date.now()/1000)+3600)});
    await f.click("prepare-customer");
    assert.equal(f.calls.filter(c=>c.url.includes("general-billing-test-customer")).length,1);
    assert.equal(f.calls.filter(c=>c.url.includes("/auth/v1/token")).length,0,
      "Never retry TEST customer creation after a 401");
    assert.equal(f.nodes.get("prepare-customer").disabled,true,
      "Customer creation must remain one-shot after an error");
  }
  {
    const f=fixture({refreshWorks:false});
    await f.click("test-access-preview");
    assert.equal(f.storage.has("viralquiz_auth_tab_session"),false,
      "Invalid rotating refresh token should invalidate the stale local session");
    assert.equal(f.calls.filter(c=>c.url.includes("general-billing-test-access")).length,0);
    assert.match(f.nodes.get("test-access-preview-status").textContent,
      /请返回会员登录页面重新登录/);
  }
  console.log("TEST console session refresh, no mutation replay and fail-closed checks passed");
}
run().catch(error=>{console.error(error);process.exitCode=1});
