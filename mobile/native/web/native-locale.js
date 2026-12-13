/* Native-only, synchronous language snapshot. Never changes an open document's locale. */
(function(root){'use strict';
 const LIMIT=32,MAX_TAG=64,MAX_JSON=4096,tag=/^[A-Za-z]{2,8}(?:[-_][A-Za-z0-9]{1,8})*$/;
 let local=false;
 try{const url=new URL(root.location.href);local=['https:','capacitor:'].includes(url.protocol)&&url.hostname==='localhost'&&!url.port&&!url.username&&!url.password;}catch{}
 if(!local)return;
 function validate(value){
  if(typeof value==='string'){
   if(value.length>MAX_JSON)return [];
   try{value=JSON.parse(value);}catch{return [];}
  }
  if(!Array.isArray(value)||value.length>LIMIT||value.some(item=>typeof item!=='string'||item.length>MAX_TAG||!tag.test(item)))return [];
  const seen=new Set();return value.filter(item=>{const key=item.toLowerCase().replace(/_/g,'-');if(seen.has(key))return false;seen.add(key);return true;});
 }
 function read(){
  try{if(typeof root.VQNativeLocaleHost?.getLanguages==='function')return validate(root.VQNativeLocaleHost.getLanguages());}catch{return [];}
  return validate(root.__VQ_NATIVE_LANGUAGES__);
 }
 let languages=read();
 function refresh(){
  const next=read(),changed=JSON.stringify(next)!==JSON.stringify(languages);languages=next;
  if(changed&&typeof root.CustomEvent==='function')root.dispatchEvent(new root.CustomEvent('vq:native-locale-changed',{detail:{languages:languages.slice()}}));
  return Promise.resolve(languages.slice());
 }
 root.VQNativeLocale=Object.freeze({getLanguages:()=>languages.slice(),ready:Promise.resolve(languages.slice()),refresh});
 root.addEventListener('vq:native-locale-snapshot',refresh);
 root.addEventListener('pageshow',refresh);
 root.document?.addEventListener('visibilitychange',()=>{if(root.document.visibilityState==='visible')void refresh();});
})(typeof window!=='undefined'?window:globalThis);
