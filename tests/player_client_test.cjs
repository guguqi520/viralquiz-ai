"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {create}=require("../player-clock.js");
let ms=0;
const clock=create({now:()=>ms});clock.start();ms=10000;
assert.equal(clock.seconds(),10);clock.visibility(false);ms=90000;
assert.equal(clock.seconds(),10,"Background time is never engagement");
clock.visibility(true);ms=100000;assert.equal(clock.seconds(),10,"Returning without interaction does not count old idle time");
clock.input();ms=120000;assert.equal(clock.seconds(),30);
clock.focus(false);ms=180000;assert.equal(clock.seconds(),30);
clock.focus(true);clock.input();ms=280000;assert.equal(clock.seconds(),90,"Stop after 60 seconds without interaction");
clock.stop();ms=400000;assert.equal(clock.seconds(),90);
const flush=async()=>{for(let i=0;i<10;i++)await new Promise(resolve=>setImmediate(resolve));};
function fixture({session=true,confirmed=true,authStatus=200,analyticsStatus=200,locale=null,languages=["en-US"],sharedLocaleStorage=new Map()}={}){
 let now=100000,uuid=0,status=authStatus,identity="account-a";
 const calls=[],redirects=[],elements=new Map(),events=new Map(),storage=new Map();
 const sessionStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
 if(session)sessionStorage.setItem("viralquiz_auth_tab_session",JSON.stringify({token:"old.jwt.token",refresh:"stored-refresh-token"}));
 const node=()=>({textContent:"",children:[],setAttribute(){},append(...items){this.children.push(...items)},prepend(...items){this.children.unshift(...items)},replaceChildren(...items){this.children=items},remove(){elements.delete(this.id)}});
 const doc={documentElement:{dataset:{},lang:"en"},visibilityState:"visible",hasFocus:()=>true,body:node(),querySelector:()=>doc.body,
  getElementById:id=>elements.get(id)||null,
  createElement(){const item=node();Object.defineProperty(item,"id",{set(id){this._id=id;elements.set(id,this)},get(){return this._id}});return item;},
  addEventListener:(name,fn)=>events.set("document:"+name,fn)};
 const ctx={document:doc,sessionStorage,navigator:{languages,language:languages[0]},localStorage:{getItem:key=>sharedLocaleStorage.get(key)??null,setItem:(key,value)=>sharedLocaleStorage.set(key,String(value)),removeItem:key=>sharedLocaleStorage.delete(key)},
  location:{origin:"https://playviralquiz.com",href:"https://playviralquiz.com/index.html?quiz=logic&seed=7&round=1,2,3,4,5"+(locale?"&lang="+locale:""),assign:url=>redirects.push(url)},
  URL,URLSearchParams,AbortController,Date:{now:()=>now},performance:{now:()=>now},
  crypto:{randomUUID:()=>"11111111-1111-4111-8111-"+String(++uuid).padStart(12,"0")},
  setInterval:fn=>{events.set("heartbeat",fn);return 1},setTimeout:()=>1,clearTimeout(){},
  addEventListener:(name,fn)=>events.set("window:"+name,fn),
  fetch:async(url,options)=>{
   const body=options.body?JSON.parse(options.body):null;calls.push({url,body,options});
   if(url.endsWith("/auth/v1/user"))return {ok:status===200,status,json:async()=>({id:identity,email:"example@example.com",email_confirmed_at:confirmed?"2026-12-10T00:00:00Z":null})};
   if(url.includes("/auth/v1/token?")){status=200;return {ok:true,status:200,json:async()=>({access_token:"new.jwt.token",refresh_token:"renewed-refresh-token"})};}
   if(url.endsWith("/functions/v1/player-analytics"))return {ok:analyticsStatus===200,status:analyticsStatus,json:async()=>({ok:true,results:body.events.map(event=>({round_id:event.round_id,accepted:true}))})};
   throw Error("Unexpected URL");
  },
 };
 ctx.window=ctx;vm.createContext(ctx);
 if(locale){vm.runInContext(fs.readFileSync("i18n.js","utf8"),ctx);vm.runInContext(fs.readFileSync("i18n-core.js","utf8"),ctx);}
 vm.runInContext(fs.readFileSync("player-clock.js","utf8"),ctx);vm.runInContext(fs.readFileSync("player-client.js","utf8"),ctx);
 return {ctx,api:ctx.VQPlayer,calls,redirects,storage,events,doc,advance:delta=>{now+=delta},status:value=>{status=value},switchAccount(id){identity=id;sessionStorage.setItem("viralquiz_auth_tab_session",JSON.stringify({token:id+".jwt.token",refresh:id+"-refresh-token"}));}};
}
(async()=>{
 const anonymous=fixture({session:false});let starts=0;
 assert.equal(anonymous.api.require(()=>starts++,"index.html?quiz=logic&seed=7&round=1,2,3,4,5"),false);
 await flush();assert.equal(starts,0);assert.equal(anonymous.calls.length,0);
 assert.match(anonymous.redirects[0],/^member-login\.html\?next=/);
 assert.equal(new URL(anonymous.redirects[0],anonymous.ctx.location.origin).searchParams.get("next"),"index.html?quiz=logic&seed=7&round=1%2C2%2C3%2C4%2C5");
 for(const url of ["https://evil.example/","//evil.example/index.html","javascript:alert(1)","/unknown-admin.html","/nested/index.html"])
  assert.equal(anonymous.api.continuation(url),null);
 assert.equal(anonymous.api.continuation("index.html?quiz=twists&tier=premium&level=film&paid=true&lang=de"),"index.html?quiz=twists&tier=premium&level=film&lang=de");
 assert.equal(anonymous.api.continuation("index.html?quiz=twists&level=untrusted&tier=admin&session_id=untrusted"),"index.html?quiz=twists");
 assert.equal(anonymous.api.continuation("admin.html?role=owner&token=forged"),"admin.html");
 assert.equal(anonymous.api.continuation("premium-library.html?checkout=success&paid=true"),"premium-library.html");
 for(const mode of ["learn","challenge"]){
  assert.equal(anonymous.api.continuation("premium-library.html?mode="+mode+"&paid=true&role=admin&lang=fr"),
   "premium-library.html?mode="+mode+"&lang=fr","Only the explicit game mode and supported locale survive login");
 }
 for(const mode of ["Learn","admin","https%3A%2F%2Fevil.example%2F","%3Cscript%3E"])
  assert.equal(anonymous.api.continuation("premium-library.html?mode="+mode+"&paid=true"),"premium-library.html");
 for(const track of ["logic","numbers","patterns","probability","planning","words"]){
  assert.equal(anonymous.api.continuation("premium-curriculum.html?track="+track+"&mode=admin&paid=true&lang=ja"),
   "premium-curriculum.html?track="+track+"&lang=ja","Only supported skill tracks survive login");
 }
 assert.equal(anonymous.api.continuation("premium-curriculum.html?track=admin&role=owner&session_id=forged&lang=fr"),
  "premium-curriculum.html?lang=fr","Unknown skill and authority/session parameters are discarded");
 const courseUnits={
  logic:["logic-ordering","logic-exclusion","logic-case-table"],
  numbers:["numbers-decomposition","numbers-compensation","numbers-cycles"],
  patterns:["patterns-differences","patterns-interleaving","patterns-rule-check"],
  probability:["probability-counting","probability-complement","probability-two-draws"],
  planning:["planning-routes","planning-states","planning-scheduling"],
  words:["words-relations","words-quantifiers","words-conditionals"]
 };
 for(const [track,units] of Object.entries(courseUnits))for(const unit of units){
  assert.equal(anonymous.api.continuation("premium-curriculum.html?unit="+unit+"&lang=zh-CN&paid=true"),
   "premium-curriculum.html?track="+track+"&unit="+unit+"&lang=zh-CN","A course continuation preserves only a known unit and its matching track");
 }
 assert.equal(anonymous.api.continuation("premium-curriculum.html?track=logic&unit=numbers-cycles&lang=en"),
  "premium-curriculum.html?track=logic&lang=en","Conflicting units cannot replace the selected track");
 for(const unit of ["__proto__","constructor","admin","logic-ordering%3Cscript%3E"])
  assert.equal(anonymous.api.continuation("premium-curriculum.html?unit="+unit),"premium-curriculum.html");
 for(const url of ["https://evil.example/premium-curriculum.html?track=logic","https://attacker@playviralquiz.com/premium-curriculum.html","/nested/premium-curriculum.html"])
  assert.equal(anonymous.api.continuation(url),null,"New curriculum route cannot create an external or credential-bearing redirect");
 assert.equal(anonymous.api.continuation("player-insights.html?role=admin"),"player-insights.html");
 assert.equal(anonymous.api.continuation("account-deletion.html?user_id=forged&confirmed=true&lang=ja"),"account-deletion.html?lang=ja");
 for(const url of ["https://evil.example/account-deletion.html","https://attacker@playviralquiz.com/account-deletion.html","/nested/account-deletion.html"])
  assert.equal(anonymous.api.continuation(url),null,"Deletion continuation must remain a local safe page");
 for(const [input,expected] of [
  ["index.html?quiz=logic&seed=7","index.html?quiz=logic&seed=7&lang=system"],
  ["free-library.html?category=featured&size=5&set=second-look","free-library.html?category=featured&size=5&set=second-look&lang=system"],
  ["free-library.html?category=featured&set=unknown","free-library.html?category=featured&lang=system"],
  ["free-library.html?category=mixed&size=5&set=second-look","free-library.html?category=mixed&size=5&lang=system"],
  ["free-library.html?category=mixed&size=5","free-library.html?category=mixed&size=5&lang=system"],
  ["premium-library.html?mode=challenge","premium-library.html?mode=challenge&lang=system"],
  ["premium-curriculum.html?unit=logic-ordering","premium-curriculum.html?track=logic&unit=logic-ordering&lang=system"],
  ["player-insights.html?unused=1","player-insights.html?lang=system"],
  ["account-deletion.html?unused=1","account-deletion.html?lang=system"],
  ["daily-journey.html?unused=1","daily-journey.html?lang=system"]
 ])assert.equal(anonymous.api.continuation(input+"&lang=system&access_token=synthetic-secret&paid=true&role=admin&next=https%3A%2F%2Fevil.example%2F#refresh_token=synthetic-secret"),expected,
  "A direct continuation keeps Follow system while discarding authority, nested redirects and fragment credentials");
 for(const lang of ["System","SYSTEM"," system","system ","system/en","system\u0000","unsupported"])
  assert.equal(anonymous.api.continuation("daily-journey.html?lang="+encodeURIComponent(lang)+"&paid=true"),"daily-journey.html","Only the literal system value is accepted");
 for(const url of ["https://evil.example/daily-journey.html?lang=system","https://attacker@playviralquiz.com/daily-journey.html?lang=system","/functions/v1/daily-habit?lang=system","/unknown-admin.html?lang=system"])
  assert.equal(anonymous.api.continuation(url),null,"Follow system cannot widen the allowed origin or page list");
 const systemStorage=new Map([["vq.locale.mode","system"]]),systemTab=fixture({session:false,locale:"system",languages:["de-DE"],sharedLocaleStorage:systemStorage});
 assert.equal(systemTab.ctx.VQLocale.get(),"de");
 assert.equal(systemTab.api.require(()=>{},"daily-journey.html?lang=system&access_token=synthetic-secret&next=https%3A%2F%2Fevil.example%2F#refresh_token=synthetic-secret"),false);await flush();
 const systemLogin=new URL(systemTab.redirects[0]),systemNext=new URL(systemLogin.searchParams.get("next"));
 assert.equal(systemLogin.pathname,"/member-login.html");assert.equal(systemLogin.searchParams.get("lang"),"system");
 assert.equal(systemNext.href,"https://playviralquiz.com/daily-journey.html?lang=system","The nested next keeps the mode, not the currently resolved German language");
 assert.equal(systemTab.api.continuation(systemNext.href),"daily-journey.html?lang=system","The login-side continuation parser keeps the nested system choice");
 assert(!systemTab.redirects[0].includes("synthetic-secret"));assert(!systemTab.redirects[0].includes("evil.example"));
 assert.deepEqual(Array.from(systemStorage),[["vq.locale.mode","system"]],"An auth redirect must not save the resolved system language");
 const returnedSystemTab=fixture({locale:"system",languages:["ja-JP"],sharedLocaleStorage:systemStorage});
 assert.equal(returnedSystemTab.ctx.VQLocale.get(),"ja","The next document can resolve a changed system language");
 assert.equal(new URL(returnedSystemTab.ctx.VQLocale.withLocale(returnedSystemTab.api.continuation(systemNext.href))).searchParams.get("lang"),"system");
 const languageStorage=new Map(),locales=["en","zh-CN","es","pt-BR","ja","de","fr"];
 const languageTabs=locales.map(locale=>fixture({session:false,locale,sharedLocaleStorage:languageStorage}));
 for(const [i,tab] of languageTabs.entries()){
  assert.equal(tab.api.require(()=>{},"premium-library.html"),false);
  await flush();
  const login=new URL(tab.redirects[0]);
  assert.equal(login.pathname,"/member-login.html");assert.equal(login.searchParams.get("lang"),locales[i]);
  const next=new URL(login.searchParams.get("next"));
  assert.equal(next.origin,tab.ctx.location.origin);assert.equal(next.pathname,"/premium-library.html");
  assert.equal(next.searchParams.get("lang"),locales[i],"Another tab must not overwrite auth continuation language");
  assert.equal(tab.api.continuation(next.href),"premium-library.html?lang="+locales[i]);
 }
 assert.equal(anonymous.api.continuation("premium-library.html?lang=evil&paid=true"),"premium-library.html");
 assert.equal(anonymous.api.continuation("premium-library.html?lang=fr&paid=true"),"premium-library.html?lang=fr");
 const curriculumTab=fixture({session:false,locale:"de"});
 assert.equal(curriculumTab.api.require(()=>{},"premium-curriculum.html?track=logic&paid=true"),false);await flush();
 const curriculumLogin=new URL(curriculumTab.redirects[0]),curriculumNext=new URL(curriculumLogin.searchParams.get("next"));
 assert.equal(curriculumLogin.searchParams.get("lang"),"de");
 assert.equal(curriculumNext.pathname,"/premium-curriculum.html");assert.equal(curriculumNext.searchParams.get("track"),"logic");
 assert.equal(curriculumNext.searchParams.get("lang"),"de");assert.equal(curriculumNext.searchParams.has("paid"),false);
 const unconfirmed=fixture({confirmed:false});assert.equal(await unconfirmed.api.ensure(),false);
 assert.equal(unconfirmed.storage.has("viralquiz_auth_tab_session"),false,"A token string alone cannot unlock play");
 const down=fixture({authStatus:503});down.api.require(()=>starts++);await flush();
 assert.equal(starts,0);assert.equal(down.redirects.length,0);assert(down.storage.has("viralquiz_auth_tab_session"),"Transient errors must not destroy the session");
 down.status(200);down.api.require(()=>starts++);down.api.require(()=>starts++);await flush();assert.equal(starts,1,"Double-click verification resumes exactly once");
 const member=fixture({authStatus:401});assert.equal(await member.api.ensure(),true);
 assert.equal(member.calls.filter(call=>call.url.includes("/auth/v1/token?")).length,1);
 assert.equal(member.api.require(()=>{throw Error("Should not resume asynchronously")}),true,"A verified returning session skips OTP");
 member.api.begin("daily-adaptive","home",5);await flush();
 member.advance(15000);member.events.get("heartbeat")();await flush();member.api.answer(true);await flush();
 member.doc.visibilityState="hidden";member.events.get("document:visibilitychange")();await flush();
 member.advance(120000);member.events.get("heartbeat")();await flush();member.api.answer(false,true);await flush();member.api.end(true);await flush();
 const measured=member.calls.flatMap(call=>call.body?.events||[]);
 assert.equal(measured[0].type,"start");assert.equal(measured[0].active_seconds,0);assert.equal(measured[0].category,"daily");
 assert.equal(measured.at(-1).type,"finish");assert.equal(measured.at(-1).active_seconds,15);assert.equal(measured.at(-1).answered_count,2);
 assert.equal(measured.at(-1).correct_count,1);assert.equal(measured.at(-1).timeouts_count,1);assert.equal(measured.at(-1).completed,true);
 assert(measured.every((item,index)=>item.sequence===index));
 const allowed=new Set(["type","round_id","sequence","category","surface","active_seconds","answered_count","correct_count","timeouts_count","question_count","completed"]);
 assert(measured.every(event=>Object.keys(event).every(key=>allowed.has(key))),"No PII, content, answer indices or arbitrary event properties");
 assert(!JSON.stringify(measured).includes("example@example.com"));assert(!JSON.stringify(measured).includes("jwt"));
 member.doc.visibilityState="visible";member.events.get("document:visibilitychange")();
 member.api.begin("fortune-doors","home",5);member.api.answer(true,true);member.api.end(true);await flush();
 const subjective=member.calls.flatMap(call=>call.body?.events||[]).filter(event=>event.category==="fortune");
 assert.equal(subjective.at(-1).correct_count,0);assert.equal(subjective.at(-1).timeouts_count,0);
 const unavailable=fixture({analyticsStatus:503});await unavailable.api.ensure();
 assert.doesNotThrow(()=>{unavailable.api.begin("logic");unavailable.api.answer(true);unavailable.api.end(true)});await flush();
 assert.equal(unavailable.api.require(()=>{}),true,"A reporting outage must not block an authenticated game");
 const switched=fixture({analyticsStatus:503});await switched.api.ensure();switched.api.begin("logic");await flush();
 const originalRound=switched.calls.find(call=>call.body?.action==="event_batch").body.events[0].round_id;
 switched.switchAccount("account-b");switched.events.get("window:pageshow")({persisted:true});await flush();
 switched.events.get("heartbeat")();await flush();switched.api.begin("visual");await flush();
 const bRequests=switched.calls.filter(call=>call.body?.action==="event_batch"&&call.options.headers.Authorization==="Bearer account-b.jwt.token");
 assert(bRequests.length>0);assert(bRequests.every(call=>call.body.events.every(event=>event.round_id!==originalRound)),"An unsent A start must never be relabelled as B after BFCache restoration");
 console.log("PASS: verified account gates, safe continuation, session refresh, aggregate payload privacy and foreground/idle clock.");
})().catch(error=>{console.error(error);process.exitCode=1});
