/* Optional tips and a separately gated website-only advertising controller. */
const money={settings:null,adBoot:null};
function moneyAdMount(){
 try{
 const root=typeof window!=='undefined'?window:null;if(!root)return;
 const context={host:app,isHome:()=>mode==='home'};
 if(root.VQWebAdvertising){root.VQWebAdvertising.sync(money.settings,context);return;}
 const cfg=money.settings?.adsense;
 // No controller, account check, CMP or ad-network request while preparation is off.
 if(cfg?.enabled!==true||cfg.site_approved!==true||cfg.cmp_ready!==true||
    location.origin!=='https://playviralquiz.com'||mode!=='home'||!app.querySelector('#hero-title')||
    document.body.classList.contains('social-play')||document.body.classList.contains('native-shell')||
    root.Capacitor||root.VQNativeSession||root.VQNative||money.adBoot)return;
 const script=document.createElement('script');script.src='web-advertising.js?v=20261217';script.async=true;
 money.adBoot=script;script.onload=()=>moneyAdMount();
 script.onerror=()=>{/* Advertising must never affect free play or optional support. */};
 document.head.append(script);
 }catch{/* Optional advertising can never break the homepage or support card. */}
}
function moneyT(en,zh){return typeof VQLocale!=='undefined'?VQLocale.t(en,zh):typeof l==='number'&&l===1?zh:en}
function moneyFooter(){
 const f=document.getElementById('foot');if(!f||f.querySelector('.money-links'))return;
 const n=document.createElement('nav');n.className='money-links';n.setAttribute('aria-label',moneyT('Project information','网站信息'));
 [['My account','我的账户','member-login.html'],['About','关于','about.html'],['Privacy','隐私','privacy.html'],['Partnerships','品牌合作','sponsor.html'],['Contact','联系','contact.html']].forEach(([en,zh,url])=>{let a=document.createElement('a');a.href=url;a.textContent=moneyT(en,zh);n.append(a)});
 f.append(n);
}
function moneyMount(){
 moneyFooter();
 moneyAdMount();
 if(!money.settings||document.body.classList.contains('social-play')||!['home','result'].includes(mode)||app.querySelector('.money-card'))return;
 const cfg=money.settings.support;
 const tipEnabled=cfg?.enabled===true&&cfg.provider==='stripe'&&cfg.currency==='AUD'&&cfg.amount===5&&typeof cfg.url==='string'&&/^https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+$/.test(cfg.url);
 if(!tipEnabled)return;
 const div=document.createElement('section');div.className='money-card';div.setAttribute('aria-labelledby','money-heading');
 const copy=document.createElement('div');copy.className='money-copy';
 const kicker=document.createElement('span');kicker.className='money-kicker';kicker.textContent=moneyT('POWERED BY PLAYERS','感谢每一份支持');copy.append(kicker);
 const h=document.createElement('h2');h.id='money-heading';h.textContent=moneyT('Enjoyed the free quizzes?','喜欢这些免费题目？');copy.append(h);
 const p=document.createElement('p');p.className='money-description';p.textContent=moneyT('The free quiz section stays free. If you enjoy playing, you can leave a voluntary one-time tip.','免费题目继续免费。玩得开心的话，可以自愿支持我们。');copy.append(p);
 const terms=document.createElement('p');terms.className='money-terms';terms.id='money-terms';terms.textContent=moneyT('Tips do not include Premium access or any additional benefits and do not start a subscription.','支持款不提供会员权限或任何额外权益，也不会开通订阅。');copy.append(terms);
 const payment=document.createElement('div');payment.className='money-payment';
 const price=document.createElement('p');price.className='money-price';const currency=document.createElement('span');currency.textContent=moneyT('AUD','澳元');const amount=document.createElement('strong');amount.textContent='5';if(typeof VQLocale!=='undefined'&&['zh-CN','ja'].includes(VQLocale.get()))currency.style.order='2';price.append(currency,amount);payment.append(price);
 const once=document.createElement('p');once.className='money-once';once.textContent=moneyT('One time · entirely optional','一次性 · 自愿支持');payment.append(once);
 const help=document.createElement('a');help.className='money-cta';help.href=cfg.url;help.rel='noopener noreferrer';help.target='_blank';help.setAttribute('aria-describedby','money-terms money-checkout');help.textContent=moneyT('Support A$5','支持5澳元');payment.append(help);
 const checkout=document.createElement('p');checkout.className='money-checkout';checkout.id='money-checkout';checkout.textContent=moneyT('Pay with Stripe · opens a new tab','通过 Stripe 付款 · 在新窗口打开');payment.append(checkout);
 div.append(copy,payment);app.append(div);
}
async function moneyBoot(){
 try{const r=await fetch('monetization-config.json',{cache:'no-store',credentials:'omit',redirect:'error'});if(!r.ok)throw Error();const c=await r.json();if(c.schema_version!==1)throw Error();money.settings=c}catch{money.settings={support:{enabled:false,url:''}}}
 moneyMount();
}
/* enabled/site_approved/cmp_ready remain false until independent release acceptance. */
