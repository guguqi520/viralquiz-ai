/* Seen question identities on this device. Scores and answers are not stored. */
(function(root){'use strict';
const prepared=new WeakMap(),memory=new Map(),categories=['logic','trivia','visual','featured','ai'],locales=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];
function canonical(value){
 if(typeof value!=='string'||!value||value.length>200||!/^[A-Za-z0-9._:-]+$/.test(value))return null;
 // Before canonicalSourceId was shipped, localized public rows included both
 // the library alias and the locale in their identifier. Preserve their history.
 const old=/^(?:logic|trivia|visual|featured|ai)-(logic|math|patterns|science|words)-local-(?:en|zh-CN|zh-TW|es|pt-BR|ja|de|fr|id|ko)-(.+)$/.exec(value);
 if(old)return old[1]+'-local-'+old[2];
 const published=/^(?:logic|trivia|visual|featured|ai)-([a-f0-9]{20})$/.exec(value);
 return published?'public:'+published[1]:value;
}
function identity(row){return canonical(row?.canonicalSourceId||row?.question?.canonicalSourceId||row?.id);}
function readArray(key){try{const values=JSON.parse(root.localStorage.getItem(key)||'[]');return Array.isArray(values)?values.map(canonical).filter(Boolean):[];}catch{return [];}}
function seen(account){
 const scope=account||'device',cached=memory.get(scope);
 const values=cached||new Set();
 for(const id of readArray('vqFreeSeenV2:'+scope))values.add(id);
 // Old history had no account binding. Keep it as a conservative device-level
 // exclusion; it is never uploaded or represented as account completion.
 if(!cached)for(const category of categories)for(const suffix of ['',...locales.map(l=>':'+l)])for(const value of readArray('vqFreeSeenV1:'+category+suffix))values.add(value);
 memory.set(scope,values);return values;
}
function unseen(rows,account){const used=seen(account),inRound=new Set();return rows.filter(row=>{const id=identity(row);if(!id||used.has(id)||inRound.has(id))return false;inRound.add(id);return true;});}
function reserve(rows,account){const used=seen(account);for(const row of rows){const id=identity(row);if(id)used.add(id);}try{root.localStorage.setItem('vqFreeSeenV2:'+(account||'device'),JSON.stringify([...used]));return true;}catch{return false;}}
async function prepareQuestions(questions){
 return Promise.all(questions.map(async question=>{
  if(prepared.has(question))return prepared.get(question);
  let id=canonical(question.canonicalSourceId);
  if(!id){
   const bytes=new root.TextEncoder().encode(JSON.stringify([question[0].toLowerCase().trim(),question[2],question[3]]));
   const digest=await root.crypto.subtle.digest('SHA-256',bytes);
   id='public:'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('').slice(0,20);
  }
  const row={id,question};prepared.set(question,row);return row;
 }));
}
function reserveQuestions(questions,account){const rows=questions.map(question=>prepared.get(question));if(rows.some(row=>!row))throw Error('Unprepared question identity');return reserve(rows,account);}
const api=Object.freeze({identity,unseen,reserve,prepareQuestions,reserveQuestions});root.VQFreeQuestionHistory=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
