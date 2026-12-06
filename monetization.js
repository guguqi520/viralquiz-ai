/* Monetization is disclosure and sponsorship only until owner activates validated providers. */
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
 const h=document.createElement('h2');h.textContent=moneyT('Keep quizzes free','支持免费答题');div.append(h);
 const p=document.createElement('p');p.textContent=moneyT('Explore transparent sponsorship opportunities for our general-knowledge quizzes.','欢迎普通知识测验的透明品牌赞助合作。');div.append(p);
 const a=document.createElement('a');a.href='sponsor.html';a.textContent=moneyT('Sponsor a challenge','了解品牌合作');div.append(a);
 const cfg=money.settings.support;
 if(cfg?.enabled===true&&typeof cfg.url==='string'&&/^https:\/\/[a-z0-9.-]+\//i.test(cfg.url)){
   const help=document.createElement('a');help.href=cfg.url;help.rel='noopener noreferrer';help.target='_blank';help.style.marginLeft='12px';help.textContent=moneyT('Support us','自愿支持');div.append(help);
 }
 app.append(div);
}
async function moneyBoot(){
 try{const r=await fetch('monetization-config.json',{cache:'no-store'});const c=await r.json();if(c.schema_version!==1)throw Error();money.settings=c}catch{money.settings={support:{enabled:false,url:''}}}
 moneyMount();
}
/* Ad network integration is intentionally disabled pending site approval and CMP. */
