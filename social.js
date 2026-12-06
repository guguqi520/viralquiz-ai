
/* Social-first quiz, one category, no tracking or API keys. */
const sParams=new URLSearchParams(location.search);
const sState={type:'',questions:[],at:0,score:0,selected:-1};
const sAllowed=['logic','trivia','visual','personality','daily','aidaily','ai','adultvisual','adult'];
function sWanted(){return sParams.get('play')==='1'&&sAllowed.includes(sParams.get('quiz'))}
function sEl(tag,text,cls){let e=document.createElement(tag);if(text!=null)e.textContent=String(text);if(cls)e.className=cls;return e}
function sBtn(text,fn,cls){let e=sEl('button',text,cls);e.type='button';e.onclick=fn;return e}
function sBox(){document.body.classList.add('social-play');app.replaceChildren();let e=sEl('section',null,'social-box');app.append(e);return e}
function sError(){let e=sBox();e.append(sEl('h2',t('This question is unavailable','此题暂不可用')),sBtn(t('All quizzes','返回题库'),()=>location.href=location.pathname));}
function sUrl(card){let u=new URL(location.href);u.search='';u.searchParams.set('play','1');u.searchParams.set('quiz',sState.type);u.searchParams.set('q',sState.type==='adultvisual'?card.id:String(card.index));return u.href}
function sRows(type,rows){
 if(!rows.length)return sError();
 let q=sParams.get('q'),n=0;
 if(q!==null){if(type==='adultvisual'){n=rows.findIndex(x=>x.id===q)}else if(/^(0|[1-9]\d{0,4})$/.test(q))n=Number(q);else n=-1}
 if(n<0||n>=rows.length)return sError();
 sState.type=type;sState.questions=Array.from({length:Math.min(5,rows.length)},(_,i)=>rows[(n+i)%rows.length]);sState.at=0;sState.score=0;sState.selected=-1;sRender();
}
function sLegacy(q,i){return {index:i,question:[q[0],q[1]],options:q[2].map(v=>{let p=v.split('|');return [p[0],p[1]||p[0]]}),correct:q[3],explanation:typeof q[4]==='string'?q[4].split('|'):null}}
function sAdult(q,i){return {id:q.id,index:i,question:q.question,options:q.options,correct:q.correct,explanation:q.explanation,visual:q.visual}}
async function sInit(){
 if(!sWanted())return false;
 const type=sParams.get('quiz');
 if(type==='adultvisual'||type==='adult'){
  const e=sBox();e.append(sEl('span','18+ · '+t('Adult education','成人学习'),'s-label'),sEl('h1',t('Adult picture and knowledge quiz','成人图片与知识题')));
  e.append(sEl('p',t('Educational content only. Not medical advice.','仅供成人科普，不构成医疗建议。')));
  e.append(sBtn(t('I am 18 or older — start','我已年满18岁，开始答题'),async()=>{
   let loading=sBox();loading.append(sEl('p',t('Loading quiz…','正在加载题库…')));
   if(type==='adult'){sRows(type,adultQuestions.map(sLegacy));return}
   try{await dailyRefreshAdultBank();sRows(type,adultVisualBank().map(sAdult))}catch{sError()}
  },'s-primary'));
  e.append(sBtn(t('Leave','离开'),()=>location.href=location.pathname,'s-muted'));return true;
 }
 const box=sBox();box.append(sEl('p',t('Loading questions…','正在加载题目…')));
 try{
  let rows;
  if(type==='aidaily'){let x=await dailyLoad(true);rows=x?.general||[]}
  else if(type==='ai'){let r=await fetch('ai-questions.json',{cache:'no-cache'});let x=await r.json();rows=x.questions.filter(aiValid)}
  else if(type==='daily')rows=data.filter(g=>g.id!=='personality').flatMap(g=>g.q);
  else rows=data.find(g=>g.id===type)?.q||[];
  sRows(type,rows.map(sLegacy));
 }catch{sError()}
 return true;
}
function sRender(){
 let card=sState.questions[sState.at];if(!card)return sDone();
 let e=sBox(),top=sEl('div',null,'s-top');top.append(sEl('strong','⚡ ViralQuiz AI'),sEl('span',(sState.at+1)+' / '+sState.questions.length));e.append(top);
 let progress=sEl('div',null,'s-track'),fill=sEl('div',null,'s-fill');fill.style.width=(100*(sState.at+(sState.selected<0?0:1))/sState.questions.length)+'%';progress.append(fill);e.append(progress);
 e.append(sEl('span',sState.type.startsWith('adult')?'18+ · '+t('Education','科普'):t('QUICK CHALLENGE','快速挑战'),'s-label'),sEl('h1',card.question[l]||card.question[0]));if(sState.type==='adultvisual'&&card.visual){let illustration=sEl('div',null,'s-illustration');illustration.innerHTML=adultIllustration(card,l);e.append(illustration)}
 let options=sEl('div',null,'s-options');card.options.forEach((pair,i)=>{
  let btn=sBtn(String.fromCharCode(65+i)+'.  '+(pair[l]||pair[0]),()=>{if(sState.selected!==-1)return;sState.selected=i;if(i===card.correct)sState.score++;sRender()},'s-option');
  if(sState.selected>=0){btn.disabled=true;if(i===card.correct)btn.classList.add('s-right');else if(i===sState.selected)btn.classList.add('s-wrong')}
  options.append(btn)
 });e.append(options);
 if(sState.selected>=0){
  e.append(sEl('p',sState.selected===card.correct?t('Correct!','答对了！'):t('The correct answer is highlighted.','正确答案已标出。')));
  if(card.explanation)e.append(sEl('p',card.explanation[l]||card.explanation[0],'s-explanation'));
  e.append(sBtn(sState.at+1===sState.questions.length?t('See results','查看成绩'):t('Next question','下一题'),()=>{sState.at++;sState.selected=-1;sRender()},'s-primary'));
 }
 const bottom=sEl('div',null,'s-bottom');bottom.append(sBtn(t('Share question','分享这题'),()=>sShare(sUrl(card)),'s-muted'),sBtn(t('All quizzes','所有题目'),()=>location.href=location.pathname,'s-muted'));e.append(bottom);
}
function sDone(){
 let e=sBox(),card=sState.questions[0];e.append(sEl('span',t('Challenge complete','挑战结束'),'s-label'),sEl('h1',sState.score+' / '+sState.questions.length));
 e.append(sBtn(t('Share challenge','分享挑战'),()=>sShare(sUrl(card)),'s-primary'),sBtn(t('Try again','再试一次'),()=>{sState.at=0;sState.score=0;sState.selected=-1;sRender()}),sBtn(t('All quizzes','所有题目'),()=>location.href=location.pathname,'s-muted'));
}
async function sShare(url){if(navigator.share){try{await navigator.share({title:'ViralQuiz AI',url});return}catch{}}try{await navigator.clipboard.writeText(url);alert(t('Link copied','链接已复制'))}catch{prompt(t('Copy link','复制链接'),url)}}
