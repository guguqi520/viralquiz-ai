import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {handleFeedbackRequest,validQuestionSnapshot,validateFeedbackRequest} from "../supabase/functions/player-feedback/handler.ts";
const require=createRequire(import.meta.url),m=require("../question-feedback.js");
const q={prompt:"2, 5, 8, 11, ?",options:["14","12","15","16"],selected_index:1,revealed_index:0,limit_seconds:45};
const context={locale:"en",mode:"free-library",questionSnapshot:{...q,account:"not captured"}};
const input={topic:"unclear_question",question_id:"test-1",message:"",reply_email:""};
assert.deepEqual(m.values(input,context).question_snapshot,q);
assert.throws(()=>m.values({...input,include_evidence:false},context),/missing_evidence/);
assert.throws(()=>m.values({...input,topic:"contact",question_id:""},context),/missing_evidence/);
assert.throws(()=>m.values({...input,topic:"contact"},context),/missing_evidence/);
assert.throws(()=>m.values(input,{...context,mode:"premium-training"}),/missing_evidence/);
assert.equal(m.questionSnapshot({...q,prompt:"Player x@example.invalid"}),null);
assert.equal(m.questionSnapshot({...q,options:["x@example.invalid","14"]}),null);
assert.equal(m.questionSnapshot({...q,prompt:"x".repeat(1001)}),null);
assert.equal(validQuestionSnapshot(q),true);
for(const bad of [{...q,account:"hidden"},{...q,selected_index:4},{...q,prompt:"password: secret"},{...q,options:["x".repeat(161),"2"]},{...q,limit_seconds:301}])assert.equal(validQuestionSnapshot(bad),false);
const req={action:"submit",request_id:"20000000-0000-4000-8000-000000000001",topic:"unclear_question",question_id:"test-1",locale:"en",mode:"free-library",platform:"web",version:"1",question_snapshot:q};
assert.deepEqual(validateFeedbackRequest(req).payload.question_snapshot,q);
assert.equal(validateFeedbackRequest({...req,question_id:null}).error,"invalid_request");
for (const mode of ["premium-training","contact","unknown"]) assert.equal(validateFeedbackRequest({...req,mode}).error,"invalid_request");
assert.equal(validateFeedbackRequest({...req,topic:"contact"}).error,"invalid_request");
assert.equal(validateFeedbackRequest({...req,mode:"premium-training",question_snapshot:undefined}).error,"missing_evidence");
assert.equal(validQuestionSnapshot({...q,prompt:"Player x@example.invalid"}),false);
assert.equal(validQuestionSnapshot({...q,options:["x@example.invalid","14"]}),false);
for (const mode of ["free-library","daily-adaptive","logic","trivia","visual","featured","daily","random","ai","aidaily","personality"]) {
 assert.deepEqual(m.values(input,{...context,mode}).question_snapshot,q);
 assert.deepEqual(validateFeedbackRequest({...req,mode}).payload.question_snapshot,q);
}
assert.equal(validateFeedbackRequest({...req,question_snapshot:{...q,account:"hidden"}}).error,"invalid_request");
// Synthetic multibyte text at the storage boundary, with no real ticket data.
// Count actual jsonb separators rather than only the compact request size.
function atStorageLimit(withIndices){
 const options=Array(16).fill("🔷".repeat(160));
 const snapshot={prompt:"",options,...(withIndices?{selected_index:0,revealed_index:1,limit_seconds:70}:{})};
 const encoded=JSON.stringify(snapshot).replaceAll('":','": ').replaceAll(',',', ');
 const remaining=12000-new TextEncoder().encode(encoded).length;
 snapshot.prompt="🔷".repeat(Math.floor(remaining/4))+"x".repeat(remaining%4);
 return snapshot;
}
for(const withIndices of [false,true]){
 const exact=atStorageLimit(withIndices);
 assert.ok(m.questionSnapshot(exact));
 assert.equal(validateFeedbackRequest({...req,question_snapshot:exact}).action,"submit");
 for(const invalid of [
  {...exact,prompt:exact.prompt+"x"},
  {...q,prompt:"\ud800"},
  {...q,options:["A","\udfff"]},
  {...q,prompt:" \t\n"},
  {...q,options:["A","\u3000"]}
 ]){
  assert.equal(m.questionSnapshot(invalid),null);
  assert.equal(validQuestionSnapshot(invalid),false);
  assert.equal(validateFeedbackRequest({...req,question_snapshot:invalid}).error,"invalid_request");
  let calls=0;
  const unexpected=async()=>{calls++;throw Error("unexpected upstream call");};
  const response=await handleFeedbackRequest(new Request("https://playviralquiz.com/synthetic",{
   method:"POST",headers:{"Origin":"https://playviralquiz.com","Content-Type":"application/json"},
   body:JSON.stringify({...req,question_snapshot:invalid})
  }),{verifyUser:unexpected,executeRpc:unexpected});
  assert.equal(response.status,400);
  assert.equal(calls,0);
  const fallback=m.values({...input,message:"Synthetic issue description"},{...context,questionSnapshot:invalid});
  assert.equal(fallback.question_id,input.question_id);
  assert.equal(Object.hasOwn(fallback,"question_snapshot"),false);
  assert.equal(validateFeedbackRequest({...fallback,request_id:req.request_id}).action,"submit");
 }
}
console.log("PASS bounded question evidence, rendered option order, opt-out and server validation");
