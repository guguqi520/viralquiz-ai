/* Website analytics: explicit, revocable consent; no ad features or account data. */
(function(root){
 'use strict';
 const MEASUREMENT='G-ZJREHXG7MD', KEY='vq_ga4_consent_v1';
 const TEXT={
  en:['Optional website analytics','Allow Google Analytics to measure visits and approximate country? Google uses cookies and receives your IP address and device information. You can change this choice anytime.','Allow','Decline','Analytics choices','Privacy policy'],
  'zh-CN':['可选的网站统计','是否允许 Google Analytics 使用 Cookie 统计访问和大致国家？Google 会收到您的 IP 地址和设备信息。您可以随时更改选择。','允许','拒绝','统计设置','隐私政策'],
  'zh-TW':['選用的網站統計','是否允許 Google Analytics 使用 Cookie 統計造訪和大致國家？Google 會收到您的 IP 位址和裝置資訊。您可以隨時更改選擇。','允許','拒絕','統計設定','隱私政策'],
  es:['Estadísticas opcionales','¿Permitir que Google Analytics use cookies para medir visitas y país aproximado? Google recibe su dirección IP y datos del dispositivo. Puede cambiar su elección cuando quiera.','Permitir','Rechazar','Opciones de estadísticas','Privacidad'],
  'pt-BR':['Estatísticas opcionais','Permitir que o Google Analytics use cookies para medir visitas e país aproximado? O Google recebe seu IP e dados do dispositivo. Você pode mudar sua escolha.','Permitir','Recusar','Opções de estatísticas','Privacidade'],
  fr:['Statistiques facultatives','Autoriser Google Analytics à utiliser des cookies pour mesurer les visites et le pays approximatif ? Google reçoit votre adresse IP et les données de votre appareil. Vous pouvez modifier ce choix.','Autoriser','Refuser','Choix statistiques','Confidentialité'],
  de:['Optionale Website-Statistik','Darf Google Analytics Cookies für Besuche und das ungefähre Land verwenden? Google erhält Ihre IP-Adresse und Geräteinformationen. Sie können Ihre Wahl jederzeit ändern.','Erlauben','Ablehnen','Statistik-Einstellungen','Datenschutz'],
  ja:['任意のサイト分析','Google Analytics に Cookie を使った訪問数とおおまかな国の計測を許可しますか？Google は IP アドレスと端末情報を受け取ります。設定はいつでも変更できます。','許可','拒否','分析設定','プライバシー'],
  ko:['선택적 웹사이트 분석','Google Analytics가 쿠키를 사용해 방문과 대략적인 국가를 측정하도록 허용하시겠습니까? Google은 IP 주소와 기기 정보를 받습니다. 선택은 언제든 변경할 수 있습니다.','허용','거부','분석 설정','개인정보 처리방침'],
  id:['Analitik situs opsional','Izinkan Google Analytics menggunakan cookie untuk mengukur kunjungan dan perkiraan negara? Google menerima alamat IP dan informasi perangkat Anda. Pilihan dapat diubah kapan saja.','Izinkan','Tolak','Pilihan analitik','Privasi']
 };
 const initialized=Symbol.for('VQ.siteAnalytics');
 if(root.document?.[initialized])return;
 if(root.document)root.document[initialized]=true;
 const LANGS=new Set(Object.keys(TEXT));
 const HASHES=new Set(['','#app','#games','#think-games','#react-games','#share-games']);
 function blocked(){return root.navigator?.globalPrivacyControl===true||root.navigator?.doNotTrack==='1'||root.doNotTrack==='1'||root.navigator?.webdriver===true;}
 function knownPage(path){
  return path==='/'||/^\/(?:index|free-library|premium-library|premium-curriculum|daily-journey|plans|community|about|contact|privacy|sponsor)\.html$/.test(path);
 }
 function allowedHash(path,hash){
  return HASHES.has(hash||'')||(hash==='#practice'&&['/','/index.html','/free-library.html'].includes(path));
 }
 function policyAnchor(path,hash){return path==='/privacy.html'&&hash==='#traffic-privacy-heading';}
 function safe(forSettings=false){
  try{
   if(root.location.origin!=='https://playviralquiz.com'||root.Capacitor?.getPlatform?.()&&root.Capacitor.getPlatform()!=='web')return false;
   if(!knownPage(root.location.pathname))return false;
   if(root.document.referrer&&!(forSettings&&root.location.pathname==='/privacy.html')){
    const ref=new URL(root.document.referrer);
    if(ref.origin===root.location.origin&&!knownPage(ref.pathname))return false;
    if(!allowedHash(ref.pathname,ref.hash)&&!policyAnchor(ref.pathname,ref.hash))return false;
    for(const [key,value] of ref.searchParams){if(key!=='lang'||!(LANGS.has(value)||value==='system'))return false;}}
   const q=new URLSearchParams(root.location.search||'');for(const [k,v] of q){if(k!=='lang'||!(LANGS.has(v)||v==='system'))return false;}
   return allowedHash(root.location.pathname,root.location.hash)||(forSettings&&policyAnchor(root.location.pathname,root.location.hash));
  }catch{return false;}
 }
 function lang(){try{let v=root.VQLocale?.get?.()||root.document.documentElement.lang||'en';return LANGS.has(v)?v:'en';}catch{return 'en';}}
 function choice(){try{return root.localStorage.getItem(KEY);}catch{return null;}}
 function save(v){try{root.localStorage.setItem(KEY,v);return true;}catch{return false;}}
 function clearCookies(){try{for(const c of root.document.cookie.split(';')){const name=c.trim().split('=')[0];if(/^_ga(?:_|$)/.test(name)){for(const domain of ['', '; domain=playviralquiz.com','; domain=.playviralquiz.com'])root.document.cookie=name+'=; Max-Age=0; path=/; SameSite=Lax'+domain;}}}catch{}}
 let loaded=false,box=null;
 function start(){
  if(blocked()||!safe()||choice()!=='allow')return;
  const disabled='ga-disable-'+MEASUREMENT;
  if(loaded){
   if(root[disabled]){
    root[disabled]=false;
    root.gtag?.('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
   }
   return;
  }
  const page={page_location:root.location.origin+(root.location.pathname==='/'?'/index.html':root.location.pathname),page_title:'ViralQuiz',page_referrer:''};
  loaded=true;root['ga-disable-'+MEASUREMENT]=false;root.dataLayer=root.dataLayer||[];root.gtag=root.gtag||function(){root.dataLayer.push(arguments);};
  root.gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  // The tag owns the only page view. Apply the scrubbed page context to automatic events too.
  root.gtag('set',page);
  root.gtag('js',new Date());
  root.gtag('config',MEASUREMENT,{...page,send_page_view:true,allow_google_signals:false,allow_ad_personalization_signals:false});
  const script=root.document.createElement('script');script.async=true;script.referrerPolicy='no-referrer';script.src='https://www.googletagmanager.com/gtag/js?id='+MEASUREMENT;root.document.head.appendChild(script);
 }
 function stop(){root['ga-disable-'+MEASUREMENT]=true;try{root.gtag?.('consent','update',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});}catch{}clearCookies();}
 function render(){
  if(!safe(true)||blocked())return;
  const doc=root.document,t=TEXT[lang()];box?.remove();box=doc.createElement('section');box.setAttribute('role','region');box.setAttribute('aria-label',t[0]);box.id='vq-ga4-choices';
  Object.assign(box.style,{position:'fixed',zIndex:'2147483000',left:'12px',right:'12px',bottom:'12px',maxWidth:'680px',margin:'auto',padding:'16px',background:'#172237',color:'#fff',border:'1px solid #a8b9d2',borderRadius:'12px',boxShadow:'0 4px 22px #0008',font:'16px/1.5 system-ui'});
  const title=doc.createElement('strong');title.textContent=t[0];const msg=doc.createElement('p');msg.textContent=t[1];const policy=doc.createElement('a');policy.href='/privacy.html#traffic-privacy-heading';policy.textContent=t[5];policy.style.color='#b9f77a';const buttons=doc.createElement('div');buttons.style.cssText='display:flex;gap:12px;flex-wrap:wrap;margin-top:12px';
  for(const [label,value] of [[t[2],'allow'],[t[3],'deny']]){const btn=doc.createElement('button');btn.type='button';btn.textContent=label;btn.style.cssText='min-height:44px;padding:8px 18px;border-radius:8px;cursor:pointer';btn.addEventListener('click',()=>{if(value==='allow'&&save(value))start();else if(value==='deny'){save(value);stop();}box?.remove();box=null;});buttons.appendChild(btn);}
  box.append(title,msg,policy,buttons);doc.body.appendChild(box);
 }
 function init(){
  if(!safe(true)||blocked())return;
  const doc=root.document,button=doc.createElement('button');button.type='button';button.id='vq-ga4-settings';button.textContent=TEXT[lang()][4];button.style.cssText='display:block;margin:20px auto;padding:8px;min-height:44px;background:transparent;color:inherit;border:0;text-decoration:underline;cursor:pointer';button.addEventListener('click',render);
  (doc.querySelector('footer')||doc.body).appendChild(button);
  function reconcile(){
   if(choice()!=='allow'||blocked()||!safe()){
    if(loaded)stop();
   }else start();
  }
  root.addEventListener?.('storage',event=>{
   if(event.key!==KEY&&event.key!==null)return;
   box?.remove();box=null;
   reconcile();
  });
  root.addEventListener?.('pageshow',event=>{if(event.persisted)reconcile();});
  root.addEventListener?.('hashchange',reconcile);
  if(choice()==='allow')start();else if(choice()!=='deny'&&safe())render();
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={safe,blocked,choice,start,stop,init};
 if(!root.document?.addEventListener)return;
 if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(typeof window!=='undefined'?window:globalThis);
