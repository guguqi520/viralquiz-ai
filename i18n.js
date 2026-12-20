/* Shared locale state and explicit translation catalogs. No remote translation. */
(function(root){
"use strict";
const additions=root.VQNewLocales||(typeof module!=="undefined"&&module.exports?require("./i18n-new-locales.js"):null);
const supported=Object.freeze(["en","zh-CN","es","pt-BR","ja","de","fr",...(additions?.ready||[])]);
const dictionaries=Object.create(null),phrases=Object.create(null),missing=new Set();
const fallback={en:"This content is not available in this language yet.","zh-CN":"此内容暂未提供当前语言版本。",es:"Este contenido aún no está disponible en este idioma.","pt-BR":"Este conteúdo ainda não está disponível neste idioma.",ja:"この内容は、まだ選択した言語では利用できません。",de:"Dieser Inhalt ist in dieser Sprache noch nicht verfügbar.",fr:"Ce contenu n’est pas encore disponible dans cette langue."};
Object.assign(fallback,{"zh-TW":"此內容暫時沒有此語言版本。",id:"Konten ini belum tersedia dalam bahasa ini.",ko:"이 콘텐츠는 아직 선택한 언어로 제공되지 않습니다."});
const languageLabels={en:"Language","zh-CN":"语言",es:"Idioma","pt-BR":"Idioma",ja:"言語",de:"Sprache",fr:"Langue"};
Object.assign(languageLabels,{"zh-TW":"語言",id:"Bahasa",ko:"언어"});
const systemLabels={en:"Follow system","zh-CN":"跟随系统",es:"Usar idioma del sistema","pt-BR":"Usar idioma do sistema",ja:"システムに合わせる",de:"Systemsprache verwenden",fr:"Suivre la langue du système","zh-TW":"跟隨系統",id:"Ikuti bahasa sistem",ko:"시스템 언어 사용"};
const chineseLanguageLabels={
 en:["Simplified Chinese","Traditional Chinese"],
 "zh-CN":["简体中文","繁体中文"],
 "zh-TW":["簡體中文","繁體中文"],
 es:["chino simplificado","chino tradicional"],
 "pt-BR":["chinês simplificado","chinês tradicional"],
 ja:["簡体中国語","繁体中国語"],
 de:["Chinesisch (vereinfacht)","Chinesisch (traditionell)"],
 fr:["chinois simplifié","chinois traditionnel"],
 id:["Tionghoa (Sederhana)","Tionghoa (Tradisional)"],
 ko:["중국어(간체)","중국어(번체)"]
};
function normalize(value){if(typeof value!=="string")return null;const v=value.trim().toLowerCase().replace(/_/g,"-");if(v==="zh"||v.startsWith("zh-")){const parts=v.split("-");const traditional=parts.includes("hant")||(!parts.includes("hans")&&parts.some(part=>["tw","hk","mo"].includes(part)));if(traditional)return supported.includes("zh-TW")?"zh-TW":null;return "zh-CN";}if(v==="pt"||v.startsWith("pt-"))return "pt-BR";return supported.find(code=>code.toLowerCase()===v)||supported.find(code=>code===v.split("-")[0])||null;}
function readStorage(key){try{return root.localStorage?.getItem(key)}catch{return null}}
function deviceLocale(){
 // The host may provide an ordered, synchronous snapshot before page scripts.
 // A nonempty native list is authoritative, including an unsupported-only list.
 try{const native=root.VQNativeLocale?.getLanguages?.();if(Array.isArray(native)&&native.some(value=>typeof value==="string"&&value.trim())){for(const value of native){const code=normalize(value);if(code)return code;}return "en";}}catch{}
 const preferred=root.navigator?.languages;
 if(Array.isArray(preferred))for(const value of preferred){const code=normalize(value);if(code)return code;}
 return normalize(root.navigator?.language)||"en";
}
function choice(value){return typeof value==="string"&&value.trim().toLowerCase()==="system"?"system":normalize(value);}
function storedPreference(){
 if(readStorage("vq.locale.mode")==="system")return Object.freeze({mode:"system",locale:null});
 // Older releases saved automatic and manual choices identically. Preserve
 // both on upgrade; only an explicit Follow system selection clears them.
 const stored=normalize(readStorage("vq.locale")),legacy=readStorage("vq2lang"),code=stored||(legacy==="1"?"zh-CN":legacy==="0"?"en":null);
 return Object.freeze(code?{mode:"manual",locale:code}:{mode:"system",locale:null});
}
let preference=storedPreference();
function initialChoice(){let query=null;try{query=choice(new URL(root.location.href).searchParams.get("lang"))}catch{};return query||(preference.mode==="manual"?preference.locale:"system");}
let localeChoice=initialChoice(),locale=localeChoice==="system"?deviceLocale():localeChoice;
function remember(){try{
 if(preference.mode==="system"){root.localStorage?.setItem("vq.locale.mode","system");root.localStorage?.removeItem("vq.locale");root.localStorage?.removeItem("vq2lang");}
 else{root.localStorage?.setItem("vq.locale",preference.locale);root.localStorage?.setItem("vq2lang",preference.locale==="zh-CN"?"1":"0");root.localStorage?.setItem("vq.locale.mode","manual");}
}catch{}}
function syncDocument(){if(!root.document?.documentElement)return;root.document.documentElement.lang=locale;root.document.documentElement.dir="ltr";root.document.documentElement.dataset.locale=locale;}
function unavailable(key){missing.add(String(key));return fallback[locale];}
function register(namespace,catalog){catalog=additions?.extend(namespace,catalog)||catalog;if(typeof namespace!=="string"||!namespace||!catalog||typeof catalog!=="object")throw new TypeError("Invalid locale catalog");for(const code of supported){const entries=catalog[code];if(!entries||typeof entries!=="object")continue;dictionaries[code]??=Object.create(null);for(const [key,value] of Object.entries(entries)){if(typeof value!=="string")throw new TypeError("Locale messages must be strings");dictionaries[code][namespace+"."+key]=value;const english=catalog.en?.[key];if(typeof english==="string"){phrases[english]??=Object.create(null);phrases[english][code]=value;}}}}
function interpolate(text,vars){return text.replace(/\{([A-Za-z0-9_]+)\}/g,(match,key)=>Object.prototype.hasOwnProperty.call(vars||{},key)?String(vars[key]):match);}
// Static UI copy only. Resolve names before interpolation to preserve player input.
const appNames=Object.freeze({"en": "ViralQuiz: Brain Challenges", "zh-CN": "ViralQuiz：脑力挑战", "zh-TW": "ViralQuiz：腦力挑戰", "es": "ViralQuiz: Retos mentales", "pt-BR": "ViralQuiz: Desafios mentais", "de": "ViralQuiz: Denkspiele", "fr": "ViralQuiz : Défis cérébraux", "ja": "ViralQuiz：ひらめきチャレンジ", "ko": "ViralQuiz: 두뇌 챌린지", "id": "ViralQuiz: Tantangan Otak"});
function appName(){return appNames[locale]||appNames.en;}
// Recognise a complete title before the generic brand token: applying translations
// repeatedly (or switching language without reload) must never append another subtitle.
const titlePattern=Object.values(appNames).sort((a,b)=>b.length-a.length)
 .map(name=>name.replace(/[.*+?^$${}()|[\]\\]/g,"\\$&")).join("|");
const brandPattern=new RegExp("\\b(?:"+titlePattern+"|(?:ViralQuiz|VIRALQUIZ)(?![\\w]|\\.[\\w])(?:\\s+(?:AI\\b|<em>AI</em>|<small>AI</small>))?)","g");
function appCopy(value){
 if(typeof value!=="string")return value;
 return value.replace(brandPattern,()=>appName());
}
function renderBrand(scope){
 for(const el of selectedNodes(scope,'.brand, .support-brand, main > p:first-child > a[href="./"]')){
  for(const badge of el.querySelectorAll?.("em,small")||[])if(badge.textContent==="AI")badge.remove();
  for(const parent of [el,...(el.querySelectorAll?.("span")||[])]){
   for(const node of parent.childNodes||[])if(node.nodeType===3)node.nodeValue=appCopy(node.nodeValue);
  }
  const label=el.getAttribute?.("aria-label");
  if(label)el.setAttribute("aria-label",appCopy(label));
 }
}
function message(key,vars){const text=dictionaries[locale]?.[key];return typeof text==="string"?interpolate(appCopy(text),vars):unavailable(key);}
function t(en,zh){return appCopy(phrase(en,zh));}
function phrase(en,zh){if(en===""&&zh==="")return "";if(locale==="en")return typeof en==="string"?en:unavailable("invalid_english");if(locale==="zh-CN")return typeof zh==="string"?zh:phrases[en]?.[locale]??unavailable(en);return typeof phrases[en]?.[locale]==="string"?phrases[en][locale]:unavailable(en);}
function pair(values){if(!Array.isArray(values))return unavailable("invalid_pair");if(values[0]===values[1]&&typeof values[0]==="string")return values[0];return t(values[0],values[1]);}
function changeChoice(code,reload,persist){const next=choice(code);if(!next)return false;localeChoice=next;locale=next==="system"?deviceLocale():next;if(persist){preference=Object.freeze(next==="system"?{mode:"system",locale:null}:{mode:"manual",locale:next});remember();}syncDocument();if(reload&&root.location){const url=new URL(root.location.href);url.searchParams.set("lang",localeChoice);root.location.assign(url.href);}return true;}
function set(code,{reload=true}={}){return changeChoice(code,reload,true);}
function setPageLocale(code,{reload=true}={}){return changeChoice(code,reload,false);}
function formatNumber(value,options={}){return new Intl.NumberFormat(locale,options).format(value);}
function formatAUD(value,options={}){return new Intl.NumberFormat(locale,{style:"currency",currency:"AUD",currencyDisplay:"code",...options}).format(value);}
function withLocale(url,{preserveLocale=false}={}){
 if(typeof url!=="string"||!url.trim()||url.trim().startsWith("#"))return url;
 try{
  const source=new URL(root.location.href),target=new URL(url,source);
  // Only this site's pages and the local Capacitor host carry a display locale.
  // Leave payment services, API endpoints, assets and other schemes unchanged.
  const sameWeb=["http:","https:"].includes(source.protocol)&&["http:","https:"].includes(target.protocol)&&target.origin===source.origin;
  const sameNative=source.protocol==="capacitor:"&&source.hostname==="localhost"&&!source.port&&!source.username&&!source.password&&target.protocol===source.protocol&&target.hostname===source.hostname&&!target.port;
  if(!(sameWeb||sameNative)
   ||target.username||target.password||!(target.pathname==="/"||/\.html?$/i.test(target.pathname)))return url;
  const next=preserveLocale?choice(target.searchParams.get("lang"))||localeChoice:localeChoice;
  // Preserve existing query values and their encoding, including checkout
  // return state and nested continuation URLs. Replace only the lang field.
  let replaced=false;
  const query=target.search.slice(1),parts=[];
  for(const part of query?query.split("&"):[]){
   let key=part.split("=",1)[0];try{key=decodeURIComponent(key.replace(/\+/g," "))}catch{}
   if(key==="lang"){if(!replaced)parts.push("lang="+encodeURIComponent(next));replaced=true;}
   else parts.push(part);
  }
  if(!replaced)parts.push("lang="+encodeURIComponent(next));
  target.search=parts.join("&");
  return target.href;
 }catch{return url}
}
function localizePageLink(anchor){
 if(!anchor||anchor.hasAttribute?.("download"))return;
 const href=anchor.getAttribute?.("href");if(typeof href!=="string")return;
 const localized=withLocale(href,{preserveLocale:anchor.hasAttribute?.("data-locale-fixed")===true});if(localized!==href)anchor.setAttribute("href",localized);
}
function localizeClickedLink(event){
 if(event.defaultPrevented||(event.type==="auxclick"?event.button!==1:event.button!=null&&event.button!==0))return;
 const target=event.target?.closest?event.target:event.target?.parentElement;
 localizePageLink(target?.closest?.("a[href]"));
}
function mountSelector(target){if(!root.document)return null;let box=typeof target==="string"?root.document.getElementById(target):target;if(!box)return null;if(box.querySelector?.("select[data-locale-selector]"))return box.querySelector("select[data-locale-selector]");if(box.tagName==="BUTTON"){const replacement=root.document.createElement("div");replacement.id=box.id;box.replaceWith(replacement);box=replacement;}box.classList.add("locale-picker");const label=root.document.createElement("label"),caption=root.document.createElement("span"),select=root.document.createElement("select");caption.textContent=languageLabels[locale];select.setAttribute("data-locale-selector","");select.setAttribute("aria-label",languageLabels[locale]);let names=null;try{names=new Intl.DisplayNames([locale],{type:"language"})}catch{};for(const code of ["system",...supported]){const option=root.document.createElement("option");option.value=code;option.textContent=code==="system"?systemLabels[locale]:code==="zh-CN"?chineseLanguageLabels[locale][0]:code==="zh-TW"?chineseLanguageLabels[locale][1]:names?.of(code)||code;option.selected=code===localeChoice;select.append(option);}select.addEventListener("change",()=>set(select.value));label.append(caption,select);box.replaceChildren(label);return select;}
function selectedNodes(scope,selector){const nodes=Array.from(scope.querySelectorAll?.(selector)||[]);if(scope.matches?.(selector))nodes.unshift(scope);return nodes;}
function apply(scope=root.document){if(!scope)return;syncDocument();for(const node of selectedNodes(scope,"[data-i18n]"))node.textContent=message(node.getAttribute("data-i18n"));for(const node of selectedNodes(scope,"[data-i18n-html]")){const key=node.getAttribute("data-i18n-html");const value=dictionaries[locale]?.[key];if(typeof value==="string")node.innerHTML=appCopy(value);else node.textContent=unavailable(key);}for(const [attribute,keyAttribute] of [["placeholder","data-i18n-placeholder"],["aria-label","data-i18n-aria-label"],["title","data-i18n-tooltip"]])for(const node of selectedNodes(scope,"["+keyAttribute+"]"))node.setAttribute(attribute,message(node.getAttribute(keyAttribute)));for(const node of selectedNodes(scope,"[data-en][data-zh]"))if(!node.hasAttribute("data-i18n"))node.textContent=t(node.dataset.en,node.dataset.zh);const title=scope.querySelector?.("[data-i18n-title]")||(scope.hasAttribute?.("data-i18n-title")?scope:null);if(title)root.document.title=message(title.getAttribute("data-i18n-title"));renderBrand(scope);if(scope===root.document&&root.document?.title)root.document.title=appCopy(root.document.title);for(const anchor of selectedNodes(scope,"a[href]"))localizePageLink(anchor);}
const api=Object.freeze({appName,get:()=>locale,getPreference:()=>preference,supported,normalize,isExtended:()=>locale!=="en"&&locale!=="zh-CN",t,pair,message,register,supportsMemberLocale:()=>additions?.memberLocales?additions.memberLocales.includes(locale):true,apply,mountSelector,set,setPageLocale,formatNumber,formatAUD,withLocale,unavailable:()=>fallback[locale],getMissing:()=>Array.from(missing),clearMissing:()=>missing.clear()});
function initializeDocument(){try{apply();mountSelector("locale-picker");}finally{if(root.document?.documentElement)root.document.documentElement.dataset.localeReady="true";}}
// Resolve once per document. Native/browser language-change events must not
// reload an active round or relabel its questions; the next page resolves again.
root.VQLocale=api;if(preference.mode==="manual")remember();syncDocument();if(root.document?.addEventListener){root.document.addEventListener("click",localizeClickedLink,true);root.document.addEventListener("auxclick",localizeClickedLink,true);if(["interactive","complete"].includes(root.document.readyState))initializeDocument();else root.document.addEventListener("DOMContentLoaded",initializeDocument,{once:true});}if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
