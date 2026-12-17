/* Shared Android and iOS presentation. Reuses the existing game, account and billing handlers. */
(function(root){'use strict';
 const doc=root.document;
 if(!doc)return;
 const page=()=>doc.body.dataset.nativePage;
 const text=key=>root.VQLocale?.message('nativeShell.'+key)||root.VQNativeShellCopy?.en?.[key]||key;
 const link=value=>root.VQNative?.link(value)||value;
 const memberStates=['signed-out','checking','active','free','unavailable'];
 let memberStatus='signed-out',updateAccount=()=>{},queueTabbarMeasure=()=>{};
 function readMemberStatus(){
  try{const status=root.VQNativeMemberState?.read()?.status;return memberStates.includes(status)?status:'unavailable';}catch{return 'unavailable';}
 }
 const icon={
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  premium:'<path d="m12 3 3 6 6 3-6 3-3 6-3-6-6-3 6-3z"/>',
  training:'<path d="M4 18h5v-5h5V8h6M16 4h4v4"/><path d="M4 6v14h16"/>',
  account:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  back:'<path d="m14 5-7 7 7 7"/>'
 };
 function symbol(name){return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+icon[name]+'</svg>';}
 function setText(node,key){
  if(!node)return;
  for(const name of ['data-i18n','data-i18n-html','data-en','data-zh'])node.removeAttribute(name);
  if(node.textContent!==text(key))node.textContent=text(key);
 }
 function pageLink(scope,path){
  const target=new URL(path,root.location.href);
  return [...scope.querySelectorAll('a[href]')].find(node=>{
   try{const url=new URL(node.href,root.location.href);return url.origin===target.origin&&url.pathname===target.pathname;}catch{return false;}
  });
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
 function makeTab(key,path,labelKey=key){
   const item=doc.createElement('a');item.href=link(path);item.dataset.nativeTab=key;
   item.innerHTML=symbol(key);const label=doc.createElement('span');label.textContent=text(labelKey);item.append(label);
   item.addEventListener('click',event=>{
    if(new URL(item.href,root.location.href).pathname!==root.location.pathname)return;
    event.preventDefault();
    if(key==='home'&&doc.body.dataset.nativeScreen==='game'){
     const back=new CustomEvent('vq:native-back',{cancelable:true});root.dispatchEvent(back);
     if(!back.defaultPrevented)root.location.assign(item.href);
    }else root.scrollTo({top:0,behavior:'auto'});
   });
   return item;
 }
 function mountTabs(){
  const bar=doc.createElement('nav');bar.id='native-tabbar';bar.className='native-tabbar';bar.setAttribute('aria-label',text('navigation'));
  for(const [key,path] of [['home','index.html'],['premium','plans.html'],['account','member-login.html']])bar.append(makeTab(key,path));
  doc.body.append(bar);
  watchTabbarSpace(bar);
 }
 function watchTabbarSpace(bar){
  const main=doc.querySelector('body > main');if(!main)return;
  let queued=false,lastHeight=-1;
  const measure=()=>{
   queued=false;
   const height=Math.ceil(bar.getBoundingClientRect().height);
   if(!Number.isFinite(height)||height<0||height===lastHeight)return;
   lastHeight=height;main.style.setProperty('--native-tabbar-height',height+'px');
  };
  const schedule=()=>{
   if(queued)return;queued=true;
   if(typeof root.requestAnimationFrame==='function')root.requestAnimationFrame(measure);
   else root.setTimeout(measure,0);
  };
  queueTabbarMeasure=schedule;
  if(typeof root.ResizeObserver==='function')new root.ResizeObserver(schedule).observe(bar);
  // Text/locale changes and explicit font styles also work on older WebViews.
  // The measured property lives on main, outside these observed attributes.
  if(typeof root.MutationObserver==='function'){
   new root.MutationObserver(schedule).observe(bar,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','style','hidden']});
   new root.MutationObserver(schedule).observe(doc.body,{attributes:true,attributeFilter:['class','style','data-native-screen']});
   new root.MutationObserver(schedule).observe(doc.documentElement,{attributes:true,attributeFilter:['class','style','lang']});
  }
  for(const event of ['resize','orientationchange','pageshow'])root.addEventListener(event,schedule);
  root.visualViewport?.addEventListener?.('resize',schedule);
  doc.addEventListener('visibilitychange',()=>{if(!doc.hidden)schedule();});
  doc.fonts?.ready?.then(schedule,()=>{});doc.fonts?.addEventListener?.('loadingdone',schedule);
  schedule();
 }
 function updateTabs(){
  const bar=doc.getElementById('native-tabbar');if(!bar)return;
  const active=memberStatus==='active',unconfirmed=['checking','unavailable'].includes(memberStatus);
  const premium=bar.querySelector('[data-native-tab="premium"]');
  premium.href=link(active||unconfirmed?'premium-library.html':'plans.html');
  setText(premium.querySelector('span'),active?'memberTabChallenges':'premium');
  let training=bar.querySelector('[data-native-tab="training"]');
  if(active&&!training){training=makeTab('training','premium-curriculum.html','memberTabTraining');bar.querySelector('[data-native-tab="account"]').before(training);}
  if(!active)training?.remove();
  // Plans, questions and training share a page category but are distinct destinations.
  for(const item of bar.querySelectorAll('[data-native-tab]')){
   const current=new URL(item.href,root.location.href).pathname===root.location.pathname;
   if(current)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');
  }
  queueTabbarMeasure();
 }
 function mountMemberStatus(){
  const header=doc.querySelector('.native-shell-header');if(!header)return;
  const status=doc.createElement('div');status.id='native-member-status';status.hidden=true;status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');
  const badge=doc.createElement('span');badge.className='native-member-badge';badge.innerHTML=symbol('premium');
  const label=doc.createElement('span');label.id='native-member-status-label';badge.append(label);
  const detail=doc.createElement('span');detail.className='native-member-status-detail';
  const retry=doc.createElement('button');retry.type='button';retry.className='native-member-retry';setText(retry,'memberRetry');
  retry.onclick=()=>{try{Promise.resolve(root.VQNativeMemberState?.refresh()).catch(()=>{}).finally(syncMemberPresentation);}catch{syncMemberPresentation();}};
  status.append(badge,detail,retry);header.after(status);
 }
 function memberAction(kind,id){
  const training=kind==='training';
  const action=doc.createElement('a');action.id=id;action.className='native-member-action native-member-action-'+kind;action.href=link(training?'premium-curriculum.html':'premium-library.html');
  const art=doc.createElement('div');art.className='native-member-action-art';art.setAttribute('aria-hidden','true');
  if(training){
   const steps=doc.createElement('div');steps.className='native-member-steps';
   for(const number of ['01','02','03']){const step=doc.createElement('span');step.textContent=number;steps.append(step);}art.append(steps);
  }else{
   const picture=doc.createElement('div');picture.className='native-premium-cover';picture.innerHTML=root.VQCoverArt?.markup('premium')||'';art.append(picture);
  }
  const tag=doc.createElement('span');tag.className='native-member-action-tag';setText(tag,training?'memberTrainingTag':'memberChallengeTag');art.append(tag);
  const copy=doc.createElement('div');copy.className='native-member-action-copy';
  const title=doc.createElement('h3');setText(title,training?'memberTraining':'memberPlay');
  const description=doc.createElement('p');setText(description,training?'memberTrainingNote':'memberPlayNote');
  const open=doc.createElement('span');open.className='native-member-action-open';setText(open,'memberOpen');const arrow=doc.createElement('span');arrow.setAttribute('aria-hidden','true');arrow.textContent='→';open.append(arrow);
  copy.append(title,description,open);action.append(art,copy);return action;
 }
 function makeMemberHub(isPlans){
  const hub=doc.createElement('section');hub.id='native-member-hub';hub.setAttribute('aria-labelledby','native-member-heading');
  const intro=doc.createElement('div');intro.className='native-member-intro';
  const copy=doc.createElement('div');
  const heading=doc.createElement(isPlans?'h1':'h2');heading.id='native-member-heading';setText(heading,'memberHomeTitle');
  const note=doc.createElement('p');setText(note,'memberHomeNote');copy.append(heading,note);
  const mark=doc.createElement('img');mark.src='brand-mark-192.png';mark.alt='';mark.width=64;mark.height=64;mark.decoding='async';
  intro.append(copy,mark);
  const actions=doc.createElement('div');actions.className='native-member-actions';actions.append(memberAction('challenges','native-member-challenges'),memberAction('training','native-member-training'));
  hub.append(intro,actions);
  if(isPlans){const manage=doc.createElement('a');manage.className='native-member-manage';manage.href=link('member-login.html#native-membership-settings');setText(manage,'memberManage');hub.append(manage);}
  return hub;
 }
 function updateMemberHub(){
  const existing=doc.getElementById('native-member-hub');
  const home=page()==='home'&&doc.body.dataset.nativeScreen==='home'?doc.querySelector('#app > .lobby-hero'):null;
  const plans=doc.querySelector('.native-plan-heading');
  if(memberStatus==='active'&&(home||plans)){
   if(!existing)(home||plans).before(makeMemberHub(!!plans));
  }else existing?.remove();
  const heading=doc.getElementById('games-heading');if(heading)setText(heading,memberStatus==='active'?'memberOtherGames':'games');
 }
 function syncMemberPresentation(){
  // The read-only controller owns membership verification; DOM events only request a repaint.
  memberStatus=readMemberStatus();doc.body.dataset.nativeMember=memberStatus;doc.body.classList.toggle('native-member',memberStatus==='active');
  const status=doc.getElementById('native-member-status');
  if(status){
   status.hidden=memberStatus==='signed-out'||memberStatus==='free';
   setText(status.querySelector('#native-member-status-label'),memberStatus==='active'?'memberBadge':memberStatus==='checking'?'memberChecking':'memberUnavailable');
   const detail=status.querySelector('.native-member-status-detail');detail.hidden=memberStatus!=='active';setText(detail,'memberStatus');
   status.querySelector('.native-member-retry').hidden=memberStatus!=='unavailable';
  }
  updateTabs();updateMemberHub();updateAccount();
 }
 function mountHome(){
  const hero=doc.querySelector('#app > .lobby-hero');
  doc.body.dataset.nativeScreen=hero?'home':'game';
  if(!hero)return;
  if(hero.dataset.nativeCompact){updateMemberHub();return;}
  hero.dataset.nativeCompact='true';
  for(const node of hero.querySelectorAll('.hero-facts,.hero-description,.eyebrow,.hero-art-tag,.hero-art-shade'))node.remove();
  const title=hero.querySelector('#hero-title');setText(title,'daily');title?.removeAttribute('aria-label');
  const kicker=doc.createElement('small');kicker.className='native-daily-kicker';setText(kicker,'dailyLabel');title?.before(kicker);
  const note=doc.createElement('p');note.className='native-daily-note';note.textContent=text('dailyNote');title?.after(note);
  setText(hero.querySelector('#hero-daily-play'),'start');
  const secondary=doc.createElement('div');secondary.className='native-quick-actions';
  const random=hero.querySelector('.hero-actions .secondary');if(random){setText(random,'random');secondary.append(random);}
  const library=doc.querySelector('#app .library-card a');if(library){setText(library,'library');secondary.append(library);}
  const dailyTop=doc.createElement('div');dailyTop.className='native-daily-top';
  const copy=hero.querySelector('.hero-copy'),art=hero.querySelector('.hero-art'),actions=hero.querySelector('.hero-actions');
  if(copy)dailyTop.append(copy);
  if(art){
   art.querySelector('img')?.setAttribute('decoding','async');
   art.querySelector('svg.cover')?.setAttribute('preserveAspectRatio','xMidYMid slice');
   dailyTop.append(art);
  }
  hero.append(dailyTop);if(actions)hero.append(actions);
  doc.querySelector('#app > .account-strip')?.remove();
  doc.querySelector('#app > .premium-entry')?.remove();
  const hub=doc.getElementById('games');
  const more=group('more','native-game-group native-all-games native-more-games');
  if(hub){
   const heading=doc.createElement('h2');heading.id='games-heading';heading.textContent=text('games');
   hub.querySelector('.hub-intro')?.replaceWith(heading);
   const featured=doc.createElement('div');featured.className='native-featured-games';
   // Six directly visible choices retain the original account and age-gated handlers.
   const tiles=[...doc.querySelectorAll('#app .tile')];
   for(const [key,action] of [['rules',"VQPuzzleLab.start('rules')"],['balance',"VQPuzzleLab.start('balance')"],['repair',"VQPuzzleLab.start('repair')"],['logic',"start('logic')"],['visual',"start('visual')"],['memory',"extraHome('memory')"]]){
    const tile=tiles.find(node=>node.getAttribute('onclick')===action);
    if(tile){
     tile.dataset.nativeGame=key;
     if(['logic','visual','memory'].includes(key))setText(tile.querySelector('.tile-subtitle'),key+'Note');
     tile.querySelector('.cover')?.setAttribute('focusable','false');featured.append(tile);
    }
   }
   doc.getElementById('puzzle-lab')?.remove();
   for(const section of [...hub.querySelectorAll('.challenge-section')]){
    const grid=section.querySelector('.grid');
    if(!grid?.children.length){section.remove();continue;}
    const box=doc.createElement('section');box.className='native-game-category';box.id=section.id;
    const heading=doc.createElement('h3');heading.textContent=section.querySelector('h3')?.textContent||text('games');box.append(heading);
    box.append(grid);section.remove();more.append(box);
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
  updateMemberHub();
 }
 function mountAccount(){
  const account=doc.getElementById('account');if(!account)return;
  const card=doc.querySelector('.account-card');
  const title=card?.querySelector('h1');
  const intro=card?.querySelector('.account-intro');setText(intro,'signInNote');
  setText(doc.getElementById('continue-play'),'continuePlay');
  const preferences=doc.getElementById('preferences');
  if(preferences){const settings=group('preferences');preferences.before(settings);settings.append(preferences);preferences.querySelector('h3')?.remove();}
  const membership=group('membership');membership.id='native-membership-settings';
  const statusValue=doc.getElementById('membership-status'),statusNote=doc.getElementById('membership-note');
  const memberActions=doc.createElement('section');memberActions.id='native-account-member-actions';memberActions.hidden=true;memberActions.setAttribute('aria-labelledby','native-account-member-heading');
  const actionHeading=doc.createElement('h2');actionHeading.id='native-account-member-heading';setText(actionHeading,'memberHomeTitle');memberActions.append(actionHeading);
  const actionLinks=doc.createElement('div');actionLinks.className='native-account-member-links';memberActions.append(actionLinks);
  const continuation=doc.getElementById('continue-play')?.closest('p');if(continuation)continuation.before(memberActions);else account.prepend(memberActions);
  if(statusValue){
   const statusRow=statusValue.parentElement;statusRow.before(membership);
   statusValue.classList.add('native-membership-value');membership.querySelector('summary').append(statusValue);statusRow.remove();
   for(const id of ['membership-note','refresh-membership']){const node=doc.getElementById(id);if(node)membership.append(node);}
   const actions=account.querySelector('.membership-actions');
   if(actions){
    actions.removeAttribute('data-i18n-html');
    const play=pageLink(actions,'premium-library.html');if(play){setText(play,'memberPlay');play.classList.add('native-account-member-play');actionLinks.append(play);}
    membership.append(actions);
   }
   const paths=pageLink(account,'premium-curriculum.html');
   if(paths){const wrapper=paths.closest('p');setText(paths,'memberTraining');paths.classList.add('native-account-member-training');actionLinks.append(paths);if(wrapper&&!wrapper.children.length)wrapper.remove();}
   const billing=doc.getElementById('billing-section');if(billing)membership.append(billing);
  }
  if(root.location.hash==='#native-membership-settings')membership.open=true;
  const help=group('privacyHelp');help.id='native-account-help';card?.after(help);
  const notice=doc.querySelector('.account-notice');
  if(notice){
   const brief=doc.createElement('p');brief.className='native-account-privacy';brief.textContent=text('privacyNote')+' ';
   const privacy=doc.createElement('a');privacy.href=link('privacy.html');privacy.textContent=root.VQNative?.message('privacy')||'Privacy';brief.append(privacy);notice.before(brief);help.append(notice);
  }
  for(const selector of ['.security-card','.deletion-request-entry','main > footer']){const node=doc.querySelector(selector);if(node)help.append(node);}
  // The original public deletion entry remains available inside Help even when signed out.
  const adPrivacy=doc.getElementById('native-ad-privacy');if(adPrivacy)help.append(adPrivacy);
  doc.getElementById('native-account-tools')?.remove();
  updateAccount=function(){
   const signedIn=!account.classList.contains('hidden');
   doc.body.dataset.nativeAccount=signedIn?'signed-in':'signed-out';setText(title,signedIn?(memberStatus==='active'?'memberAccountTitle':'accountTitle'):'signInTitle');
   if(intro)intro.hidden=signedIn;
   memberActions.hidden=memberStatus!=='active';
   const statusKey={active:'memberStatus',free:'memberFree',checking:'memberChecking',unavailable:'memberUnavailable','signed-out':'memberSignedOut'}[memberStatus];
   setText(statusValue,statusKey);setText(statusNote,memberStatus==='active'?'memberHomeNote':memberStatus==='free'?'memberFreeNote':statusKey);
  };
  updateAccount();new MutationObserver(updateAccount).observe(account,{attributes:true,attributeFilter:['class']});
  // Legacy account updates must not relabel an unavailable verification as an expired membership.
  for(const node of [statusValue,statusNote])if(node)new MutationObserver(updateAccount).observe(node,{childList:true,subtree:true,characterData:true});
 }
 function compactContent(){
  if(doc.querySelector('.premium-intro'))setText(doc.querySelector('.premium-intro h1'),'memberGames');
  if(doc.querySelector('.training-hero'))setText(doc.querySelector('.training-hero h1'),'skillPaths');
  const trainingNotes=doc.querySelector('.training-notes');
  if(trainingNotes){const notes=doc.createElement('details');notes.className='native-settings-group';const summary=doc.createElement('summary');summary.textContent=trainingNotes.querySelector('h2')?.textContent||text('more');notes.append(summary);trainingNotes.querySelector('h2')?.remove();trainingNotes.before(notes);notes.append(trainingNotes);}
 }
 function mount(){
  if(!doc.body.classList.contains('native-shell')||doc.getElementById('native-tabbar'))return;
  memberStatus=readMemberStatus();mountHeader();mountTabs();mountMemberStatus();
  if(page()==='home'){
   mountHome();const app=doc.getElementById('app');if(app)new MutationObserver(mountHome).observe(app,{childList:true});
  }else if(page()==='account')mountAccount();else compactContent();
  syncMemberPresentation();root.addEventListener('vq:member-state',syncMemberPresentation);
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
