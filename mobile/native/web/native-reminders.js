/* Local notification adapter. Only enable(), called by an explicit player action,
 * may request permission. This module never fetches identity or grants progress. */
(function(root){
  'use strict';
  var cap=root.Capacitor, platform=cap&&cap.getPlatform?cap.getPlatform():'web';
  var native=!!(cap&&cap.isNativePlatform&&cap.isNativePlatform()&&/^(android|ios)$/.test(platform));
  var plugin=null;
  if(native)try{plugin=cap.registerPlugin?cap.registerPlugin('ViralQuizReminders'):cap.Plugins&&cap.Plugins.ViralQuizReminders;}catch(_){}
  var generation=0;
  function error(code){return new Error(code);}
  function unavailable(){return {available:false,platform:platform,permission:'unavailable',enabled:false,scheduledCount:0,nextAt:null};}
  function date(value){
    if(value==null||value==='')return '';
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value+'T00:00:00Z'))||new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value)throw error('reminder_invalid');
    return value;
  }
  function clock(value){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value)||!Number.isFinite(Date.parse(value)))throw error('reminder_invalid');
    date(value.slice(0,10));
    return new Date(value).toISOString();
  }
  async function key(accountId){
    if(typeof accountId!=='string'||!/^[A-Za-z0-9-]{1,80}$/.test(accountId))throw error('reminder_account_required');
    if(!root.crypto||!root.crypto.subtle)throw error('reminder_unavailable');
    var bytes=new TextEncoder().encode('viralquiz-reminder-account-v1:'+accountId);
    return Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes)),function(v){return v.toString(16).padStart(2,'0');}).join('');
  }
  function payload(input,accountKey,full){
    var out={accountKey:accountKey,serverNow:clock(input.serverNow),completedDate:date(input.completedDate)};
    if(typeof input.timeZone!=='string'||!input.timeZone||input.timeZone.length>80)throw error('reminder_invalid');
    try{new Intl.DateTimeFormat('en',{timeZone:input.timeZone}).format(0);}catch(_){throw error('reminder_invalid');}
    out.timeZone=input.timeZone;
    if(input.time!=null){if(typeof input.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time))throw error('reminder_invalid');out.time=input.time;}
    ['title','body'].forEach(function(name){
      if(input[name]!=null){var text=input[name];if(typeof text!=='string'||!text.trim()||Array.from(text).length>(name==='title'?80:240)||/[\u0000-\u001f\u007f]/.test(text))throw error('reminder_invalid');out[name]=text.trim();}
    });
    if(full&&(!out.time||!out.title||!out.body))throw error('reminder_invalid');
    return out;
  }
  async function change(method,input){
    if(!plugin)return unavailable();
    input=input||{};
    var token=++generation, accountKey=await key(input.accountId);
    if(token!==generation)throw error('reminder_cancelled');
    var data=payload(input,accountKey,method==='enable');
    var result=await plugin[method](data);
    if(token!==generation)throw error('reminder_cancelled');
    return result;
  }
  async function clear(method){
    ++generation;
    return plugin?plugin[method]():unavailable();
  }
  root.VQNativeReminders=Object.freeze({
    status:async function(input){
      if(!plugin)return unavailable();
      var token=generation, accountKey=await key(input&&input.accountId);
      if(token!==generation)throw error('reminder_cancelled');
      var result=await plugin.status({accountKey:accountKey});
      if(token!==generation)throw error('reminder_cancelled');
      return result;
    },
    enable:function(input){return change('enable',input);},
    sync:function(input){return change('sync',input);},
    disable:function(){return clear('disable');},
    clearAccount:function(){return clear('clearAccount');}
  });
  root.addEventListener('vq:native-session-changed',function(event){
    // Ordinary saved/refreshed events retain the same player's opt-in.
    if(event.detail&&event.detail.reason==='cleared')clear('clearAccount').catch(function(){});
  });
})(window);
