'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');
const {webcrypto,createHash} = require('node:crypto');
const source = fs.readFileSync('mobile/native/web/native-reminders.js','utf8');
const accountId = '11111111-2222-4333-8444-555555555555';
const options = {accountId,time:'20:00',timeZone:'Australia/Perth',title:'Daily journey',body:'A few minutes for your next challenge.',serverNow:'2026-12-13T10:00:00.123456Z',completedDate:'2026-12-12'};
function fixture(platform='android',custom={}) {
  const calls=[], events={};
  const plugin={};
  for(const method of ['status','enable','sync','disable','clearAccount']) plugin[method]=custom[method]|| (async payload=>{calls.push({method,payload});return {available:true,enabled:method==='enable',permission:'granted',platform};});
  const window={crypto:webcrypto,addEventListener:(name,listener)=>{events[name]=listener;},Capacitor:{getPlatform:()=>platform,isNativePlatform:()=>platform!=='web',registerPlugin:name=>{assert.equal(name,'ViralQuizReminders');return plugin;}}};
  vm.runInNewContext(source,{window,TextEncoder,Uint8Array,Date,Intl,Error,Array,Number,Object});
  return {api:window.VQNativeReminders,calls,events};
}
test('startup and web fallback never ask permission or call native',async()=>{
  const native=fixture();assert.equal(native.calls.length,0);
  const f=fixture('web');assert.equal((await f.api.enable(options)).available,false);
  assert.equal((await f.api.sync(options)).enabled,false);assert.equal(f.calls.length,0);
});
test('only explicit enable reaches the permission-capable method; payload has opaque owner and no account/token',async()=>{
  const f=fixture();await f.api.status({accountId});await f.api.sync(options);await f.api.enable(options);
  assert.deepEqual(f.calls.map(c=>c.method),['status','sync','enable']);
  const data=f.calls[2].payload;
  assert.equal(data.accountKey,createHash('sha256').update('viralquiz-reminder-account-v1:'+accountId).digest('hex'));
  assert.equal(data.serverNow,'2026-12-13T10:00:00.123Z');assert.equal(data.completedDate,'2026-12-12');
  assert.deepEqual(Object.keys(data).sort(),['accountKey','body','completedDate','serverNow','time','timeZone','title'].sort());
  assert.ok(!JSON.stringify(data).includes(accountId));
});
test('sync can update server completion without re-entering reminder copy/time',async()=>{
  const f=fixture('ios');await f.api.sync({accountId,timeZone:'America/New_York',serverNow:options.serverNow,completedDate:'2026-12-13'});
  assert.equal(f.calls.length,1);assert.equal(f.calls[0].method,'sync');assert.equal(f.calls[0].payload.completedDate,'2026-12-13');
  assert.ok(!('time' in f.calls[0].payload));
});
test('invalid calendar dates, IANA zone, wall time and text fail before native call',async()=>{
  for(const invalid of [{completedDate:'2026-02-30'},{completedDate:'2026-99-01'},{timeZone:'Not/AZone'},{time:'24:00'},
    {serverNow:'2026-02-30T10:00:00Z'},{serverNow:'2026-12-13T10:00:00+08:00'},{serverNow:Date.now()},
    {title:''},{body:'secret\nline'},{body:'😀'.repeat(241)},{accountId:'email@example.com'}]) {
    const f=fixture();await assert.rejects(f.api.enable({...options,...invalid}),/reminder_(invalid|account_required)/);assert.equal(f.calls.length,0);
  }
});
test('logout fences an in-flight permission result and clears native state',async()=>{
  let resolve,entered;const ready=new Promise(r=>entered=r), pending=new Promise(r=>resolve=r);
  const f=fixture('android',{enable:()=>{entered();return pending;}});
  const op=f.api.enable(options);await ready;await f.api.clearAccount();resolve({enabled:true});
  await assert.rejects(op,/reminder_cancelled/);assert.equal(f.calls[0].method,'clearAccount');
});
test('a newer account sync cannot accept the older account operation result',async()=>{
  let resolve,entered;const ready=new Promise(r=>entered=r), pending=new Promise(r=>resolve=r);
  const f=fixture('ios',{enable:()=>{entered();return pending;}});
  const op=f.api.enable(options);await ready;await f.api.sync({...options,accountId:'new-owner'});resolve({enabled:true});
  await assert.rejects(op,/reminder_cancelled/);assert.equal(f.calls[0].method,'sync');
});
test('session refresh retains opt-in; actual clear cancels without permission or network',async()=>{
  const f=fixture();f.events['vq:native-session-changed']({detail:{reason:'saved'}});
  f.events['vq:native-session-changed']({detail:{reason:'loaded'}});assert.equal(f.calls.length,0);
  f.events['vq:native-session-changed']({detail:{reason:'cleared'}});assert.equal(f.calls.length,1);assert.equal(f.calls[0].method,'clearAccount');
});
test('denied and failed native operations are returned honestly',async()=>{
  const f=fixture('ios',{enable:async()=>({enabled:false,permission:'denied'}),sync:async()=>{throw Error('reminder_unavailable');}});
  assert.equal((await f.api.enable(options)).enabled,false);
  await assert.rejects(f.api.sync(options),/reminder_unavailable/);
});
