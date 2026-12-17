/* ViralQuiz PWA installation: show a real button only if the browser supports
   an actual install prompt. No tracking, notifications or native billing. */
(function(root){
 "use strict";
 // Web homepage only; native preparation deliberately excludes this script.
 const PLAY_URL="https://play.google.com/store/apps/details?id=com.playviralquiz.mobile";
 const launchCopy=Object.freeze({
  "en": [
    "Now available on Google Play",
    "Play ViralQuiz on Android. The iOS app is in development — thank you for your patience.",
    "Download for Android",
    "Send private feedback"
  ],
  "zh-CN": [
    "Google Play 正式上线",
    "现在就可以在安卓设备体验 ViralQuiz。iOS 版本正在开发中，感谢耐心等待。",
    "安卓一键下载",
    "私下反馈"
  ],
  "zh-TW": [
    "Google Play 正式上架",
    "現在即可在 Android 裝置體驗 ViralQuiz。iOS 版本正在開發中，感謝耐心等候。",
    "下載 Android 版",
    "私下回報"
  ],
  "es": [
    "Ya disponible en Google Play",
    "Juega a ViralQuiz en Android. La app para iOS está en desarrollo. ¡Gracias por tu paciencia!",
    "Descargar para Android",
    "Enviar comentarios privados"
  ],
  "pt-BR": [
    "Já disponível no Google Play",
    "Jogue ViralQuiz no Android. O app para iOS está em desenvolvimento. Agradecemos sua paciência.",
    "Baixar para Android",
    "Enviar feedback privado"
  ],
  "ja": [
    "Google Play で配信開始",
    "Android で ViralQuiz を楽しめます。iOS 版は開発中です。お待ちいただきありがとうございます。",
    "Android 版をダウンロード",
    "非公開で意見を送る"
  ],
  "de": [
    "Jetzt bei Google Play verfügbar",
    "Spiele ViralQuiz auf Android. Die iOS-App ist in Entwicklung – danke für deine Geduld.",
    "Für Android herunterladen",
    "Privates Feedback senden"
  ],
  "fr": [
    "Disponible sur Google Play",
    "Jouez à ViralQuiz sur Android. L’application iOS est en cours de développement. Merci pour votre patience.",
    "Télécharger pour Android",
    "Envoyer un avis en privé"
  ],
  "id": [
    "Kini tersedia di Google Play",
    "Mainkan ViralQuiz di Android. Aplikasi iOS sedang dikembangkan. Terima kasih atas kesabaran Anda.",
    "Unduh untuk Android",
    "Kirim masukan pribadi"
  ],
  "ko": [
    "Google Play에서 정식 출시",
    "Android에서 ViralQuiz를 즐겨 보세요. iOS 앱은 개발 중입니다. 기다려 주셔서 감사합니다.",
    "Android용 다운로드",
    "비공개 의견 보내기"
  ]
});
 function mountStoreLaunch(win,doc){
  if(typeof doc.querySelector!=="function"||typeof doc.createElement!=="function")return;
  const hero=doc.querySelector("#app .lobby-hero");
  if(!hero||doc.getElementById("vq-store-launch"))return;
  const locale=win.VQLocale?.get?.()||"en";
  const [title,body,action,feedback]=Object.prototype.hasOwnProperty.call(launchCopy,locale)?launchCopy[locale]:launchCopy.en;
  const section=doc.createElement("section");section.id="vq-store-launch";section.className="vq-store-launch";section.setAttribute("aria-labelledby","vq-store-launch-title");
  const copy=doc.createElement("div");copy.className="vq-store-launch-copy";
  const heading=doc.createElement("h2");heading.id="vq-store-launch-title";heading.textContent=title;
  const description=doc.createElement("p");description.textContent=body;
  copy.append(heading,description);
  const link=doc.createElement("a");link.className="vq-store-launch-download";link.href=PLAY_URL;link.target="_blank";link.rel="noopener noreferrer";link.textContent=action;
  const links=doc.createElement("div");links.className="vq-store-launch-links";
  for(const [path,label] of [["contact.html",feedback],["community.html","Facebook · Instagram"]]){
   const item=doc.createElement("a");
   item.href=win.VQLocale?.withLocale?.(path)||path;
   item.textContent=label;
   links.append(item);
  }
  section.append(copy,link,links);hero.before(section);
 }
 const api={
  attach(win,doc){
   mountStoreLaunch(win,doc);
   win.addEventListener("vq:home",()=>mountStoreLaunch(win,doc));
   let pending=null;
   const button=doc.getElementById("install-app");
   if(!button)return;
   const hide=()=>{pending=null;button.hidden=true;};
   hide();
   if(win.matchMedia?.("(display-mode: standalone)")?.matches||
      win.navigator?.standalone===true)return;
   win.addEventListener("beforeinstallprompt",event=>{
    if(!event||typeof event.prompt!=="function")return;
    event.preventDefault();
    pending=event;button.hidden=false;
   });
   win.addEventListener("appinstalled",hide);
   button.addEventListener("click",async()=>{
    if(!pending)return;
    const prompt=pending;hide();
    try{await prompt.prompt();}catch{}
   });
  }
 };
 root.VQInstall=api;
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
