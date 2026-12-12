/* iOS-only public navigation and explanatory presentation. No account or training state. */
(function(root){'use strict';
 const doc=root.document;
 if(!doc)return;
 const text=key=>root.VQIOSDiscoveryCopy?.[root.VQLocale?.get()||'en']?.[key]||root.VQIOSDiscoveryCopy?.en?.[key]||'';
 const localized=path=>root.VQNative?.link(path)||root.VQLocale?.withLocale(path)||path;
 function node(tag,value,className){
  const result=doc.createElement(tag);
  if(value!==undefined)result.textContent=value;
  if(className)result.className=className;
  return result;
 }
 function link(key,path,className){const result=node('a',text(key),className);result.href=localized(path);return result;}
 function mountHome(){
  const hero=doc.querySelector('#app > .lobby-hero');
  if(!hero||hero.dataset.nativeCompact!=='true'||doc.getElementById('ios-skill-discovery'))return;
  const card=node('section',undefined,'ios-discovery-card');card.id='ios-skill-discovery';card.setAttribute('aria-labelledby','ios-discovery-title');
  const heading=node('div',undefined,'ios-discovery-heading'),copy=node('div');
  const title=node('h2',text('headline'));title.id='ios-discovery-title';
  copy.append(node('p',text('eyebrow'),'ios-discovery-eyebrow'),title);
  const mark=node('span',undefined,'ios-discovery-mark');mark.setAttribute('aria-hidden','true');
  heading.append(copy,mark);
  const actions=node('div',undefined,'ios-discovery-actions');
  actions.append(link('tryMethod','premium-curriculum.html?track=logic&unit=logic-ordering','ios-discovery-primary'),
   link('browsePaths','premium-curriculum.html#paths','ios-discovery-secondary'));
  card.append(heading,node('p',text('intro'),'ios-discovery-intro'),actions);
  hero.after(card);
 }
 function mountCurriculum(){
  const hero=doc.querySelector('.training-hero');
  if(!hero||doc.getElementById('ios-learning-sequence'))return;
  const sequence=node('section',undefined,'ios-learning-sequence');sequence.id='ios-learning-sequence';sequence.setAttribute('aria-labelledby','ios-learning-sequence-title');
  const title=node('h2',text('sequenceTitle'));title.id='ios-learning-sequence-title';
  const steps=node('ol');steps.setAttribute('role','list');
  for(const [index,key] of ['example','guided','solo','review'].entries()){
   const item=node('li'),number=node('span',String(index+1).padStart(2,'0'),'ios-learning-number');number.setAttribute('aria-hidden','true');
   const copy=node('div');copy.append(node('h3',text(key+'Title')),node('p',text(key+'Body')));item.append(number,copy);steps.append(item);
  }
  sequence.append(title,steps,node('p',text('languageNote'),'ios-learning-language'));
  hero.append(sequence);
 }
 let mounted=false;
 function mount(){
  if(mounted||!doc.body.classList.contains('native-shell'))return;
  mounted=true;
  if(doc.body.dataset.nativePage==='home'){
   mountHome();
   const app=doc.getElementById('app');
   // The shared shell observes first and compacts each newly rendered home.
   // The identifier guard also handles the mutation caused by this insertion.
   if(app)new MutationObserver(mountHome).observe(app,{childList:true});
  }else if(doc.body.dataset.nativePage==='premium')mountCurriculum();
 }
 if(doc.documentElement.dataset.localeReady==='true'||doc.readyState==='complete')mount();
 else doc.addEventListener('DOMContentLoaded',mount,{once:true});
})(typeof window!=='undefined'?window:globalThis);
