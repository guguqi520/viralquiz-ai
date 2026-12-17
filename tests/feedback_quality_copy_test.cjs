/* Same assertions run on source, website and the packaged native resources. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const html=read('contact.html');
const runtime=vm.createContext({URL,URLSearchParams,Intl});
for(const file of ['i18n-new-locales.js','i18n.js','question-feedback-copy.js']){
  const script='src="'+file;
  assert.equal(html.split(script).length,2,file+' loaded exactly once');
  vm.runInContext(read(file),runtime,{filename:file});
}
const copy=runtime.VQQuestionFeedbackCopy.catalog;
const locales=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];
assert.deepEqual(Object.keys(copy).sort(),[...locales].sort());
const incentives=/review us|rate us|reward|prize|free premium|奖励|獎勵|抽奖|抽獎|recompensa|premio|prêmio|報酬|特典|Belohnung|Gewinnspiel|récompense|cadeau|hadiah|보상|경품/i;
for(const locale of locales){
  assert.ok(runtime.VQLocale.setPageLocale(locale,{reload:false}));
  for(const key of ['guideHeading','guideBody']){
    const value=copy[locale][key];
    assert.ok(typeof value==='string'&&value.length>=8,locale+' '+key);
    if(locale!=='en')assert.notEqual(value,copy.en[key]);
    assert.equal(runtime.VQLocale.message('questionFeedback.'+key),value);
    assert.doesNotMatch(value,incentives);
    assert.doesNotMatch(value,/<|https?:\/\//);
  }
  assert.ok(copy[locale].guideBody.includes(copy[locale].reportQuestion),locale+' uses the displayed reporting action');
}
for(const key of ['guideHeading','guideBody'])assert.ok(html.includes('data-i18n="questionFeedback.'+key+'">'+copy.en[key]+'<'));
assert.match(html,/<details[^>]*id="feedback-guide">\s*<summary /);
assert.equal(html.split('id="contact-form"').length,2);
assert.equal(html.split('data-support-topic=').length,6);
assert.ok(html.includes('src="question-feedback.js'));
assert.ok(!html.includes('feedback-quality-copy.js'));
console.log('PASS: ten private report guides, exact localized actions, no incentives, one existing form');
