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
function normalize(value){if(typeof value!=="string")return null;const v=value.trim().toLowerCase().replace(/_/g,"-");if(v==="zh"||v.startsWith("zh-")){const parts=v.split("-");const traditional=parts.includes("hant")||(!parts.includes("hans")&&parts.some(part=>["tw","hk","mo"].includes(part)));if(traditional)return supported.includes("zh-TW")?"zh-TW":null;return "zh-CN";}if(v==="pt"||v.startsWith("pt-"))return "pt-BR";return supported.find(code=>code.toLowerCase()===v)||supported.find(code=>code===v.split("-")[0])||null;}
function readStorage(key){try{return root.localStorage?.getItem(key)}catch{return null}}
function deviceLocale(){
 const preferred=root.navigator?.languages;
 if(Array.isArray(preferred))for(const value of preferred){const code=normalize(value);if(code)return code;}
 return normalize(root.navigator?.language);
}
function initial(){let query=null;try{query=normalize(new URL(root.location.href).searchParams.get("lang"))}catch{};const stored=normalize(readStorage("vq.locale"));const legacy=readStorage("vq2lang");return query||stored||(legacy==="1"?"zh-CN":legacy==="0"?"en":null)||deviceLocale()||"en";}
let locale=initial();
function remember(){try{root.localStorage?.setItem("vq.locale",locale);root.localStorage?.setItem("vq2lang",locale==="zh-CN"?"1":"0")}catch{}}
function syncDocument(){if(!root.document?.documentElement)return;root.document.documentElement.lang=locale;root.document.documentElement.dir="ltr";root.document.documentElement.dataset.locale=locale;}
function unavailable(key){missing.add(String(key));return fallback[locale];}
function register(namespace,catalog){catalog=additions?.extend(namespace,catalog)||catalog;if(typeof namespace!=="string"||!namespace||!catalog||typeof catalog!=="object")throw new TypeError("Invalid locale catalog");for(const code of supported){const entries=catalog[code];if(!entries||typeof entries!=="object")continue;dictionaries[code]??=Object.create(null);for(const [key,value] of Object.entries(entries)){if(typeof value!=="string")throw new TypeError("Locale messages must be strings");dictionaries[code][namespace+"."+key]=value;const english=catalog.en?.[key];if(typeof english==="string"){phrases[english]??=Object.create(null);phrases[english][code]=value;}}}}
function interpolate(text,vars){return text.replace(/\{([A-Za-z0-9_]+)\}/g,(match,key)=>Object.prototype.hasOwnProperty.call(vars||{},key)?String(vars[key]):match);}
function message(key,vars){const text=dictionaries[locale]?.[key];return typeof text==="string"?interpolate(text,vars):unavailable(key);}
function t(en,zh){if(en===""&&zh==="")return "";if(locale==="en")return typeof en==="string"?en:unavailable("invalid_english");if(locale==="zh-CN")return typeof zh==="string"?zh:phrases[en]?.[locale]??unavailable(en);return typeof phrases[en]?.[locale]==="string"?phrases[en][locale]:unavailable(en);}
function pair(values){if(!Array.isArray(values))return unavailable("invalid_pair");if(values[0]===values[1]&&typeof values[0]==="string")return values[0];return t(values[0],values[1]);}
function set(code,{reload=true}={}){const next=normalize(code);if(!next)return false;locale=next;remember();syncDocument();if(reload&&root.location){const url=new URL(root.location.href);url.searchParams.set("lang",locale);root.location.assign(url.href);}return true;}
function formatNumber(value,options={}){return new Intl.NumberFormat(locale,options).format(value);}
function formatAUD(value,options={}){return new Intl.NumberFormat(locale,{style:"currency",currency:"AUD",currencyDisplay:"code",...options}).format(value);}
function withLocale(url){
 if(typeof url!=="string"||!url.trim()||url.trim().startsWith("#"))return url;
 try{
  const target=new URL(url,root.location.href);
  // Only this static site's pages and home route carry a display locale. Leave
  // payment services, API endpoints, assets and non-HTTP links exactly as given.
  if(!["http:","https:"].includes(target.protocol)||target.origin!==root.location.origin
   ||target.username||target.password||!(target.pathname==="/"||/\.html?$/i.test(target.pathname)))return url;
  // Preserve existing query values and their encoding, including checkout
  // return state and nested continuation URLs. Replace only the lang field.
  let replaced=false;
  const query=target.search.slice(1),parts=[];
  for(const part of query?query.split("&"):[]){
   let key=part.split("=",1)[0];try{key=decodeURIComponent(key.replace(/\+/g," "))}catch{}
   if(key==="lang"){if(!replaced)parts.push("lang="+encodeURIComponent(locale));replaced=true;}
   else parts.push(part);
  }
  if(!replaced)parts.push("lang="+encodeURIComponent(locale));
  target.search=parts.join("&");
  return target.href;
 }catch{return url}
}
function localizePageLink(anchor){
 if(!anchor||anchor.hasAttribute?.("download"))return;
 const href=anchor.getAttribute?.("href");if(typeof href!=="string")return;
 const localized=withLocale(href);if(localized!==href)anchor.setAttribute("href",localized);
}
function localizeClickedLink(event){
 if(event.defaultPrevented||(event.type==="auxclick"?event.button!==1:event.button!=null&&event.button!==0))return;
 const target=event.target?.closest?event.target:event.target?.parentElement;
 localizePageLink(target?.closest?.("a[href]"));
}
function mountSelector(target){if(!root.document)return null;let box=typeof target==="string"?root.document.getElementById(target):target;if(!box)return null;if(box.querySelector?.("select[data-locale-selector]"))return box.querySelector("select[data-locale-selector]");if(box.tagName==="BUTTON"){const replacement=root.document.createElement("div");replacement.id=box.id;box.replaceWith(replacement);box=replacement;}box.classList.add("locale-picker");const label=root.document.createElement("label"),caption=root.document.createElement("span"),select=root.document.createElement("select");caption.textContent=languageLabels[locale];select.setAttribute("data-locale-selector","");select.setAttribute("aria-label",languageLabels[locale]);let names=null;try{names=new Intl.DisplayNames([locale],{type:"language"})}catch{};for(const code of supported){const option=root.document.createElement("option");option.value=code;option.textContent=names?.of(code)||code;option.selected=code===locale;select.append(option);}select.addEventListener("change",()=>set(select.value));label.append(caption,select);box.replaceChildren(label);return select;}
function selectedNodes(scope,selector){const nodes=Array.from(scope.querySelectorAll?.(selector)||[]);if(scope.matches?.(selector))nodes.unshift(scope);return nodes;}
function apply(scope=root.document){if(!scope)return;syncDocument();for(const node of selectedNodes(scope,"[data-i18n]"))node.textContent=message(node.getAttribute("data-i18n"));for(const node of selectedNodes(scope,"[data-i18n-html]")){const key=node.getAttribute("data-i18n-html");const value=dictionaries[locale]?.[key];if(typeof value==="string")node.innerHTML=value;else node.textContent=unavailable(key);}for(const [attribute,keyAttribute] of [["placeholder","data-i18n-placeholder"],["aria-label","data-i18n-aria-label"],["title","data-i18n-tooltip"]])for(const node of selectedNodes(scope,"["+keyAttribute+"]"))node.setAttribute(attribute,message(node.getAttribute(keyAttribute)));for(const node of selectedNodes(scope,"[data-en][data-zh]"))if(!node.hasAttribute("data-i18n"))node.textContent=t(node.dataset.en,node.dataset.zh);const title=scope.querySelector?.("[data-i18n-title]")||(scope.hasAttribute?.("data-i18n-title")?scope:null);if(title)root.document.title=message(title.getAttribute("data-i18n-title"));for(const anchor of selectedNodes(scope,"a[href]"))localizePageLink(anchor);}
const api=Object.freeze({get:()=>locale,supported,normalize,isExtended:()=>locale!=="en"&&locale!=="zh-CN",t,pair,message,register,supportsMemberLocale:()=>additions?.memberLocales?additions.memberLocales.includes(locale):true,apply,mountSelector,set,formatNumber,formatAUD,withLocale,unavailable:()=>fallback[locale],getMissing:()=>Array.from(missing),clearMissing:()=>missing.clear()});
function initializeDocument(){try{apply();mountSelector("locale-picker");}finally{if(root.document?.documentElement)root.document.documentElement.dataset.localeReady="true";}}
root.VQLocale=api;remember();syncDocument();if(root.document?.addEventListener){root.document.addEventListener("click",localizeClickedLink,true);root.document.addEventListener("auxclick",localizeClickedLink,true);if(["interactive","complete"].includes(root.document.readyState))initializeDocument();else root.document.addEventListener("DOMContentLoaded",initializeDocument,{once:true});}if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
