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
const motion={question_en:'A pixel cursor moves 8 columns right and 3 rows up',question_zh:'像素光标向右移动，再向上移动。'};
assert.match(en(motion,motion.question_en,'prompt'),/one square/);
assert.match(zh(motion,motion.question_zh,'prompt'),/一格/);
const wheels={question_en:'Two clockwork wheels regulate a marker.',question_zh:'两个装置转一圈并释放标记。'};
assert.match(en(wheels,'A positive common multiple','hint'),/delay/);
assert.match(zh(wheels,'最小的正公共倍数','hint'),/还要加/);
assert.equal(en({question_en:'Two wheels and no marker.'},'A positive common multiple','hint'),'A positive common multiple');
const markov={question_en:'A two-state game starts in state A.',question_zh:'两状态游戏从A状态开始。'};
assert.match(zh(markov,'b(t+1)=p+q','hint'),/从 B 转到 A/);
assert.match(en(markov,'b(t+1)=p+q','hint'),/moving from B to A/);
const es=reader('es'),route={locale:'es',question:'Un robot se mueve hacia el este o el norte (1,2).'};
assert.match(es(route,route.question,'prompt'),/casilla/);
assert.equal(reader('fr')(route,route.question,'prompt'),route.question);
const tokens={locale:'es',question:'Elige fichas.',hints:['Busca seis fichas','Otra pista','Con seis fichas']};
assert.doesNotMatch(es(tokens,tokens.hints[2],'hint'),/seis/);
assert.equal(es(tokens,tokens.hints[0],'hint'),tokens.hints[0]);
