/* ViralQuiz PWA installation: show a real button only if the browser supports
   an actual install prompt. No tracking, notifications or native billing. */
(function(root){
 "use strict";
 // Web homepage only; native preparation deliberately excludes this script.
 const PLAY_URL="https://play.google.com/store/apps/details?id=com.playviralquiz.mobile";
 const REDDIT_GAME_URL="https://www.reddit.com/r/ViralQuiz/comments/1yq2l3x/";
 const redditCopy=Object.freeze({
  "en":["Play on Reddit","English"],
  "zh-CN":["在 Reddit 上玩","英文版"],
  "zh-TW":["到 Reddit 玩","英文版"],
  "es":["Jugar en Reddit","En inglés"],
  "pt-BR":["Jogar no Reddit","Em inglês"],
  "ja":["Reddit で遊ぶ","英語版"],
  "de":["Auf Reddit spielen","Englisch"],
  "fr":["Jouer sur Reddit","En anglais"],
  "id":["Main di Reddit","Bahasa Inggris"],
  "ko":["Reddit에서 플레이","영어판"]
 });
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
 // Support is always optional. These messages describe a small project, not
 // unverifiable popularity or revenue. No donation or ad setting is changed.
 const supportCopy=Object.freeze({
  "en":["Help our little quiz site grow","ViralQuiz is a small project for curious minds. If you enjoy playing, tell a friend, follow us, or let us know how to make it better. Every little bit of support matters.","Small site. Help us grow ♥","Follow & share"],
  "zh-CN":["小小的网站，也有大大的梦想","ViralQuiz 是一个为好奇心而生的小项目。如果你玩得开心，欢迎推荐给朋友、关注我们，或告诉我们哪里可以做得更好。每一份支持都很珍贵。","小网站，期待你的支持 ♥","关注与分享"],
  "zh-TW":["小小的網站，也有大大的夢想","ViralQuiz 是一個為好奇心而生的小專案。如果你玩得開心，歡迎推薦給朋友、追蹤我們，或告訴我們哪裡可以做得更好。每一份支持都很珍貴。","小網站，期待你的支持 ♥","追蹤與分享"],
  "es":["Ayuda a crecer a nuestra pequeña web","ViralQuiz es un pequeño proyecto para mentes curiosas. Si te diviertes, recomiéndalo a un amigo, síguenos o cuéntanos cómo mejorar. Todo apoyo cuenta.","Ayúdanos a crecer ♥","Seguir y compartir"],
  "pt-BR":["Ajude nosso pequeno site a crescer","ViralQuiz é um pequeno projeto para mentes curiosas. Se você gosta de jogar, recomende a um amigo, siga-nos ou conte como podemos melhorar. Todo apoio importa.","Ajude-nos a crescer ♥","Seguir e compartilhar"],
  "ja":["小さなクイズサイトを応援してください","ViralQuiz は好奇心を楽しむ小さなプロジェクトです。楽しんでいただけたら、友達への紹介やフォロー、改善のご意見で応援してください。皆さんの応援が力になります。","応援していただけるとうれしいです ♥","フォロー・シェア"],
  "de":["Hilf unserer kleinen Quizseite zu wachsen","ViralQuiz ist ein kleines Projekt für neugierige Köpfe. Wenn es dir Spaß macht, empfiehl uns weiter, folge uns oder sag uns, was wir verbessern können. Jede Unterstützung zählt.","Hilf uns zu wachsen ♥","Folgen und teilen"],
  "fr":["Aidez notre petit site de quiz à grandir","ViralQuiz est un petit projet pour les esprits curieux. Si vous aimez jouer, parlez-en à un ami, suivez-nous ou dites-nous comment nous améliorer. Chaque soutien compte.","Aidez-nous à grandir ♥","Suivre et partager"],
  "id":["Bantu situs kuis kecil kami berkembang","ViralQuiz adalah proyek kecil untuk orang yang ingin tahu. Jika Anda senang bermain, rekomendasikan kepada teman, ikuti kami, atau beri saran perbaikan. Setiap dukungan berarti.","Bantu kami berkembang ♥","Ikuti dan bagikan"],
  "ko":["작은 퀴즈 사이트의 성장을 응원해 주세요","ViralQuiz는 호기심 많은 사람들을 위한 작은 프로젝트입니다. 즐겁게 플레이하셨다면 친구에게 소개하거나 팔로우하고 개선 의견을 알려 주세요. 작은 응원도 큰 힘이 됩니다.","작은 사이트를 응원해 주세요 ♥","팔로우 및 공유"]
 });
 // This enhancement is web-only: native bundles exclude pwa-install.js.
 function arrangeLobby(hero,section,locale,doc,shortSupport){
  const app=hero.parentElement;
  app.classList.add("web-lobby-ready");
  const quick=app.querySelector(".lobby-support"),journey=app.querySelector(".daily-journey-link"),records=app.querySelector(".session-strip"),games=app.querySelector("#games"),lab=app.querySelector("#puzzle-lab");
  // Physical DOM order follows the reading and keyboard navigation order.
  const picks=app.querySelector('#play-picks');
  if(picks&&journey)picks.after(journey);
  if(records)(journey||picks||hero).after(records);
  if(quick)(records||journey||picks||hero).after(quick);
  if(games&&lab)games.after(lab);
  (lab||games||quick||records||journey||picks||hero).after(section);
  const heroCopy=hero.querySelector(".hero-copy");
  if(heroCopy){
   const [play,language]=Object.prototype.hasOwnProperty.call(redditCopy,locale)?redditCopy[locale]:redditCopy.en;
   const game=doc.createElement("a");
   game.className="web-reddit-game";game.href=REDDIT_GAME_URL;game.hreflang="en";
   game.target="_blank";game.rel="noopener noreferrer";
   const label=doc.createElement("span");label.textContent=play;
   const badge=doc.createElement("small");badge.textContent=language;
   const arrow=doc.createElement("span");arrow.textContent="↗";arrow.setAttribute("aria-hidden","true");
   game.append(label,badge,arrow);
   const community=doc.createElement("a");
   community.href="https://www.reddit.com/r/ViralQuiz/";community.textContent="r/ViralQuiz";
   community.className="web-reddit-community";community.target="_blank";community.rel="noopener noreferrer";
   const reddit=doc.createElement("div");reddit.className="web-reddit-links";
   reddit.append(game,community);heroCopy.append(reddit);
   const link=doc.createElement("a");link.className="web-hero-support";link.href="#vq-store-launch";link.textContent=shortSupport;heroCopy.append(link);
  }
 }
 function mountStoreLaunch(win,doc){
  if(typeof doc.querySelector!=="function"||typeof doc.createElement!=="function")return;
  const hero=doc.querySelector("#app .lobby-hero");
  if(!hero||doc.getElementById("vq-store-launch"))return;
  const locale=win.VQLocale?.get?.()||"en";
  const [title,body,action,feedback]=Object.prototype.hasOwnProperty.call(launchCopy,locale)?launchCopy[locale]:launchCopy.en;
  const [supportTitle,supportBody,shortSupport,follow]=Object.prototype.hasOwnProperty.call(supportCopy,locale)?supportCopy[locale]:supportCopy.en;
  const section=doc.createElement("section");section.id="vq-store-launch";section.className="vq-store-launch";section.setAttribute("aria-labelledby","vq-store-launch-title");
  const copy=doc.createElement("div");copy.className="vq-store-launch-copy";
  const heading=doc.createElement("h2");heading.id="vq-store-launch-title";heading.textContent=supportTitle;
  const description=doc.createElement("p");description.textContent=supportBody;
  copy.append(heading,description);
  const link=doc.createElement("a");link.className="vq-store-launch-download";link.href=PLAY_URL;link.target="_blank";link.rel="noopener noreferrer";link.textContent=action;
  const links=doc.createElement("div");links.className="vq-store-launch-links";
  for(const [path,label] of [["contact.html",feedback],["community.html",follow+" · Facebook / Instagram"]]){
   const item=doc.createElement("a");
   item.href=win.VQLocale?.withLocale?.(path)||path;
   item.textContent=label;
   links.append(item);
  }
  copy.append(links);
  const download=doc.createElement("div");download.className="vq-store-launch-app";
  const appTitle=doc.createElement("h3");appTitle.textContent=title;
  const appNote=doc.createElement("p");appNote.textContent=body;
  download.append(appTitle,appNote,link);
  section.append(copy,download);
  arrangeLobby(hero,section,locale,doc,shortSupport);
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
