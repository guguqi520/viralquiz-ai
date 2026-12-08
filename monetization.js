/* Optional visitor tips for free general-audience quiz content; third-party ads remain disabled. */
const money={settings:null};
function moneyT(en,zh){return typeof l==='number'&&l===1?zh:en}
function moneyFooter(){
 const f=document.getElementById('foot');if(!f||f.querySelector('.money-links'))return;
 const n=document.createElement('nav');n.className='money-links';n.setAttribute('aria-label','Project information');
 [['About','关于','about.html'],['Privacy','隐私','privacy.html'],['Sponsor','赞助','sponsor.html'],['Contact','联系','contact.html']].forEach(([en,zh,url])=>{let a=document.createElement('a');a.href=url;a.textContent=moneyT(en,zh);n.append(a)});
 f.append(n);
}
function moneyMount(){
 moneyFooter();
 if(!money.settings||document.body.classList.contains('social-play')||!['home','result'].includes(mode)||app.querySelector('.money-card'))return;
 const div=document.createElement('section');div.className='money-card';
 const h=document.createElement('h2');h.textContent=moneyT('Enjoyed the free quizzes?','喜欢我们的免费答题吗？');div.append(h);
 const cfg=money.settings.support;
 const tipEnabled=cfg?.enabled===true&&cfg.provider==='stripe'&&typeof cfg.url==='string'&&/^https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+$/.test(cfg.url);
 const p=document.createElement('p');p.textContent=tipEnabled?moneyT('You can optionally leave a one-time tip to thank us for the free quiz content already provided. All quizzes remain free.','如果你喜欢已经体验的免费题目，可自愿给予一次性小费表示感谢。所有题目继续免费。'):moneyT('All quizzes remain free. Learn about possible brand partnerships below.','所有题目继续免费。欢迎了解品牌合作。');div.append(p);
 const a=document.createElement('a');a.href='sponsor.html';a.textContent=moneyT('Sponsor a challenge','了解品牌合作');div.append(a);
 if(tipEnabled){
   const help=document.createElement('a');help.href=cfg.url;help.rel='noopener noreferrer';help.target='_blank';help.style.marginLeft='12px';help.textContent=moneyT('Leave an A$5 tip','自愿给予 A$5 小费');div.append(help);
 }
 app.append(div);
}
async function moneyBoot(){
 try{const r=await fetch('monetization-config.json',{cache:'no-store'});const c=await r.json();if(c.schema_version!==1)throw Error();money.settings=c}catch{money.settings={support:{enabled:false,url:''}}}
 moneyMount();
}
/* Ad network integration is intentionally disabled pending site approval and CMP. */
