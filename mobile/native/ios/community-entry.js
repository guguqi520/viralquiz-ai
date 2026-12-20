/* Optional native social discovery after completed public rounds. No follower,
 * account, score or payment data is read. Only a local prompt timestamp is saved. */
(function(root){'use strict';
 const doc=root.document;if(!doc)return;
 const KEY='vq_community_prompt_seen_v1',WEEK=7*24*60*60*1000;
 const PROFILES=Object.freeze({Instagram:'https://www.instagram.com/playviralquiz/',Facebook:'https://www.facebook.com/ViralQuizAI'});
 const dismissCopy={en:'Dismiss suggestion','zh-CN':'关闭关注建议',es:'Cerrar sugerencia','pt-BR':'Fechar sugestão',ja:'おすすめを閉じる',de:'Vorschlag schließen',fr:'Fermer la suggestion','zh-TW':'關閉追蹤建議',id:'Tutup saran',ko:'추천 닫기'};
 const locale=()=>root.VQLocale?.get()||'en';
 const text=key=>root.VQCommunityCopy?.[locale()]?.[key]||root.VQCommunityCopy?.en?.[key]||'';
 const link=value=>root.VQNative?.link(value)||root.VQLocale?.withLocale(value)||value;
 const node=(tag,value,className)=>{const item=doc.createElement(tag);if(value!==undefined)item.textContent=value;if(className)item.className=className;return item;};
 let seenThisPage=false,visibility=null,suspended=false;
 function eligible(){
  if(seenThisPage)return false;
  try{const previous=Number(root.localStorage.getItem(KEY)),now=Date.now();if(Number.isFinite(previous)&&previous>0&&previous<=now+60000&&now-previous<WEEK)return false;}catch{}
  return true;
 }
 function recordSeen(){
  if(suspended||seenThisPage)return;
  seenThisPage=true;visibility?.disconnect();
  try{root.localStorage.setItem(KEY,String(Date.now()));}catch{}
 }
 function observe(card){
  visibility?.disconnect();
  if(typeof root.IntersectionObserver!=='function'){if(!card.parentElement?.hidden)recordSeen();return;}
  const observer=new root.IntersectionObserver(entries=>{
   if(visibility!==observer||card.parentElement?.hidden||doc.getElementById('ios-social-prompt')!==card)return;
   if(entries.some(entry=>entry.target===card&&entry.isIntersecting&&entry.intersectionRatio>=.25))recordSeen();
  },{threshold:.25});
  visibility=observer;observer.observe(card);
 }
 function prompt(parent){
  if(doc.getElementById('ios-social-prompt')||!eligible())return;
  const card=node('aside',undefined,'ios-social-prompt');card.id='ios-social-prompt';card.setAttribute('aria-labelledby','ios-social-title');
  const title=node('h3',text('resultTitle'));title.id='ios-social-title';
  const links=node('div',undefined,'ios-social-links');
  for(const [name,url]of Object.entries(PROFILES)){const anchor=node('a',name);anchor.href=url;anchor.target='_blank';anchor.rel='noopener noreferrer';anchor.addEventListener('click',recordSeen);links.append(anchor);}
  const close=node('button','×','ios-social-dismiss');close.type='button';close.setAttribute('aria-label',dismissCopy[locale()]||dismissCopy.en);close.addEventListener('click',()=>{recordSeen();visibility?.disconnect();card.remove();});
  card.append(close,title,node('p',text('resultBody')),links);parent.append(card);observe(card);
 }
 function mount(){
  if(!doc.body.classList.contains('native-shell'))return;
  if(doc.body.dataset.nativePage==='home'){
   const result=doc.querySelector('#app > .result-panel');
   if(result){prompt(result);return;}
   const hero=doc.querySelector('#app > .lobby-hero');
   if(!hero||hero.dataset.nativeCompact!=='true')return;
  }else if(root.location.pathname.endsWith('/free-library.html')){
   const result=doc.getElementById('result');if(result)prompt(result);return;
  }
  if(doc.getElementById('ios-community-entry'))return;
  let parent;
  if(doc.body.dataset.nativePage==='home')parent=doc.getElementById('app');
  else if(doc.body.dataset.nativePage==='account')parent=doc.querySelector('.account-card')||doc.querySelector('main');
  else if(root.location.pathname.endsWith('/contact.html'))parent=doc.querySelector('footer');
  if(!parent)return;
  const anchor=node('a',undefined,'ios-community-entry');anchor.id='ios-community-entry';anchor.href=link('community.html');
  const labels=node('span'),arrow=node('span','↗','community-entry-arrow');arrow.setAttribute('aria-hidden','true');labels.append(node('strong',text('entryTitle')),node('small',text('entryBody')));anchor.append(labels,arrow);parent.append(anchor);
 }
 function ready(){
  mount();
  const app=doc.getElementById('app');if(app)new root.MutationObserver(mount).observe(app,{childList:true});
  const result=root.location.pathname.endsWith('/free-library.html')?doc.getElementById('result'):null;
  if(result)new root.MutationObserver(()=>{
   if(result.hidden){
    if(seenThisPage){visibility?.disconnect();doc.getElementById('ios-social-prompt')?.remove();}
   }else{
    prompt(result);
    if(typeof root.IntersectionObserver!=='function'&&doc.getElementById('ios-social-prompt'))recordSeen();
   }
  }).observe(result,{attributes:true,attributeFilter:['hidden']});
 }
 root.addEventListener('pagehide',()=>{suspended=true;visibility?.disconnect();visibility=null;});
 // A cached document keeps the original card and skips DOMContentLoaded.
 // Recheck the shared cooldown before watching an unviewed result again.
 root.addEventListener('pageshow',()=>{
  if(!suspended)return;
  suspended=false;
  const card=doc.getElementById('ios-social-prompt');if(!card||seenThisPage)return;
  if(!eligible()){card.remove();return;}
  observe(card);
 });
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
})(typeof window!=='undefined'?window:globalThis);
