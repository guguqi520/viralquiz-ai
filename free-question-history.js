/* Seen question identities on this device. Scores and answers are not stored. */
(function(root){'use strict';
const memory=new Map(),categories=['logic','trivia','visual','featured','ai'],locales=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];
function canonical(value){
 if(typeof value!=='string'||!value||value.length>200||!/^[A-Za-z0-9._:-]+$/.test(value))return null;
 // Before canonicalSourceId was shipped, localized public rows included both
 // the library alias and the locale in their identifier. Preserve their history.
 const old=/^(?:logic|trivia|visual|featured|ai)-(logic|math|patterns|science|words)-local-(?:en|zh-CN|zh-TW|es|pt-BR|ja|de|fr|id|ko)-(.+)$/.exec(value);
 return old?old[1]+'-local-'+old[2]:value;
}
function identity(row){return canonical(row?.canonicalSourceId||row?.question?.canonicalSourceId||row?.id);}
function readArray(key){try{const values=JSON.parse(root.localStorage.getItem(key)||'[]');return Array.isArray(values)?values.map(canonical).filter(Boolean):[];}catch{return [];}}
function seen(account){
 const scope=account||'device';if(memory.has(scope))return memory.get(scope);
 const values=new Set(readArray('vqFreeSeenV2:'+scope));
 // Old history had no account binding. Keep it as a conservative device-level
 // exclusion; it is never uploaded or represented as account completion.
 for(const category of categories)for(const suffix of ['',...locales.map(l=>':'+l)])for(const value of readArray('vqFreeSeenV1:'+category+suffix))values.add(value);
 memory.set(scope,values);return values;
}
function unseen(rows,account){const used=seen(account),inRound=new Set();return rows.filter(row=>{const id=identity(row);if(!id||used.has(id)||inRound.has(id))return false;inRound.add(id);return true;});}
function reserve(rows,account){const used=seen(account);for(const row of rows){const id=identity(row);if(id)used.add(id);}try{root.localStorage.setItem('vqFreeSeenV2:'+(account||'device'),JSON.stringify([...used]));return true;}catch{return false;}}
const api=Object.freeze({identity,unseen,reserve});root.VQFreeQuestionHistory=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
