/* Public synthetic feedback checks. No real accounts, messages or API writes. */
"use strict";
const assert=require("node:assert/strict"),crypto=require("node:crypto");
if(!globalThis.crypto)globalThis.crypto=crypto.webcrypto;
const copy=require("../question-feedback-copy.js"),api=require("../question-feedback.js");
const context={locale:"ja",mode:"puzzle-rules"};
const receipt={ok:true,ticket_reference:"VQ-0123456789ABCDEF0123",received_at:"2026-12-13T08:00:00.000Z",duplicate:false};
(async()=>{
 const keys=Object.keys(copy.en).sort();
 const bare={VQLocale:{register(namespace,catalog){this.loaded=catalog;}}};
 const vm=require("node:vm");vm.runInNewContext(require("node:fs").readFileSync(require("node:path").join(__dirname,"../question-feedback-copy.js"),"utf8"),bare);
 assert.equal(typeof bare.VQLocale.loaded.en.missingEvidence,"string");assert.equal(typeof bare.VQLocale.loaded["zh-CN"].diagnosticLabel,"string");
 for(const [code,values] of Object.entries(copy)){assert.deepEqual(Object.keys(values).sort(),keys,code);for(const key of keys)assert.equal(typeof values[key],"string");}
 assert.deepEqual(Object.keys(copy).sort(),["en","zh-CN","es","pt-BR","ja","de","fr",...require("../i18n-new-locales.js").ready].sort());
 const q=["Synthetic public question","合成测试题",["A","B","C","D"],2];
 const expected="legacy:v1:"+crypto.createHash("sha256").update(JSON.stringify(q)).digest("hex");
 assert.equal(await api.reference(q),expected);
 assert.equal(await api.reference(q),expected);
 assert.equal(await api.reference({...q,id:"logic-local-ja-pigeon-0"}),"logic-local-ja-pigeon-0");
 assert.equal(api.validReference("puzzle-lab:v1:rules:4294967295:4"),true);
 assert.equal(api.validReference("gq-course-test"),true);
 for(const value of ["","a".repeat(161),"../secret","question with spaces","<img>","題目"])assert.equal(api.validReference(value),false);
 assert.throws(()=>api.values({topic:"translation_issue"},context),/missing_reference/);
 assert.throws(()=>api.values({topic:"contact",reply_email:"not-an-email"},context),/invalid_email/);
 assert.throws(()=>api.values({topic:"contact",reply_email:"用戶@example.com"},context),/invalid_email/);
 assert.equal(api.values({topic:"contact",message:"🙂".repeat(1500)},context).message.length,3000);
 assert.throws(()=>api.values({topic:"contact",message:"🙂".repeat(1501)},context),/message_long/);
 assert.throws(()=>api.values({topic:"wrong_answer",question_id:"gq-test",message:" ",reply_email:" "},context),/missing_evidence/);
 const described=api.values({topic:"contact",message:"The screen is blank."},context);assert.equal(described.message,"The screen is blank.");assert.equal(Object.hasOwn(described,"reply_email"),false);
 const calls=[],state={};let behavior="offline";
 globalThis.fetch=async(url,options)=>{calls.push({url,options,body:JSON.parse(options.body)});if(behavior==="offline")throw Error("offline");if(behavior==="bad-success")return{ok:true,json:async()=>({ok:true})};if(behavior==="rate")return{ok:false,json:async()=>({ok:false,error:"rate_limited"})};return{ok:true,json:async()=>({...receipt,duplicate:behavior==="duplicate"})};};
 const input={topic:"translation_issue",question_id:"gq-synthetic",message:"Synthetic report.",reply_email:"tester@example.test",question_text:"NEVER SENT",options:["NEVER SENT"],answer:"NEVER SENT",token:"NEVER SENT"};
 await assert.rejects(api.deliver(state,input,context),/offline/);
 const originalId=calls[0].body.request_id;
 behavior="rate";await assert.rejects(api.deliver(state,input,context),/rate_limited/);assert.equal(calls.at(-1).body.request_id,originalId);
 behavior="bad-success";await assert.rejects(api.deliver(state,input,context),/service_unavailable/);assert.equal(calls.at(-1).body.request_id,originalId);
 behavior="duplicate";assert.equal((await api.deliver(state,input,context)).duplicate,true);assert.equal(calls.at(-1).body.request_id,originalId);
 behavior="success";await api.deliver(state,{...input,message:"Edited synthetic report."},context);assert.notEqual(calls.at(-1).body.request_id,originalId);
 for(const call of calls){
  assert.equal(call.options.credentials,"omit");assert.equal(call.options.cache,"no-store");assert.equal(call.options.headers.Authorization,undefined);
  assert.deepEqual(Object.keys(call.body).sort(),["action","request_id","topic","locale","mode","platform","version","question_id","message","reply_email"].sort());
  assert(!call.options.body.includes("NEVER SENT"));assert.equal(call.body.locale,"ja");assert.equal(call.body.mode,"puzzle-rules");
 }
 const mail=api.emailURL(input,context);assert(mail.startsWith("mailto:admin@playviralquiz.com?"));assert(!mail.includes("NEVER"));
 globalThis.Capacitor={getPlatform:()=>"android",registerPlugin:()=>({feedbackInfo:async()=>({currentBuild:10026,model:"Pixel 7",os:"15"})})};
 await api.deliver({}, {...input,include_diagnostics:true},context);
 assert.equal(calls.at(-1).body.version,"android-10026");assert.deepEqual(calls.at(-1).body.diagnostics,{page:"index.html",model:"Pixel 7",os:"15"});
 await api.deliver({}, input,context);assert(!Object.hasOwn(calls.at(-1).body,"diagnostics"));delete globalThis.Capacitor;
 console.log("question feedback: complete locales, stable refs, payload allowlist, code-point limits, real receipts and idempotent retries PASS");
})().catch(error=>{console.error(error);process.exitCode=1;});
