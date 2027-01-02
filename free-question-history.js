/* Seen question identities on this device. Scores and answers are not stored. */
(function(root){'use strict';
const prepared=new WeakMap(),memory=new Map(),categories=['logic','trivia','visual','featured','ai'],locales=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];
// Treat previous prompt IDs and translated twins as the same puzzle after a wording correction.
const readings=new Map([
 ["public:d585be3cb118371d338b","public:de20ad73e91794d3c295"],
 ["public:3bcfd6ecea00f7c7b8da","public:7d9f83c832b54ca3c94d"],
 ["public:e45318989a437b2c44a2","public:3143c05712552226af4b"],
 ["public:5fcd3d0eb62d1df1e7d1","public:634909cf8629279483eb"],
 ["public:27838e9aabaedfa39b7e","public:a37ad4df947fc61d6925"],
 ["public:61b24a98bb09378c5ac0","public:ca80fded43eb2e7d4c2e"],
 ["public:cf390adda1447a2ed30b","public:8270cbb568f545bac61f"],
 ["public:36abf7c67704c87464e3","public:95c99ea36641269aa507"],
 ["public:d5711b871b11b5563aa7","public:37e334585dd2ef1cdafa"],
 ["public:aedc7f4545a9ccf116fe","public:242b1de413c01a6224c8"],
 ["public:31df5197c0f2e013ff23","public:50a017c3571c264ac0e2"],
 ["public:c8a369b15225532b8876","public:76b0dc686fa567cda5f3"],
 ["public:659748595860ea29ca95","public:76b0dc686fa567cda5f3"],
 ["public:cb79ce1f0e38f2d1dab5","public:5493eb15973e9e1c0abf"],
 ["public:4eedb69c9a0bb69ad389","public:15e030ec5c6fb3457385"],
 ["public:6546bb855f74285545b0","public:e81e203a920a1ef8effe"],
 ["public:e2c9d0ca3d83b69020cd","public:11a743a6464a1b466805"],
 ["public:bb1ec40c3954f1591cc1","public:8edf6ac9035a06d4864d"],
 ["public:cf1538792dc512b897bf","public:827742bed0bee6dc212a"],
 ["public:30249a3030c4c83e3f95","public:857bebf3dec574bc0eaa"],
 ["public:376fb4c4e243c58634f8","public:8de2c8c135cc3537d55e"],
 ["public:976926cca59369708058","public:6bd9ad5f550635c28442"],
 ["public:33e7496fce8720ba400c","public:27c31c8f9067688be87b"],
 ["public:4cd1798826791da133c9","public:80e301828793dcdf2388"],
 ["public:806da764a76a46a4019d","public:98af21cc754803e1c059"],
 ["public:f30d4d929394b4725781","public:b38e4e9202215dc2e702"],
 ["public:40744343c41659650865","public:5f54d1fe4c51be94922d"],
 ["public:0ec25e1d0f2acc423725","public:505c3be933a46ba23a01"],
 ["public:405ba1583ea569a54057","public:665b9cde78132cb1f2c5"],
 ["public:32a4cf45b611fa566b57","public:c127b93451632e2ae6a6"],
 ["public:64530a552456d26f01a9","public:ee52ec2cd2d86a978f53"],
 ["public:7abd20bd843c4815025d","public:cfa631502d37cf238e17"],
 ["public:baccc07ce99c94fb600e","public:afdbcd1f54bba224d477"],
 ["logic-local-twist-growth-1-0","public:8687b60f60afb4d1cf11"],
 ["logic-local-twist-growth-2-0","public:501867d0f824fd31950a"],
 ["public:4e88d9b2542515f825b7","public:9ba482f99069dd11f3bc"],
 ["logic-local-twist-growth-3-0","public:9ba482f99069dd11f3bc"],
 ["logic-local-twist-growth-4-0","public:e5bc6b5228822cc00fff"],
 ["logic-local-twist-growth-5-0","public:ec107aa9b34f864ace7f"],
 ["public:0477b2d052275676bd71","public:4c5e10ea554b230f77a6"],
 ["logic-local-twist-growth-6-0","public:4c5e10ea554b230f77a6"],
 ["logic-local-twist-growth-7-0","public:43a2af017aaff771c228"],
 ["public:f3c120c16def44e12046","public:20a0e573593ef861d66d"],
 ["logic-local-twist-growth-8-0","public:20a0e573593ef861d66d"],
 ["public:504c1d120256ee857ab6","public:4b44dcc01f04a4d0378c"],
 ["logic-local-twist-growth-9-0","public:4b44dcc01f04a4d0378c"],
 ["logic-local-twist-growth-10-0","public:594d2ede648a50ae89ae"],
 ["logic-local-twist-growth-11-0","public:aaa671d693ac4841d688"],
 ["logic-local-twist-growth-12-0","public:a9e230d6aab2ddb216de"],
 ["logic-local-twist-growth-13-0","public:c58751df75529a229111"],
 ["public:f0b5dd4f28126042b4b3","public:0361eaa656a3e7df661c"],
 ["logic-local-twist-growth-14-0","public:0361eaa656a3e7df661c"],
 ["logic-local-twist-growth-15-0","public:8ee980ae83e2215151dc"],
 ["logic-local-twist-growth-16-0","public:e6249747aa84a3f471a5"],
 ["public:2fe7526e1b41cef65d09","public:21210643ae8571235e26"],
 ["public:60aea12c7bb9ba24ce84","public:8430beae290732b62b33"],
 ["public:1b22a61b8458abfd6beb","public:1a2f17d45a947bffc7b9"],
 ["public:427044768b6ca583df80","public:1ceec29ccfdf7bca68f5"],
 ["public:20e407653d7f089d57a0","public:26f0a6f1ed28332d31e1"]
]);
function canonical(value){
 if(typeof value!=='string'||!value||value.length>200||!/^[A-Za-z0-9._:-]+$/.test(value))return null;
 // Before canonicalSourceId was shipped, localized public rows included both
 // the library alias and the locale in their identifier. Preserve their history.
 const old=/^(?:logic|trivia|visual|featured|ai)-(logic|math|patterns|science|words)-local-(?:en|zh-CN|zh-TW|es|pt-BR|ja|de|fr|id|ko)-(.+)$/.exec(value);
 if(old)value=old[1]+'-local-'+old[2];
 const published=/^(?:logic|trivia|visual|featured|ai)-([a-f0-9]{20})$/.exec(value);
 const key=published?'public:'+published[1]:value;
 return readings.get(key)||key;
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
  const row={id:canonical(id),question};prepared.set(question,row);return row;
 }));
}
function reserveQuestions(questions,account){const rows=questions.map(question=>prepared.get(question));if(rows.some(row=>!row))throw Error('Unprepared question identity');return reserve(rows,account);}
const api=Object.freeze({identity,unseen,reserve,prepareQuestions,reserveQuestions});root.VQFreeQuestionHistory=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
