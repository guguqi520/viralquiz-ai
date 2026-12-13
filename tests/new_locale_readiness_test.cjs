'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),extras=require('../i18n-new-locales.js');
const source=require('../localization/source-ui.json');
const {fixture}=require('./locale_surface_test.cjs');

test('only complete, source-bound UI catalogs enter the selector',()=>{
 assert.deepEqual(extras.ready,['zh-TW','id','ko']);
 assert.deepEqual(require('../localization/ui-readiness.json').supported, ['en','zh-CN','es','pt-BR','ja','de','fr','zh-TW','id','ko']);
 for(const locale of extras.ready){
  const row=require('../localization/translations/'+locale+'.json');
  assert.equal(row.source_sha256,source.source_sha256);
  for(const [namespace,base]of Object.entries(source.namespaces)){
   assert.deepEqual(Object.keys(row.namespaces[namespace]).sort(),Object.keys(base.en).sort(),locale+'/'+namespace);
   for(const [key,english]of Object.entries(base.en)){
    const actual=row.namespaces[namespace][key];assert.equal(typeof actual,'string');assert.ok(actual.trim());
    assert.deepEqual((actual.match(/\{[A-Za-z0-9_]+\}/g)||[]).sort(),(english.match(/\{[A-Za-z0-9_]+\}/g)||[]).sort(),locale+'/'+namespace+'/'+key);
   }
  }
 }
 assert.deepEqual(Array.from(fixture('en').context.VQLocale.supported),['en','zh-CN','es','pt-BR','ja','de','fr','zh-TW','id','ko']);
});

test('Traditional Chinese aliases preserve script and user selection without Simplified fallback',()=>{
 for(const tag of ['zh-TW','zh-Hant','zh-Hant-TW','zh-HK','zh-MO']){
  const f=fixture('en',{href:'https://playviralquiz.com/?lang='+tag});f.load('i18n-pages');
  assert.equal(f.context.VQLocale.get(),'zh-TW');assert.equal(f.context.document.documentElement.lang,'zh-TW');
  assert.match(f.context.VQLocale.message('pages.newLanguageBank'),/繁體中文會員題庫尚未開放/);
  assert.equal(f.context.VQLocale.normalize('zh-Hans-TW'),'zh-CN');
 }
});

test('new UI locales never request unsupported member questions or premium training',async()=>{
 for(const locale of extras.ready){
  const premium=fixture(locale,{href:'https://playviralquiz.com/premium-library.html?lang='+locale});
  let requests=0,auth=0;premium.context.fetch=async()=>{requests++;throw Error('Must not request unsupported member content');};
  premium.context.VQPlayer.require=()=>{auth++;return true;};premium.context.addEventListener=()=>{};
  for(const file of ['i18n-core','i18n-pages','premium-learning-copy','premium-library'])premium.load(file);
  assert.equal(requests,0);assert.equal(auth,0);assert.equal(premium.context.VQLocale.supportsMemberLocale(),false);
  assert.equal(premium.elements.get('message').textContent,extras.catalogs.pages[locale].newLanguageBank);
  const training=fixture(locale,{href:'https://playviralquiz.com/premium-curriculum.html?lang='+locale});
  training.context.addEventListener=()=>{};
  training.context.VQTrainingAPI={ready:Promise.resolve(),hasSession:()=>true,forget(){},request:async()=>{requests++;throw Error('Must not request unsupported member training');}};
  for(const file of ['training-copy','training-content','training'])training.load(file);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requests,0);
  assert.equal(training.elements.get('training-status').textContent,extras.catalogs.training[locale].languageUnavailable);
 }
});

test('new UI catalogs and public content are explicitly loaded and cached',()=>{
 const files=fs.readdirSync(root).filter(file=>file.endsWith('.html'));
 let pages=0;
 for(const file of files){
  const html=fs.readFileSync(path.join(root,file),'utf8');
  const engine=html.search(/src=["']i18n\.js(?:\?|["'])/);if(engine<0)continue;
  const resource=html.indexOf('src="i18n-new-locales.js"');assert.ok(resource>=0&&resource<engine,file);pages++;
  const consumer=html.search(/src=["'](?:localized-questions|training-content)\.js(?:\?|["'])/);
  if(consumer>=0){const content=html.indexOf('src="localized-content-new-locales.js"');assert.ok(content>=0&&content<consumer,file);}
 }
 assert.ok(pages>=15);
 const sw=fs.readFileSync(path.join(root,'service-worker.js'),'utf8');
 for(const file of ['i18n-new-locales.js','localized-content-new-locales.js'])assert.ok(sw.includes('"/'+file+'"'));
});

test('translated HTML inside a link never inserts another link',()=>{
 for(const file of fs.readdirSync(root).filter(file=>file.endsWith('.html'))){
  const html=fs.readFileSync(path.join(root,file),'utf8');
  for(const match of html.matchAll(/<a\b[^>]*data-i18n-html=["']([^"']+)["'][^>]*>/g)){
   const [namespace,key]=match[1].split('.');
   for(const locale of extras.ready){
    const value=extras.catalogs[namespace]?.[locale]?.[key];
    if(typeof value==='string')assert.doesNotMatch(value,/<a\b/i,locale+'/'+file+'/'+match[1]);
   }
  }
 }
});
