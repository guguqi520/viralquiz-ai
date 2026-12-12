"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("member-login.js","utf8");
const flush=async()=>{for(let i=0;i<10;i++)await new Promise(resolve=>setImmediate(resolve));};
function fixture({confirmed=true,profileOk=true,optIn=false,sendStatus=200}={}){
 let now=100000,timerId=0;
 let ageBand="18_or_over",marketing=optIn;
 const calls=[],nodes=new Map(),storage=new Map(),timers=new Map();
 const element=id=>{
  if(!nodes.has(id)){const hidden=new Set();nodes.set(id,{id,textContent:"",innerHTML:"",value:"",checked:false,disabled:false,dataset:{},
   classList:{toggle(name,state){if(state)hidden.add(name);else hidden.delete(name)},contains:name=>hidden.has(name)},focus(){}});}
  return nodes.get(id);
 };
 const ctx={document:{documentElement:{},getElementById:element,querySelectorAll:()=>[]},
  localStorage:{getItem:()=>null,setItem(){}},sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)},
  URL,window:{location:{href:"https://playviralquiz.com/member-login.html?plan=general_premium_annual&checkout=success&next=index.html"}},
  VQPlayer:{continuation:()=>"index.html",forget(){}},Date:{now:()=>now},AbortController,
  setTimeout:(fn,delay)=>{timers.set(++timerId,{fn,at:now+delay});return timerId},clearTimeout:id=>timers.delete(id),
  fetch:async(url,options)=>{
   const body=options.body?JSON.parse(options.body):null;calls.push({url,body});
   if(url.endsWith("/auth/v1/otp"))return {ok:sendStatus===200,status:sendStatus,json:async()=>({})};
   if(url.endsWith("/auth/v1/verify"))return {ok:true,status:200,json:async()=>({access_token:"user.jwt.token",refresh_token:"refresh-token-value",user:{email:"player@example.com",email_confirmed_at:confirmed?"2026-12-10T00:00:00Z":null}})};
   if(url.endsWith("/functions/v1/general-premium-game"))return {ok:false,status:403,json:async()=>({reason:"membership_not_available"})};
   if(url.endsWith("/functions/v1/player-analytics")){
    if(body.action==="age_update")ageBand=body.age_band;
    if(body.action==="profile_update"&&"marketing_opt_in"in body)marketing=body.marketing_opt_in;
    return {ok:profileOk,status:profileOk?200:503,json:async()=>({ok:profileOk,profile:{age_policy_version:"2026-12-12",age_band:ageBand,marketing_opt_in:marketing,preferred_categories:[],preferred_difficulty:"any",preferred_session_minutes:null}})};
   }
   if(url.endsWith("/auth/v1/logout?scope=local"))return {ok:true,status:200,json:async()=>({})};
   throw Error("Unexpected request");
  },
 };
 element("login-age-band").value="18_or_over";
 vm.createContext(ctx);vm.runInContext(source,ctx);
 return {ctx,calls,nodes,storage,get:element,advance(delta){now+=delta;for(const [id,item] of [...timers])if(item.at<=now){timers.delete(id);item.fn();}}};
}
const submit=async(f,id)=>{await f.get(id).onsubmit({preventDefault(){}});await flush();};
(async()=>{
 const f=fixture();assert.equal(f.calls.length,0,"Opening sign-in never sends a code automatically");assert.equal(f.get("marketing-opt-in").checked,false);
 f.get("email").value=" Player@example.com ";await submit(f,"request");
 assert.equal(f.calls[0].body.email,"player@example.com");assert.equal(f.calls[0].body.create_user,true);
 assert.equal(f.get("resend").disabled,true);assert.match(f.get("status").textContent,/accepted your code request/);
 await f.get("resend").onclick();assert.equal(f.calls.length,1,"Cooldown blocks duplicate sends even if handler is invoked directly");
 f.advance(61000);assert.equal(f.get("resend").disabled,false);await f.get("resend").onclick();assert.equal(f.calls.filter(x=>x.url.endsWith("/otp")).length,2);
 for(const invalid of ["1234567","123456789","12345","12345a"]){f.get("code").value=invalid;await submit(f,"verify");}
 assert.equal(f.calls.filter(x=>x.url.endsWith("/verify")).length,0);
 f.get("code").value="001234";await submit(f,"verify");
 const verified=f.calls.find(x=>x.url.endsWith("/verify"));assert.equal(verified.body.token,"001234");assert.equal(verified.body.type,"email");
 assert(f.storage.has("viralquiz_auth_tab_session"));assert.equal(f.get("marketing-opt-in").checked,false);
 assert.equal(f.calls.filter(x=>x.body?.action==="profile_update").length,0,"Sign-in and profile reading never change promotional consent");
 assert.equal(f.get("return-to-plan").href,"plans.html?plan=general_premium_annual");assert.equal(f.get("membership-status").textContent,"Not active","Payment-return query cannot grant paid access");
 assert.match(f.get("checkout-return-note").textContent,/Do not purchase again/);
 f.get("marketing-opt-in").checked=true;await submit(f,"preferences");
 const save=f.calls.find(x=>x.body?.action==="profile_update");assert.equal(save.body.marketing_opt_in,true);assert.equal(save.body.consent_version,"2026-12-10");assert(!("email"in save.body));assert(!("user_id"in save.body));
 const returning=fixture({optIn:true});returning.get("email").value="player@example.com";await submit(returning,"request");returning.get("code").value="123456";await submit(returning,"verify");
 assert.equal(returning.get("marketing-opt-in").checked,true,"Existing consent must be read, never overwritten by the unchecked default");
 returning.get("marketing-opt-in").checked=false;await submit(returning,"preferences");assert.equal(returning.calls.find(x=>x.body?.action==="profile_update").body.marketing_opt_in,false);
 const unavailable=fixture({profileOk:false});unavailable.get("email").value="player@example.com";await submit(unavailable,"request");unavailable.get("code").value="123456";await submit(unavailable,"verify");
 assert.equal(unavailable.get("preference-fields").disabled,true);assert.equal(unavailable.get("continue-play").href,"index.html");await submit(unavailable,"preferences");assert.equal(unavailable.calls.filter(x=>x.body?.action==="profile_update").length,0);
 const unconfirmed=fixture({confirmed:false});unconfirmed.get("email").value="player@example.com";await submit(unconfirmed,"request");unconfirmed.get("code").value="123456";await submit(unconfirmed,"verify");assert.equal(unconfirmed.storage.has("viralquiz_auth_tab_session"),false);
 const olderCode=fixture();olderCode.get("email").value="player@example.com";await submit(olderCode,"request");olderCode.get("code").value="12345678";await submit(olderCode,"verify");assert(olderCode.storage.has("viralquiz_auth_tab_session"),"An already-issued eight-digit code can verify until provider expiry");
 const switching=fixture();switching.get("email").value="player@example.com";await submit(switching,"request");switching.get("code").value="123456";await submit(switching,"verify");
 const originalFetch=switching.ctx.fetch,mutations=[];let finishMutation;
 switching.ctx.fetch=async(url,options)=>{
  if(url.endsWith("/functions/v1/player-analytics")&&JSON.parse(options.body).action==="profile_update"){
   mutations.push(options.headers.Authorization);return new Promise(resolve=>{finishMutation=resolve});
  }
  return originalFetch(url,options);
 };
 switching.get("marketing-opt-in").checked=true;
 const pending=switching.get("preferences").onsubmit({preventDefault(){}});await flush();
 vm.runInContext('clear();save({access_token:"account.b.token",refresh_token:"account-b-refresh"});profileGeneration++;',switching.ctx);
 finishMutation({ok:false,status:401,json:async()=>({})});await pending;await flush();
 assert.deepEqual(mutations,["Bearer user.jwt.token"],"A delayed consent mutation must never be replayed as a different account");
 assert.equal(switching.calls.filter(call=>call.url.includes("/auth/v1/token?")).length,0,"The old preference request must not refresh the new account's credentials");
 const limited=fixture({sendStatus:429});limited.get("email").value="player@example.com";await submit(limited,"request");assert.match(limited.get("status").textContent,/Too many/);assert.equal(limited.get("send").disabled,true);
 const html=fs.readFileSync("member-login.html","utf8");assert.match(html,/maxlength="8" pattern="\[0-9\]\{6\}\|\[0-9\]\{8\}"/);assert(!/id="marketing-opt-in"[^>]*checked/.test(html));
 console.log("PASS: six-digit OTP plus unexpired eight-digit compatibility, resend cooldown, confirmed email, optional consent and preserved paid-plan return.");
})().catch(error=>{console.error(error);process.exitCode=1});
