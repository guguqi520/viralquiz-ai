/* Shared Android and iOS presentation. Reuses the existing game, account and billing handlers. */
(function(root){'use strict';
 const doc=root.document;
 if(!doc)return;
 const page=()=>doc.body.dataset.nativePage;
 const text=key=>root.VQLocale?.message('nativeShell.'+key)||root.VQNativeShellCopy?.en?.[key]||key;
 const link=value=>root.VQNative?.link(value)||value;
 const icon={
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  premium:'<path d="m12 3 3 6 6 3-6 3-3 6-3-6-6-3 6-3z"/>',
  account:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  back:'<path d="m14 5-7 7 7 7"/>'
 };
 function symbol(name){return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+icon[name]+'</svg>';}
 function setText(node,key){
  if(!node)return;
  for(const name of ['data-i18n','data-i18n-html','data-en','data-zh'])node.removeAttribute(name);
  node.textContent=text(key);
 }
 function group(key,className='native-settings-group'){
  const box=doc.createElement('details');box.className=className;
  const summary=doc.createElement('summary');summary.textContent=text(key);box.append(summary);return box;
 }
 function mountHeader(){
  const main=doc.querySelector('body > main');
  const header=main?.querySelector(':scope > header');if(!header)return;
  header.classList.add('native-shell-header');
  const picker=doc.getElementById('locale-picker');if(picker)header.append(picker);
  const back=doc.createElement('button');back.type='button';back.className='native-shell-back';back.setAttribute('aria-label',text('back'));back.innerHTML=symbol('back');
  back.onclick=()=>{
   const event=new CustomEvent('vq:native-back',{cancelable:true});root.dispatchEvent(event);
   if(event.defaultPrevented)return;
   if(root.history.length>1)root.history.back();else root.location.assign(link('index.html'));
  };
  header.prepend(back);
 }
 function mountTabs(){
  const bar=doc.createElement('nav');bar.id='native-tabbar';bar.className='native-tabbar';bar.setAttribute('aria-label',text('navigation'));
  for(const [key,path] of [['home','index.html'],['premium','plans.html'],['account','member-login.html']]){
   const item=doc.createElement('a');item.href=link(path);item.dataset.nativeTab=key;
   item.innerHTML=symbol(key);const label=doc.createElement('span');label.textContent=text(key);item.append(label);
   if(page()===key)item.setAttribute('aria-current','page');
   item.addEventListener('click',event=>{
    if(new URL(item.href,root.location.href).pathname!==root.location.pathname)return;
    event.preventDefault();
    if(key==='home'&&doc.body.dataset.nativeScreen==='game'){
     const back=new CustomEvent('vq:native-back',{cancelable:true});root.dispatchEvent(back);
     if(!back.defaultPrevented)root.location.assign(item.href);
    }else root.scrollTo({top:0,behavior:'auto'});
   });
   bar.append(item);
  }
  doc.body.append(bar);
 }
 function mountHome(){
  const hero=doc.querySelector('#app > .lobby-hero');
  doc.body.dataset.nativeScreen=hero?'home':'game';
  if(!hero||hero.dataset.nativeCompact)return;
  hero.dataset.nativeCompact='true';
  for(const node of hero.querySelectorAll('.hero-facts,.hero-description,.eyebrow,.hero-art-tag,.hero-art-shade'))node.remove();
  const title=hero.querySelector('#hero-title');setText(title,'daily');title?.removeAttribute('aria-label');
  const note=doc.createElement('p');note.className='native-daily-note';note.textContent=text('dailyNote');title?.after(note);
  setText(hero.querySelector('#hero-daily-play'),'start');
  const secondary=doc.createElement('div');secondary.className='native-quick-actions';
  const random=hero.querySelector('.hero-actions .secondary');if(random){setText(random,'random');secondary.append(random);}
  const library=doc.querySelector('#app .library-card a');if(library){setText(library,'library');secondary.append(library);}
  const dailyTop=doc.createElement('div');dailyTop.className='native-daily-top';
  const copy=hero.querySelector('.hero-copy'),art=hero.querySelector('.hero-art'),actions=hero.querySelector('.hero-actions');
  if(copy)dailyTop.append(copy);
  if(art){art.querySelector('img')?.setAttribute('decoding','async');dailyTop.append(art);}
  hero.append(dailyTop);if(actions)hero.append(actions);
  doc.querySelector('#app > .account-strip')?.remove();
  doc.querySelector('#app > .premium-entry')?.remove();
  const hub=doc.getElementById('games');
  const more=group('more','native-game-group native-all-games native-more-games');
  if(hub){
   const heading=doc.createElement('h2');heading.id='games-heading';heading.textContent=text('games');
   hub.querySelector('.hub-intro')?.replaceWith(heading);
   const featured=doc.createElement('div');featured.className='native-featured-games';
   // Move the existing controls: their handlers, locale and sign-in routes stay intact.
   for(const [key,action] of [['logic',"start('logic')"],['trivia',"start('trivia')"],['visual',"start('visual')"],['memory',"extraHome('memory')"]]){
    const tile=[...hub.querySelectorAll('.tile')].find(node=>node.getAttribute('onclick')===action);
    if(tile){tile.dataset.nativeGame=key;if(key==='trivia')setText(tile.querySelector('b'),'gameTrivia');tile.querySelector('.cover')?.setAttribute('focusable','false');featured.append(tile);}
   }
   for(const section of [...hub.querySelectorAll('.challenge-section')]){
    const grid=section.querySelector('.grid');
    if(!grid?.children.length){section.remove();continue;}
    const box=doc.createElement('details');box.className='native-game-group';box.id=section.id;box.setAttribute('name','native-games');
    const summary=doc.createElement('summary');summary.textContent=section.querySelector('h3')?.textContent||text('games');box.append(summary);
    box.append(grid);section.remove();more.append(box);
    box.addEventListener('toggle',()=>{if(box.open)for(const other of more.querySelectorAll(':scope > details.native-game-group'))if(other!==box)other.open=false;});
   }
   hub.append(featured,secondary,more);
  }else{
   hero.after(secondary,more);
  }
  const support=doc.querySelector('#app > .lobby-support');
  if(support){
   support.querySelector('.library-card')?.remove();
   more.append(support);
  }
  more.addEventListener('toggle',()=>{if(!more.open)for(const box of more.querySelectorAll('details[open]'))box.open=false;});
 }
 function mountAccount(){
  const account=doc.getElementById('account');if(!account)return;
  const card=doc.querySelector('.account-card');
  const title=card?.querySelector('h1');
  const intro=card?.querySelector('.account-intro');setText(intro,'signInNote');
  setText(doc.getElementById('continue-play'),'continuePlay');
  const preferences=doc.getElementById('preferences');
  if(preferences){const settings=group('preferences');preferences.before(settings);settings.append(preferences);preferences.querySelector('h3')?.remove();}
  const membership=group('membership');
  const memberStatus=doc.getElementById('membership-status');
  if(memberStatus){
   const statusRow=memberStatus.parentElement;statusRow.before(membership);
   memberStatus.classList.add('native-membership-value');membership.querySelector('summary').append(memberStatus);statusRow.remove();
   for(const id of ['membership-note','refresh-membership']){const node=doc.getElementById(id);if(node)membership.append(node);}
   const actions=account.querySelector('.membership-actions');if(actions)membership.append(actions);
   const paths=account.querySelector('a[href^="premium-curriculum.html"]');if(paths)membership.append(paths.closest('p')||paths);
   const billing=doc.getElementById('billing-section');if(billing)membership.append(billing);
  }
  const help=group('privacyHelp');help.id='native-account-help';card?.after(help);
  const notice=doc.querySelector('.account-notice');
  if(notice){
   const brief=doc.createElement('p');brief.className='native-account-privacy';brief.textContent=text('privacyNote')+' ';
   const privacy=doc.createElement('a');privacy.href=link('privacy.html');privacy.textContent=root.VQNative?.message('privacy')||'Privacy';brief.append(privacy);notice.before(brief);help.append(notice);
  }
  for(const selector of ['.security-card','.deletion-request-entry','main > footer']){const node=doc.querySelector(selector);if(node)help.append(node);}
  // The original public deletion entry remains available inside Help even when signed out.
  doc.getElementById('native-account-tools')?.remove();
  function accountState(){
   const signedIn=!account.classList.contains('hidden');
   doc.body.dataset.nativeAccount=signedIn?'signed-in':'signed-out';setText(title,signedIn?'accountTitle':'signInTitle');
   if(intro)intro.hidden=signedIn;
  }
  accountState();new MutationObserver(accountState).observe(account,{attributes:true,attributeFilter:['class']});
 }
 function compactContent(){
  if(doc.querySelector('.premium-intro'))setText(doc.querySelector('.premium-intro h1'),'memberGames');
  if(doc.querySelector('.training-hero'))setText(doc.querySelector('.training-hero h1'),'skillPaths');
  const trainingNotes=doc.querySelector('.training-notes');
  if(trainingNotes){const notes=doc.createElement('details');notes.className='native-settings-group';const summary=doc.createElement('summary');summary.textContent=trainingNotes.querySelector('h2')?.textContent||text('more');notes.append(summary);trainingNotes.querySelector('h2')?.remove();trainingNotes.before(notes);notes.append(trainingNotes);}
 }
 function mount(){
  if(!doc.body.classList.contains('native-shell')||doc.getElementById('native-tabbar'))return;
  mountHeader();mountTabs();
  if(page()==='home'){
   mountHome();const app=doc.getElementById('app');if(app)new MutationObserver(mountHome).observe(app,{childList:true});
  }else if(page()==='account')mountAccount();else compactContent();
  root.addEventListener('vq:native-back',event=>{
   if(event.defaultPrevented)return;
   const open=[...doc.querySelectorAll('details.native-game-group[open],details.native-settings-group[open]')].pop();
   if(open){event.preventDefault();open.open=false;open.querySelector('summary')?.focus();}
  });
  const keyboardField=node=>node?.matches?.('textarea,input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"])');
  doc.addEventListener('focusin',event=>{if(keyboardField(event.target))doc.body.classList.add('native-keyboard');});
  doc.addEventListener('focusout',()=>root.setTimeout(()=>{if(!keyboardField(doc.activeElement))doc.body.classList.remove('native-keyboard');},0));
 }
 if(doc.documentElement.dataset.localeReady==='true'||doc.readyState==='complete')mount();else doc.addEventListener('DOMContentLoaded',mount,{once:true});
})(typeof window!=='undefined'?window:globalThis);
