/* ViralQuiz installable app shell. Cache public offline-safe gameplay only.
   Never intercept member, Stripe, Supabase, Premium, or publication JSON. */
"use strict";
const CACHE="vq-public-shell-2027-01-02-v60-readable-puzzles";
const SHELL=["/guest-entry.js","/guest-practice.css","/guest-practice.js","/puzzle-guide.html","/i18n-puzzle-guide.js","/field-guide.html","/field-guide.css","/field-guide.js","/game-films.js","/game-audio.js","/game-audio.css","/art-tw-rotate.webp","/art-tw-spot.webp","/art-tw-route.webp","/art-tw-mirror.webp","/art-tw-dots.webp","/art-tw-coffee.webp","/art-tw-fish.webp","/art-tw-cards.webp","/art-tw-bell.webp","/art-tw-film.webp","/art-mn-blue-envelope.webp","/art-mn-clockwork-garden.webp","/art-mn-empty-corridor.webp","/art-mn-fourth-bell.webp","/art-mn-lantern-window.webp","/art-mn-last-train.webp","/art-mn-moonstone.webp","/art-mn-observatory.webp","/art-mn-silent-applause.webp","/art-mn-weightless-parcel.webp","/art-twist-studio.webp","/twist-arcade.css","/twist-arcade.js","/twist-motion.css","/twist-motion.js","/twist-spot.css","/twist-spot.js","/twist-path.css","/twist-path.js","/twist-swap.css","/twist-swap.js","/twist-case.css","/twist-case.js",
"/about.html","/midnight.js","/midnight-free.js","/midnight-adventures.js","/midnight.css","/visual-system.css","/game-feedback.css","/game-feedback.js",
"/season-calendar.js","/holiday-lights.svg","/holiday-cap.svg","/holiday-fireworks.svg","/holiday-stars.svg","/art-winter-village.webp","/art-midnight-sky.webp","/art-festive-gift.webp","/art-festive-clock.webp",
"/cover-studio.css","/brand-studio.css","/holiday-challenges.js","/holiday-challenges.css","/play-progress.js","/play-progress.css","/play-picks.js","/play-picks.css","/art-hero.webp","/art-premium.webp",
"/art-fox-book.webp","/art-fox-cheer.webp","/art-fox-crown.webp","/art-fox-detective.webp","/art-fox-gift.webp","/art-fox-heart.webp","/art-fox-lantern.webp","/art-fox-mic.webp","/art-fox-party.webp","/art-fox-sprint.webp","/art-fox-star.webp","/art-fox-trophy.webp",
'/achievement-share.js','/achievement-share.css',"/","/game-theme.css","/offline.html","/brand-mark-192.png","/app-icon-192.png","/app-icon-512.png","/questions.js","/covers.js","/player-clock.js","/player-client.js",
"/visual.js","/fortune-play.js","/video.js","/relationship.js",
"/smart.js","/pwa-install.js","/quick-round-clock.js","/quiz-coach.js","/ai.js",
"/free-daily-mix.js","/adaptive-daily.js","/speed-reasoning.js",
"/featured-free.js","/featured-progression.js","/visual-arcade.js",
"/question-feedback.js","/question-feedback-copy.js","/question-feedback.css","/contact.html","/contact.js","/contact.css",
"/quizzy-copy.js","/quizzy-challenges.js","/quizzy-challenges.css",
"/puzzle-lab.js","/puzzle-lab-copy.js","/puzzle-lab.css","/home-puzzle-discovery.js",
"/free-quest.js","/daily.js","/social.js","/monetization.js",
"/i18n-new-locales.js","/i18n.js","/i18n-core.js","/i18n-pages.js","/i18n-account.js","/account-deletion.html","/locale.css","/localized-content-new-locales.js","/localized-questions.js"];
const ALLOWED=new Set(SHELL);
// Optional public media is cached only after a player requests it.
for(const path of ["/vq-music-theme.mp3","/vq-music-twist.mp3","/vq-music-midnight.mp3","/vq-music-focus.mp3","/vq-film-sleight.mp4","/vq-film-sleight.webp","/vq-film-echo.mp4","/vq-film-echo.webp"])ALLOWED.add(path);
// Do not prefetch the film library. Partial-content requests go directly to the origin.
for(const id of "rotate spot route mirror dots coffee fish bell film moonstone blue-envelope fourth-bell last-train lantern-window observatory clockwork-garden weightless-parcel silent-applause".split(" ")){
 ALLOWED.add("/vq-film-"+id+".mp4");ALLOWED.add("/vq-film-"+id+".webp");
}
// Account and password forms and their clients must use the current network
// version, even if someone later adds their paths to the public shell list.
const AUTH_NETWORK_ONLY=new Set(["/daily-journey.html","/daily-habit-api.js","/daily-habit-ui.js","/daily-habit-entry.js","/member-login.html","/member-login.js","/social-auth.js","/social-auth-ui.js","/social-auth-copy.js","/social-auth.css","/i18n-age.js","/password-reset.html","/password-reset.css","/password-reset.js","/i18n-password.js"]);
for (const path of ["/admin.html", "/admin.js", "/admin.css", "/player-insights.html", "/player-insights.js", "/premium-editor.html", "/premium-editor.js", "/traffic.js"]) AUTH_NETWORK_ONLY.add(path);
self.addEventListener("install",event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.add("/offline.html");
  await Promise.allSettled(SHELL.filter(p=>p!=="/offline.html"&&!AUTH_NETWORK_ONLY.has(p)).map(path=>cache.add(path)));
  await self.skipWaiting();
 })());
});
self.addEventListener("activate",event=>{
 event.waitUntil((async()=>{
  for(const key of await caches.keys()){
   if(key!==CACHE&&(key.startsWith("vq-")||key.startsWith("viralquiz-")))await caches.delete(key);
  }
  await self.clients.claim();
 })());
});
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET"||request.credentials==="include"||request.headers?.has?.("range"))return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin)return;
 const path=url.pathname==="/index.html"?"/":url.pathname;
 if(AUTH_NETWORK_ONLY.has(path))return;
 if(!ALLOWED.has(path))return;
 if(url.searchParams.has("quiz")||url.searchParams.has("seed")||url.searchParams.has("round"))return;
 // Dynamic publication and all authentication/billing requests remain network-only.
 event.respondWith((async()=>{
  try{
   const response=await fetch(request);
   if(response.ok&&response.type==="basic"){
    const cache=await caches.open(CACHE);
    await cache.put(path,response.clone());
   }
   return response;
  }catch{
   const cache=await caches.open(CACHE);
   return await cache.match(path)||await cache.match("/offline.html");
  }
 })());
});
