/* Optional visitor tips for free general-audience quiz content; third-party ads remain disabled. */
const money={settings:null};
function moneyT(en,zh){return typeof l==='number'&&l===1?zh:en}
function moneyFooter(){
 const f=document.getElementById('foot');if(!f||f.querySelector('.money-links'))return;
 const n=document.createElement('nav');n.className='money-links';n.setAttribute('aria-label','Project information');
 [['My account','我的账户','member-login.html'],['About','关于','about.html'],['Privacy','隐私','privacy.html'],['Partnerships','品牌合作','sponsor.html'],['Contact','联系','contact.html']].forEach(([en,zh,url])=>{let a=document.createElement('a');a.href=url;a.textContent=moneyT(en,zh);n.append(a)});
 f.append(n);
}
function moneyMount(){
 moneyFooter();
 if(!money.settings||document.body.classList.contains('social-play')||!['home','result'].includes(mode)||app.querySelector('.money-card'))return;
 const cfg=money.settings.support;
 const tipEnabled=cfg?.enabled===true&&cfg.provider==='stripe'&&cfg.currency==='AUD'&&cfg.amount===5&&typeof cfg.url==='string'&&/^https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+$/.test(cfg.url);
 if(!tipEnabled)return;
 const div=document.createElement('section');div.className='money-card';
 const h=document.createElement('h2');h.textContent=moneyT('Enjoyed the free quizzes?','喜欢我们的免费答题吗？');div.append(h);
 const p=document.createElement('p');p.textContent=moneyT('The free quiz section stays free. If you enjoy it, you can leave an optional one-time A$5 tip. Tips do not include Premium access or any additional benefits and do not start a subscription.','免费区继续免费。如果你喜欢这些题目，可以自愿一次性支持 A$5。支持款不提供 Premium 会员权限或任何额外权益，也不会开通订阅。');div.append(p);
 const help=document.createElement('a');help.href=cfg.url;help.rel='noopener noreferrer';help.target='_blank';help.textContent=moneyT('Support with A$5 · one time','一次性支持 A$5');div.append(help);
 app.append(div);
}
async function moneyBoot(){
 try{const r=await fetch('monetization-config.json',{cache:'no-store'});const c=await r.json();if(c.schema_version!==1)throw Error();money.settings=c}catch{money.settings={support:{enabled:false,url:''}}}
 moneyMount();
}
/* Ad network integration is intentionally disabled pending site approval and CMP. */
