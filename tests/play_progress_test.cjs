'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {account, highlights, rows} = require('../play-progress.js');
const copy = require('../daily-habit-copy.js');
const sample = require('../docs/daily-habit-api-examples.json').status_enrolled;

function status(current, best) {
  const state = structuredClone(sample);
  Object.assign(state.progress, {current, best});
  for (const item of state.progress.achievements) item.earned = item.milestone <= best;
  return state;
}
test('only server achievements count, including when a streak resets', () => {
  assert.deepEqual(account(status(0, 9).progress), {current:0, best:9, earned:[3,7], next:14});
  assert.deepEqual(account(status(0, 32).progress), {current:0, best:32, earned:[3,7,14,30], next:null});
  assert.equal(account(status(2, 2).progress).next, 3);
  const inconsistent = status(0, 32).progress;
  inconsistent.achievements[3].earned = false;
  assert.equal(account(inconsistent).next, 30);
  for (const progress of [null, {}, {current:3,best:7}, {...sample.progress,current:-1},
    {...sample.progress,best:1}, {...sample.progress,achievements:[]}]) assert.equal(account(progress), null);
});
test('device badges require real home results, deduplicating categories', () => {
  assert.deepEqual(highlights(), []);
  assert.deepEqual(highlights({stats:{played:0,best:5}, freeQuest:['logic','visual','visual']}), []);
  assert.deepEqual(highlights({stats:{played:1,best:4}}), ['first']);
  assert.deepEqual(highlights({stats:{played:2,best:5},freeQuest:['visual','logic','trivia']}), ['first','perfect','trio']);
  assert.deepEqual(highlights({stats:{played:'2',best:5},freeQuest:'logic trivia visual'}), []);
});

// No DOM library or network access required to exercise presentation events.
class Element {
  constructor(tag, selector) {
    this.tag=tag; this.selector=selector; this.children=[];this.attrs={};this.isConnected=true;
    this.className='';this.classList={add: key=>{this.className+=' '+key;}};
  }
  get lastElementChild(){return this.children.at(-1);}
  set textContent(value){this.text=value;this.children=[];}
  get textContent(){return (this.text || '')+this.children.map(c=>c.textContent).join('');}
  setAttribute(key,value){this.attrs[key]=value;}
  append(...items){for(const el of items)this.insertBefore(el,null);}
  prepend(item){this.insertBefore(item,this.children[0]);}
  insertBefore(item,before){item.parent=this;this.children.splice(before?this.children.indexOf(before):this.children.length,0,item);}
  remove(){this.parent.children.splice(this.parent.children.indexOf(this),1);}
  querySelectorAll(selector){
    return this.children.flatMap(el=>[
      ...(el.selector===selector || el.tag===selector || (selector.startsWith('.') && el.className.split(' ').includes(selector.slice(1)))?[el]:[]),
      ...el.querySelectorAll(selector)
    ]);
  }
  querySelector(selector){return this.querySelectorAll(selector)[0];}
}
function fixture(code) {
  const doc = new Element('document');
  doc.createElement=tag=>new Element(tag);
  doc.getElementById=id=>doc.querySelector('#'+id);
  const link=new Element('a','[data-daily-habit-link]'), caption=new Element('span');
  caption.append(new Element('strong'),new Element('small'));
  link.append(caption,new Element('b','[data-habit-count]'),new Element('span'));
  const card=new Element('div','#progress-card');
  doc.append(link,card,new Element('div','.session-strip'));
  const events={};
  let reads=0, signed=true;
  const window={document:doc,VQLocale:{get:()=>code},VQDailyHabitCopy:copy,
    VQDailyHabitAPI:{hasSession:()=>signed},VQDailyHabitEntry:{mount(){reads++;}},
    addEventListener:(name,cb)=>{events[name]=cb;}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../play-progress.js'),'utf8'),{window});
  return {ui:window.VQPlayProgress, doc, link, card, events, reads:()=>reads, signOut:()=>{signed=false;}};
}
test('all 10 locales show current, best, actual badges and next goal with no duplicate controls', () => {
  assert.deepEqual(Object.keys(rows).sort(),Object.keys(copy).sort());
  for (const code of Object.keys(copy)) {
    const {ui,link,doc,card}=fixture(code);
    const state=status(1,8);
    state.completed_today=true;
    for(let i=0;i<2;i++) {
      ui.mount({stats:{played:1,best:5}});
      ui.capture(link,state);
      ui.journey(state.progress);
    }
    assert.equal(doc.querySelectorAll('.vq-local-medal').length,2);
    assert.equal(link.querySelectorAll('.vq-run-medal').length,4);
    assert.equal(link.querySelectorAll('.is-earned').length,2);
    assert.equal(link.querySelectorAll('.is-next').length,1);
    assert.ok(link.textContent.includes(copy[code].complete));
    assert.ok(link.textContent.includes(copy[code].best));
    assert.ok(link.textContent.includes(rows[code][8]));
    assert.ok(!doc.textContent.includes('undefined'));
    for(const target of [link,card]) {
      assert.equal(target.querySelectorAll('progress').length,1);
      assert.equal(target.querySelector('progress').max,14);
      assert.equal(target.querySelector('progress').value,1);
      assert.ok(target.querySelector('progress').attrs['aria-label'].includes(rows[code][0]));
    }
    ui.journey(status(0,32).progress);
    assert.equal(card.querySelector('progress'),undefined);
    assert.ok(card.textContent.includes(rows[code][1]));
  }
});
test('no previous account data during sign-out, missing consent, or history restore', () => {
  const {ui,link,events,reads,signOut}=fixture('en');
  const state=status(29,29);
  ui.mount();
  ui.capture(link,state);
  assert.ok(link.textContent.includes('29 days'));
  events.pagehide();
  assert.ok(!link.textContent.includes('29 days'));
  events.pageshow({persisted:false});
  events.pageshow({persisted:true});
  assert.equal(reads(),1);
  ui.capture(link,{...state,age_eligible:false});
  assert.equal(link.querySelector('progress'),undefined);
  ui.capture(link,state);
  events['vq:native-session-changed']({detail:{reason:'invalidated'}});
  assert.equal(link.querySelector('progress'),undefined);
  events['vq:native-session-changed']({detail:{reason:'loaded'}});
  assert.equal(reads(),2);
  signOut();
  ui.capture(link,state);
  assert.equal(link.querySelectorAll('.is-earned').length,0);
  assert.ok(link.textContent.includes(copy.en.signin));
});
