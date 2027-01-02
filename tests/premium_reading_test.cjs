'use strict';
// Isolated synthetic language examples only. Never initiate a session.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'..','premium-library.js'),'utf8');
function reader(locale){
 const ctx={VQLocale:{get:()=>locale}};
 vm.runInNewContext(source.replace('function localizedHints(){',
  'globalThis.read=readingText;return;function localizedHints(){'),ctx);
 return ctx.read;
}
const en=reader('en'),zh=reader('zh-CN');
const q=Object.freeze({question_en:'Jobs use half-open time intervals [start,end); overlapping tasks cannot both be selected. [8,9) [9,10)',
 question_zh:'时间段按左闭右开[start,end)计算。[8,9) [9,10)'});
assert.match(en(q,q.question_en,'prompt'),/exactly when another ends/);
assert.match(zh(q,q.question_zh,'prompt'),/立即开始/);
assert.match(en(q,'finishing before i starts','detail'),/at or before/);
const bits=Object.freeze({question_en:'A binary sequence divisible by 7',question_zh:'二进制序列能被7整除'});
assert.equal(en(bits,'r mod m','hint'),'r mod 7');
assert.equal(zh(bits,'r模m','hint'),'r 模 7');
assert.equal(en(bits,'r mod m','detail'),'r mod m');
assert.equal(en({question_en:'unrelated'},'r mod m','hint'),'r mod m');
for(const locale of ['pt-BR','fr','es','ja','de','ko','zh-TW','id']){
 const same=reader(locale);
 assert.equal(same(q,q.question_en,'prompt'),q.question_en);
 assert.equal(same(bits,'r mod m','hint'),'r mod m');
}
console.log('PASS: bilingual notation, endpoint equality, divisor, other locales unchanged.');
const network={question_en:'Disjoint routes in a model. Two links on route X, route Y has three links.',question_zh:'X路两段、Y路三段。'};
assert.match(en(network,network.question_en,'prompt'),/independently/);
assert.match(zh(network,network.question_zh,'prompt'),/彼此独立/);
assert.match(en(network,'A path fails completely','hint'),/at least one/);
assert.match(en(network,'As the routes share no links, ...','detail'),/links are independent/);
assert.equal(en({question_en:'Two independent components'},'test','prompt'),'test');
