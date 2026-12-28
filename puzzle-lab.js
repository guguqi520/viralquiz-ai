/* Original, parameterized five-question puzzles. No remote content, timer,
 * persistent progress or new analytics fields. Auth and native-age gates are
 * checked before play; stale continuations cannot act on a replacement view. */
(function(root){'use strict';
 const quizzy=root.VQQuizzy;
 const isQuizzy=kind=>quizzy?.kinds.includes(kind);
 const title=kind=>isQuizzy(kind)?quizzy.tr(kind):tx(kind+'Title');
 const KINDS=['rules','balance','repair'],OPERATIONS=['turnCW','turnCCW','turnHalf','toggleFill'];
 const SHAPES=['circle','triangle','square','diamond'];
 function random(seed){let state=seed>>>0;return()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};}
 function shuffle(values,rng){const result=[...values];for(let i=result.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;}
 function applyRule(state,operation){
  const direction=state%4,fill=state&4;
  if(operation==='toggleFill')return state^4;
  const turn={turnCW:1,turnCCW:3,turnHalf:2}[operation];
  if(turn===undefined)throw new TypeError('Unknown puzzle rule');
  return fill+(direction+turn)%4;
 }
 function rulesQuestion(rng,level){
  const input=Math.floor(rng()*8),count=[1,2,2,3,3][level];
  const operations=Array.from({length:count},()=>OPERATIONS[Math.floor(rng()*OPERATIONS.length)]);
  // Multi-step questions always exercise direction AND fill, with varying order.
  if(count>1){operations[0]=OPERATIONS[Math.floor(rng()*3)];operations[count-1]='toggleFill';}
  const steps=[];let value=input;
  for(const operation of operations){value=applyRule(value,operation);steps.push({operation,value});}
  const options=shuffle([value,...shuffle(Array.from({length:8},(_,i)=>i).filter(i=>i!==value),rng).slice(0,3)],rng);
  return {kind:'rules',input,operations,steps,options,answer:options.indexOf(value),signature:'rules:'+input+':'+operations.join(',')};
 }
 function balanceQuestion(rng,level){
  let a=3+Math.floor(rng()*9),b=2+Math.floor(rng()*8);
  if(a===b)a++;
  if(level===2&&a<b)[a,b]=[b,a];
  const shapes=shuffle(SHAPES,rng).slice(0,2);
  const clue=(x,y)=>({a:x,b:y,total:x*a+y*b});
  let clues,target,steps;
  if(level<2){
   const coefficient=level===0?2:3;clues=[clue(coefficient,0),clue(1,1)];target=level===0?{a:0,b:1}:{a:1,b:2};
   steps=[{shape:0,calculation:(coefficient*a)+' ÷ '+coefficient+' = '+a},{shape:1,calculation:(a+b)+' − '+a+' = '+b}];
  }else if(level===2){
   clues=[clue(1,1),clue(1,-1)];target={a:2,b:1};
   steps=[{shape:0,calculation:'('+clues[0].total+' + '+clues[1].total+') ÷ 2 = '+a},{shape:1,calculation:clues[0].total+' − '+a+' = '+b}];
  }else if(level===3){
   clues=[clue(2,1),clue(1,1)];target={a:1,b:2};
   steps=[{shape:0,calculation:clues[0].total+' − '+clues[1].total+' = '+a},{shape:1,calculation:clues[1].total+' − '+a+' = '+b}];
  }else{
   clues=[clue(1,2),clue(1,1)];target={a:3,b:1};
   steps=[{shape:1,calculation:clues[0].total+' − '+clues[1].total+' = '+b},{shape:0,calculation:clues[1].total+' − '+b+' = '+a}];
  }
  const value=target.a*a+target.b*b;
  const alternatives=[...new Set([a+b,a,b,value-1,value+1,value+2,value+3,value-2,value+4])].filter(x=>x>0&&x!==value);
  const options=shuffle([value,...shuffle(alternatives,rng).slice(0,3)],rng);
  return {kind:'balance',shapes,values:[a,b],clues,target,steps,options,answer:options.indexOf(value),signature:'balance:'+level+':'+shapes.join(',')+':'+a+','+b};
 }
 function validRepairGrid(mask){
  const cells=Array(9).fill(0);cells[0]=mask&1;cells[1]=(mask>>1)&1;cells[3]=(mask>>2)&1;cells[4]=(mask>>3)&1;
  cells[2]=cells[0]^cells[1];cells[5]=cells[3]^cells[4];cells[6]=cells[0]^cells[3];cells[7]=cells[1]^cells[4];cells[8]=cells[6]^cells[7];
  return cells;
 }
 function repairQuestion(rng){
  const original=validRepairGrid(1+Math.floor(rng()*15)),answer=Math.floor(rng()*9),cells=[...original];cells[answer]^=1;
  return {kind:'repair',cells,original,answer,signature:'repair:'+cells.join('')};
 }
 function makeRound(kind,seed){
  if(!KINDS.includes(kind)||!Number.isInteger(seed))throw new TypeError('Invalid puzzle round');
  const rng=random(seed),questions=[],seen=new Set();
  for(let level=0;level<5;level++){
   let question,attempt=0;
   do{
    question=kind==='rules'?rulesQuestion(rng,level):kind==='balance'?balanceQuestion(rng,level):repairQuestion(rng);
    if(++attempt>100)throw new Error('Could not build a distinct puzzle round');
   }while(seen.has(question.signature));
   seen.add(question.signature);questions.push(question);
  }
  return questions;
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={makeRound,applyRule,validRepairGrid};
 if(!root.document)return;
 const document=root.document;
 let generation=0,pendingStart=null,round=null,surface=null,pageActive=true,recoveryKind=null;
 function currentMode(){return typeof mode!=='undefined'?mode:null;}
 function mount(){return typeof app!=='undefined'?app:document.getElementById('app');}
 function scope(){return root.VQNativeSession?.identityScope??null;}
 function visible(){return pageActive&&document.visibilityState!=='hidden';}
 function tx(key,vars={}){
  if(root.VQLocale)return root.VQLocale.message('puzzleLab.'+key,vars);
  const value=root.VQPuzzleLabCopy?.en?.[key]||'';
  return value.replace(/\{([A-Za-z0-9_]+)\}/g,(all,name)=>Object.hasOwn(vars,name)?String(vars[name]):all);
 }
 function element(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}
 function button(text,action,handler){const node=element('button','puzzle-action',text);node.type='button';node.dataset.puzzleAction=action;node.onclick=()=>{if(node.isConnected!==false&&mount()?.contains(node))handler();};return node;}
 function measure(name,...args){try{root.VQPlayer?.[name]?.(...args);}catch{/* Reporting cannot change an answer. */}}
 function endRound(completed){if(round?.measuring){round.measuring=false;measure('end',completed);}}
 function stop(){generation++;pendingStart=null;endRound(false);round=null;surface=null;recoveryKind=null;}
 function interrupt(){
  const kind=usableView(surface)&&['puzzleLab','puzzleLabResult'].includes(currentMode())?(round?.kind||recoveryKind):null;
  stop();
  // Native identityScope is a revision, including ordinary foreground reloads.
  // Never rebind the old round. Keep an explicit, usable route to fresh checks.
  if(kind){recoveryKind=kind;mode='puzzleLab';renderRecovery();}
 }
 function goHome(){stop();if(typeof home==='function')home();}
 function usableView(expected){return !!expected&&expected.isConnected!==false&&mount()?.contains(expected);}
 function ageAllowed(){try{return !root.VQNativeAge?.enabled||root.VQNativeAge.allowed()===true;}catch{return false;}}
 function gateAction(action){
  if(!round||!visible()||currentMode()!=='puzzleLab'||!usableView(surface)||round.scope!==scope())return;
  const expected={round,generation,index:round.index,selected:round.selected,surface};let used=false;
  const resume=()=>{
   if(used||!visible()||round!==expected.round||generation!==expected.generation||round.index!==expected.index||round.selected!==expected.selected||
    currentMode()!=='puzzleLab'||surface!==expected.surface||!usableView(expected.surface)||round.scope!==scope()||!ageAllowed())return;
   used=true;action();
  };
  if(!ageAllowed()){
   try{if(root.VQNativeAge?.require?.(resume)===true)resume();}catch{/* Fail closed; no answer or next step. */}
  }else resume();
 }
 function startCurrent(intent){return pendingStart===intent&&intent.generation===generation&&!intent.started&&visible()&&mount()===intent.container&&
  currentMode()===intent.mode&&intent.container.firstElementChild===intent.first&&(intent.scope===undefined||intent.scope===scope());}
 function unavailable(intent){
  if(!startCurrent(intent))return;
  pendingStart=null;const note=element('p','puzzle-lab-error',tx('accountUnavailable'));note.setAttribute('role','status');
  intent.container.querySelector('.puzzle-lab-error')?.remove();intent.container.append(note);
 }
 function authorizeStart(intent){
  if(!startCurrent(intent))return;
  const player=root.VQPlayer;
  if(typeof player?.require!=='function'||typeof player?.route!=='function'){unavailable(intent);return;}
  let verified=false;
  try{verified=player.require(()=>{
   // The real account gate is single-flight and drops later callbacks while
   // checking. Hand its one completion to the latest explicit choice only in
   // the same originating view and bound identity. Navigation still cancels it.
   const latest=pendingStart;
   if(latest&&latest.container===intent.container&&latest.first===intent.first&&latest.mode===intent.mode&&
    (intent.scope===undefined||latest.scope===intent.scope))authorizeStart(latest);
  },isQuizzy(intent.kind)?'index.html?quiz=puzzle-'+intent.kind+'&q='+(intent.firstLevel+1):player.route('puzzle-'+intent.kind))===true;}catch{unavailable(intent);return;}
  if(!verified||!startCurrent(intent))return;
  // A cold-start session may only finish loading during the account check.
  // Bind once it is verified; an already bound identity can never be replaced.
  if(intent.scope===undefined)intent.scope=scope();
  if(!ageAllowed()){
   try{if(root.VQNativeAge?.require?.(()=>authorizeStart(intent))!==true)return;}catch{return;}
   if(!startCurrent(intent)||!ageAllowed())return;
  }
  intent.started=true;pendingStart=null;recoveryKind=null;endRound(false);
  if(typeof quizClockStop==='function')quizClockStop();
  let seed;
  if(root.crypto?.getRandomValues){const value=new Uint32Array(1);root.crypto.getRandomValues(value);seed=value[0];}
  else seed=Math.floor(Math.random()*4294967296);
  const extended=isQuizzy(intent.kind);
  const questions=extended?Array.from({length:10},(_,i)=>quizzy.make(intent.kind,(i+intent.firstLevel)%10)):makeRound(intent.kind,seed);
  round={kind:intent.kind,seed,questions,index:0,selected:null,score:0,measuring:true,scope:scope()};
  mode='puzzleLab';measure('begin',['repair','foxtrail'].includes(intent.kind)?'visual':'logic','home',questions.length);render(true);
 }
 function start(kind,level=1){
  if((!KINDS.includes(kind)&&!isQuizzy(kind))||!mount()||!visible())return;
  if(round?.kind===kind&&currentMode()==='puzzleLab'&&usableView(surface)&&round.scope===scope())return;
  // A failed account request has no completion callback. An explicit retry
  // must re-enter its gate instead of leaving the pending button inert.
  if(pendingStart?.kind===kind&&startCurrent(pendingStart)){authorizeStart(pendingStart);return;}
  const container=mount();
  const firstLevel=Number.isInteger(level)&&level>=1&&level<=10?level-1:0;
  const intent={kind,firstLevel,generation:++generation,container,first:container.firstElementChild,mode:currentMode(),scope:scope()??undefined,started:false};
  pendingStart=intent;authorizeStart(intent);
 }
 function svgShape(shape,state){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 64 64');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');svg.classList.add('puzzle-symbol');
  let graphic;
  if(shape==='arrow'){
   graphic=document.createElementNS(ns,'path');graphic.setAttribute('d','M32 5 58 31H43V58H21V31H6Z');graphic.setAttribute('transform','rotate('+(state%4*90)+' 32 32)');
  }else if(shape==='circle'){
   graphic=document.createElementNS(ns,'circle');graphic.setAttribute('cx','32');graphic.setAttribute('cy','32');graphic.setAttribute('r','23');
  }else{
   graphic=document.createElementNS(ns,'path');graphic.setAttribute('d',shape==='triangle'?'M32 6 59 55H5Z':shape==='diamond'?'M32 4 59 32 32 60 5 32Z':'M9 9H55V55H9Z');
  }
  graphic.setAttribute('fill',shape==='arrow'&&state>=4?'none':'currentColor');graphic.setAttribute('stroke','currentColor');graphic.setAttribute('stroke-width','3');graphic.setAttribute('stroke-linejoin','round');svg.append(graphic);return svg;
 }
 function arrowCard(state){const node=element('span','puzzle-arrow-card');node.append(svgShape('arrow',state),element('span','',tx('arrow'+state)));return node;}
 function shapeExpression(q,expression,total){
  const node=element('div','puzzle-equation');node.setAttribute('role','img');const spoken=[];let termCount=0;
  for(const [index,coefficient] of [expression.a,expression.b].entries()){
   if(!coefficient)continue;
   if(termCount){const operator=coefficient<0?'−':'+';node.append(element('span','puzzle-operator',operator));spoken.push(operator);}
   const term=element('span','puzzle-term');
   if(Math.abs(coefficient)!==1)term.append(element('span','',Math.abs(coefficient)+' ×'));
   term.append(svgShape(q.shapes[index]));node.append(term);spoken.push(Math.abs(coefficient)+' × '+tx(q.shapes[index]));termCount++;
  }
  node.append(element('span','puzzle-operator','='),element('strong','puzzle-equation-result',String(total)));
  node.setAttribute('aria-label',spoken.join(' ')+' = '+total);return node;
 }
 function pick(answer){gateAction(()=>{
  const question=round.questions[round.index],count=question.kind==='repair'?9:question.options.length;
  if(round.selected!==null||!Number.isInteger(answer)||answer<0||answer>=count)return;
  round.selected=answer;const correct=answer===question.answer;if(correct)round.score++;
  measure('answer',correct);render(false,true);
 });}
 function next(){gateAction(()=>{
  if(round.selected===null)return;
  round.index++;
  if(round.index===round.questions.length&&isQuizzy(round.kind)){
   endRound(true);round.index--;
   root.location.assign(root.VQLocale.withLocale('plans.html'));return;
  }
  if(round.index===round.questions.length){endRound(true);mode='puzzleLabResult';renderResult(true);return;}
  round.selected=null;render(true);
 });}
 function markChoice(node,index,q){
  if(round.selected===null)return;
  node.disabled=true;
  if(index===q.answer){node.classList.add('puzzle-correct');node.append(element('span','puzzle-choice-mark','✓ '+tx('correctChoice')));}
  else if(index===round.selected){node.classList.add('puzzle-incorrect');node.append(element('span','puzzle-choice-mark','× '+tx('yourChoice')));}
 }
 function renderRules(q,section){
  const machine=element('div','puzzle-machine'),input=element('div','puzzle-input');input.append(element('strong','',tx('input')),arrowCard(q.input));machine.append(input);
  const instructions=element('ol','puzzle-instructions');for(const operation of q.operations)instructions.append(element('li','',tx(operation)));machine.append(instructions);
  const output=element('div','puzzle-output');output.append(element('span','',tx('output')),element('strong','','?'));machine.append(output);section.append(machine);
  const choices=element('div','puzzle-choices');q.options.forEach((state,i)=>{const node=button('','answer',()=>pick(i));node.dataset.puzzleIndex=String(i);node.append(arrowCard(state));markChoice(node,i,q);choices.append(node);});section.append(choices);
 }
 function renderBalance(q,section){
  const clues=element('div','puzzle-clues');q.clues.forEach((clue,i)=>{const card=element('section','puzzle-clue');card.append(element('h3','',tx('clue',{number:i+1})),shapeExpression(q,clue,clue.total));clues.append(card);});section.append(clues);
  const target=element('section','puzzle-target');target.append(element('h3','',tx('target')),shapeExpression(q,q.target,'?'));section.append(target);
  const choices=element('div','puzzle-choices puzzle-number-choices');q.options.forEach((value,i)=>{const node=button(String(value),'answer',()=>pick(i));node.dataset.puzzleIndex=String(i);node.setAttribute('aria-label',tx('answerNumber',{value}));markChoice(node,i,q);choices.append(node);});section.append(choices);
 }
 function renderRepair(q,section){
  const answered=round.selected!==null,title=element('h3','puzzle-board-title',tx(answered?'fixedGrid':'brokenGrid'));title.id='puzzle-grid-title';section.append(title);
  const grid=element('div','puzzle-repair-grid');grid.setAttribute('role','group');grid.setAttribute('aria-labelledby',title.id);grid.append(element('span',''));
  for(let col=1;col<=3;col++){const label=element('span','puzzle-grid-number',String(col));label.setAttribute('aria-label',tx('column',{number:col}));grid.append(label);}
  const cells=answered?q.original:q.cells;
  for(let row=0;row<3;row++){
   const label=element('span','puzzle-grid-number',String(row+1));label.setAttribute('aria-label',tx('row',{number:row+1}));grid.append(label);
   for(let col=0;col<3;col++){
    const i=row*3+col,node=button('','answer',()=>pick(i));node.dataset.puzzleIndex=String(i);node.classList.add('puzzle-repair-cell');
    node.setAttribute('aria-label',tx('cell',{row:row+1,column:col+1,state:tx(cells[i]?'filled':'outline')})+(answered&&i===q.answer?' · '+tx('correctChoice'):''));
    const tile=element('span','puzzle-repair-tile'+(cells[i]?' is-filled':''));tile.setAttribute('aria-hidden','true');node.append(tile);
    if(answered){node.disabled=true;if(i===q.answer){node.classList.add('puzzle-correct');const badge=element('span','puzzle-cell-mark','✓');badge.setAttribute('aria-hidden','true');node.append(badge);}else if(i===round.selected)node.classList.add('puzzle-incorrect');}
    grid.append(node);
   }
  }
  section.append(grid);
 }
 function explanation(q){
  const box=element('section','puzzle-feedback');box.setAttribute('role','status');const feedback=element('h3','',tx(round.selected===q.answer?'correct':'incorrect'));feedback.id='puzzle-feedback-title';feedback.tabIndex=-1;box.append(feedback,element('h4','',tx('explanation')));
  if(isQuizzy(q.kind)){quizzy.explain(q,box);return box;}
  if(q.kind==='rules'){
   box.append(element('p','',tx('rulesReason')));const list=element('ol','puzzle-explanation-steps');
   for(const step of q.steps){const line=element('li','');line.append(element('span','',tx(step.operation)),arrowCard(step.value));list.append(line);}box.append(list);
  }else if(q.kind==='balance'){
   box.append(element('p','',tx('balanceReason')));const list=element('ol','puzzle-explanation-steps');for(const step of q.steps)list.append(element('li','',tx(q.shapes[step.shape])+': '+step.calculation));box.append(list);
   const values=q.values,terms=[];if(q.target.a)terms.push(q.target.a+' × '+values[0]);if(q.target.b)terms.push(q.target.b+' × '+values[1]);box.append(element('p','puzzle-numeric-solution',terms.join(' + ')+' = '+q.options[q.answer]));
  }else{
   const row=Math.floor(q.answer/3),column=q.answer%3;
   const rowCount=cells=>cells.slice(row*3,row*3+3).reduce((a,b)=>a+b,0),columnCount=cells=>cells[column]+cells[column+3]+cells[column+6];
   box.append(element('p','',tx('repairReason',{row:row+1,column:column+1,rowBefore:rowCount(q.cells),columnBefore:columnCount(q.cells),rowAfter:rowCount(q.original),columnAfter:columnCount(q.original)})));
   if(round.selected!==q.answer)box.append(element('p','',tx('yourChoice')+': '+tx('cell',{row:Math.floor(round.selected/3)+1,column:round.selected%3+1,state:tx(q.cells[round.selected]?'filled':'outline')})));
  }
  return box;
 }
 function replace(node,focusId){surface=node;mount().replaceChildren(node);if(focusId){const target=node.querySelector('#'+focusId);target?.focus?.({preventScroll:true});if(focusId==='puzzle-feedback-title')target?.scrollIntoView?.({block:'nearest',behavior:'auto'});else mount().scrollIntoView?.({block:'start',behavior:'auto'});}}
 function render(focusHeading=false,focusFeedback=false){
  if(!round||currentMode()!=='puzzleLab')return;
  const q=round.questions[round.index],section=element('section','panel puzzle-lab');section.dataset.puzzleView=String(generation);section.dataset.puzzleKind=round.kind;
  const nav=element('div','puzzle-topline');const homeButton=button('← '+tx('home'),'home',goHome);homeButton.classList.add('secondary');nav.append(homeButton,element('span','puzzle-meta',isQuizzy(q.kind)?quizzy.tr('free'):tx('freeUntimed')));section.append(nav);
  const extra=isQuizzy(q.kind),total=round.questions.length;
  if(extra)section.classList.add('qz-game');
  const heading=element('h2','puzzle-heading',title(round.kind));heading.id='puzzle-lab-heading';heading.tabIndex=-1;section.append(heading,element('p','puzzle-progress-label',tx('progress',{current:round.index+1,total})));
  const progress=element('div','puzzle-progress');progress.setAttribute('aria-hidden','true');for(let i=0;i<total;i++)progress.append(element('span',i<round.index||(i===round.index&&round.selected!==null)?'is-complete':''));section.append(progress);
  if(extra){
   section.append(element('h3','puzzle-question',quizzy.tr(q.kind+'Q')));
   quizzy.board(q,section,round.selected!==null,button,gateAction,pick,markChoice);
  }else{
  const details=element('details','puzzle-help');details.open=round.index===0&&round.selected===null;details.append(element('summary','',tx('how')),element('p','',tx(round.kind+'Help')));section.append(details,element('h3','puzzle-question',tx(round.kind+'Question')));
  if(q.kind==='rules')renderRules(q,section);else if(q.kind==='balance')renderBalance(q,section);else renderRepair(q,section);
  }
  if(round.selected!==null){
   section.append(explanation(q));
   const last=round.index===total-1;
   if(extra&&last)section.append(element('h3','',tx('score',{score:round.score,total})));
   const label=extra&&last?root.VQLocale.message('freeExhaustion.premium'):tx(last?'seeResult':'next');
   section.append(button(label,'next',next));
   if(extra)quizzy.share(q,section,button);
  }
  replace(section,focusHeading?'puzzle-lab-heading':focusFeedback?'puzzle-feedback-title':null);
  root.VQQuestionFeedback?.attach(section,{surface:'puzzle-lab',mode:'puzzle-'+round.kind,questionRef:extra?'quizzy:v1:'+q.kind+':'+(q.level+1):'puzzle-lab:v1:'+round.kind+':'+round.seed+':'+round.index});
 }
 function renderResult(focus=false){
  if(!round||currentMode()!=='puzzleLabResult')return;
  const section=element('section','panel puzzle-lab puzzle-result');section.dataset.puzzleView=String(generation);section.append(element('p','puzzle-meta',tx(round.kind+'Title')));
  const title=element('h2','puzzle-heading',tx('resultTitle'));title.id='puzzle-lab-result';title.tabIndex=-1;section.append(title);
  const score=element('p','puzzle-score',round.score+' / 5');score.setAttribute('aria-label',tx('score',{score:round.score,total:5}));section.append(score,element('p','',tx('resultNote')));
  const replayKind=round.kind,actions=element('div','puzzle-result-actions');actions.append(button(tx('again'),'again',()=>start(replayKind)),button(tx('home'),'home',goHome));section.append(actions,element('h3','',tx('moreGames')));
  const other=element('div','puzzle-other-games');for(const kind of KINDS.filter(value=>value!==round.kind)){const nextButton=button(tx(kind+'Title'),'other-'+kind,()=>start(kind));nextButton.classList.add('secondary');other.append(nextButton);}section.append(other);replace(section,focus?'puzzle-lab-result':null);root.VQPlayPicks?.recommend?.(section);
 }
 function renderRecovery(){
  if(!recoveryKind||currentMode()!=='puzzleLab')return;
  const kind=recoveryKind,section=element('section','panel puzzle-lab');section.dataset.puzzleView=String(generation);section.dataset.puzzleKind=kind;
  section.append(element('p','puzzle-meta',title(kind)),element('h2','puzzle-heading',tx('interruptedTitle')),element('p','',tx('interruptedNote')));
  const actions=element('div','puzzle-result-actions');actions.append(button(tx('restart'),'restart',()=>start(kind)),button(tx('home'),'home',goHome));section.append(actions);replace(section);
 }
 function relabel(){
  if((!round&&!recoveryKind)||!usableView(surface)||(round&&round.scope!==scope()))return;
  const active=document.activeElement,action=active?.dataset?.puzzleAction,index=active?.dataset?.puzzleIndex;
  if(recoveryKind&&currentMode()==='puzzleLab')renderRecovery();else if(currentMode()==='puzzleLab')render();else if(currentMode()==='puzzleLabResult')renderResult();else return;
  if(action){for(const node of surface.querySelectorAll('[data-puzzle-action]'))if(node.dataset.puzzleAction===action&&node.dataset.puzzleIndex===index){node.focus?.({preventScroll:true});break;}}
 }
 root.addEventListener?.('pagehide',()=>{pageActive=false;interrupt();});root.addEventListener?.('pageshow',()=>{pageActive=true;});
 root.addEventListener?.('vq:native-session-changed',()=>{if((round&&round.scope!==scope())||(pendingStart&&pendingStart.scope!==undefined&&pendingStart.scope!==scope()))interrupt();});
 root.VQPuzzleLab=Object.freeze({start,stop,relabel});
})(typeof window!=='undefined'?window:globalThis);
