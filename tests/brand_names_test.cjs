'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const names=require('../app-names.json');
const root=path.resolve(__dirname,'..');
const scripts=['i18n-new-locales.js','i18n.js','i18n-core.js'];
const box={URL,Intl,console,location:{href:'https://playviralquiz.com/?lang=en'},navigator:{languages:['en']}};
box.window=box;vm.createContext(box);
for (const f of scripts) vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),box);
const api=box.VQLocale;
for (const [locale,title] of Object.entries(names)) {
  api.setPageLocale(locale,{reload:false});
  assert.equal(api.appName(),title);
  api.register('brandTest',Object.fromEntries(Object.keys(names).map(l=>[l,{name:'ViralQuiz AI',sentence:'ViralQuiz. Next.',link:'https://www.facebook.com/ViralQuizAI https://playviralquiz.com',user:'Welcome, {user}'}])));
  assert.equal(api.message('brandTest.name'),title);
  assert.equal(api.message('brandTest.sentence'),title+'. Next.');
  assert.equal(api.message('brandTest.link'),'https://www.facebook.com/ViralQuizAI https://playviralquiz.com');
  assert.equal(api.message('brandTest.user',{user:'ViralQuiz'}),'Welcome, ViralQuiz');
  assert.ok(api.message('mascot.story').includes(title));
  for(const source of Object.values(names)) {
    api.register('brandRepeat',Object.fromEntries(Object.keys(names).map(l=>[l,{name:source}])));
    assert.equal(api.message('brandRepeat.name'),title,locale+' / '+source);
    api.register('brandRepeat',Object.fromEntries(Object.keys(names).map(l=>[l,{name:title}])));
    assert.equal(api.message('brandRepeat.name'),title);
  }
}
console.log('10 locale title / mascot / safe interpolation / 100 cross-language and repeated title checks passed');
