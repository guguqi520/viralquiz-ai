'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname, '..', 'guest-practice.js'), 'utf8');
for (const shell of ['Capacitor','VQNative','VQNativeSession']) {
  const window = {[shell]:{}};
  vm.runInNewContext(src, {window});
  assert.equal(window.VQGuestPractice, undefined);
}
// Inject access in the test sandbox only. No public answer key in the runtime API.
const ctx = {window:{}};
vm.runInNewContext(src.replace('  const mounted = new WeakMap();',
  '  window.testData = {copy,round,languages,targets}; return;'),ctx);
const {copy,round,languages,targets} = ctx.window.testData;
assert.equal(new Set(languages).size,10);
for (const [key,row] of Object.entries(copy)) {
  assert.equal(row.length,languages.length,key);
  assert.ok(row.every(s => s.trim()),key);
}
const guide = fs.readFileSync(path.join(__dirname,'..','field-guide.html'),'utf8');
for (const slug of Object.values(targets)) assert.ok(guide.includes('id="'+slug+'"'),slug);

// Reconstruct the answers from visible clues, independently of the option builder.
function solve(q) {
  const text = q.prompt;
  switch (q.kind) {
    case 'hunt': return text.match(/◆/g).length;
    case 'spin': return '↑→↓←'[('↑→↓←'.indexOf(text)+q.degrees / 90) % 4];
    case 'sequence': {
      const nums = text.match(/\d+/g).map(Number);
      assert.equal(nums.length,5);
      assert.equal(nums[1]-nums[0],nums[3]-nums[2]);
      assert.equal(nums[2]-nums[1],nums[4]-nums[3]);
      assert.notEqual(nums[1]-nums[0],nums[2]-nums[1]);
      return nums[4]+nums[3]-nums[2];
    }
    case 'frame': return text.match(/■/g).length;
    case 'balance': {
      const [total,gap] = text.match(/\d+/g).map(Number);
      return (total-gap)/2;
    }
    case 'pairs': {
      const dots = text.match(/●/g).length;
      return Array.from({length:dots},(_,i)=>i).reduce((x,y)=>x+y,0);
    }
    case 'mirror': return text.split('  ┃')[0].split(' ').reverse()
      .map(ch=>({'←':'→','→':'←','↓':'↓','↑':'↑'})[ch]).join(' ');
    default: assert.fail('Unknown puzzle family');
  }
}
const previous = [], kinds = new Set();
let count = 0;
for (let day=20400; day<24100; day++) {
  const cards = round(day);
  assert.equal(cards.length,5);
  assert.equal(new Set(cards.map(card=>card.kind)).size,5);
  const today = new Set();
  for (const q of cards) {
    assert.equal(q.choices.length,4);
    assert.equal(new Set(q.choices).size,4);
    assert.equal(q.choices[q.answerSlot],String(solve(q)));
    assert.ok(q.steps && copy[q.kind] && copy[q.kind+'Tip'] && targets[q.kind]);
    const key = q.kind + q.prompt + String(q.degrees);
    assert.ok(!previous.some(set=>set.has(key)), 'Repeat within seven days: '+day+' '+q.kind);
    kinds.add(q.kind);
    today.add(key);
    count++;
  }
  previous.push(today);
  if (previous.length>6) previous.shift();
}
assert.equal(kinds.size,7);
console.log('Guest practice passed:',count,'questions, 7 families, 10 languages, no duplicates in a rolling week.');
