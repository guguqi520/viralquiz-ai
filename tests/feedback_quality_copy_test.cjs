const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'feedback-quality-copy.js'),'utf8');
const html=fs.readFileSync(path.join(root,'contact.html'),'utf8');
const locales=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];
let registered;
vm.runInNewContext(source,{VQLocale:{register(namespace,values){assert.equal(namespace,'feedbackQuality');registered=values;}}});
assert.deepEqual(Object.keys(registered).sort(),locales.sort());
for(const locale of locales){
  assert.deepEqual(Object.keys(registered[locale]).sort(),['body','heading']);
  for(const key of ['heading','body'])assert.ok(registered[locale][key].length>10,locale+' '+key);
  if(locale!=='en')assert.notEqual(registered[locale].body,registered.en.body);
}
// Run the actual shared locale engine, including the three expanded locales.
const runtime=vm.createContext({URL,URLSearchParams,Intl});
for(const name of ['i18n-new-locales.js','i18n.js','feedback-quality-copy.js'])vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),runtime);
for(const locale of locales){
  assert.ok(runtime.VQLocale.setPageLocale(locale,{reload:false}));
  for(const key of ['heading','body'])assert.equal(runtime.VQLocale.message('feedbackQuality.'+key),registered[locale][key],locale+' '+key);
}
assert.match(html,/<script src="feedback-quality-copy\.js\?v=1"><\/script>/);
for(const key of ['heading','body'])assert.ok(html.includes('data-i18n="feedbackQuality.'+key+'">'+registered.en[key]+'<'));
assert.match(html,/class="support-card" aria-labelledby="feedback-quality-heading"/);
assert.match(html,/id="contact-form"/);
assert.ok(!/review us|rate us|free premium|guaranteed reward|reward for downloading/i.test(html));
assert.ok(fs.readFileSync(path.join(root,'build_site.py'),'utf8').includes("'feedback-quality-copy.js'"));
console.log('PASS: 10 locale registrations, copy/HTML consistency, private existing intake, no premature reward promise, publication verification allowlist');
