"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const extras = require("../i18n-new-locales.js");
const locales = ["en", "zh-CN", "es", "pt-BR", "ja", "de", "fr", ...extras.ready];
const captions = {en:"Language", "zh-CN":"语言", es:"Idioma", "pt-BR":"Idioma", ja:"言語", de:"Sprache", fr:"Langue", "zh-TW":"語言", id:"Bahasa", ko:"언어"};
const systemLabels={en:"Follow system","zh-CN":"跟随系统",es:"Usar idioma del sistema","pt-BR":"Usar idioma do sistema",ja:"システムに合わせる",de:"Systemsprache verwenden",fr:"Suivre la langue du système","zh-TW":"跟隨系統",id:"Ikuti bahasa sistem",ko:"시스템 언어 사용"};

// A deliberately small DOM fixture: these tests cover rendered copy, state and
// navigation. Browser layout/overflow is verified separately in the real page.
class Element {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase(); this.dataset = {}; this.style = {};
    this.children = []; this.attributes = {}; this.events = {}; this._html = "";
    this._text = ""; this.hidden = false; this.value = "";
    const classes = new Set();
    this.classList = {add:(v)=>classes.add(v), remove:(v)=>classes.delete(v), contains:(v)=>classes.has(v), toggle:(v,on)=>on?classes.add(v):classes.delete(v)};
  }
  set innerHTML(value) { this._html = value; this._text = ""; this.children = []; }
  get innerHTML() { return this._html; }
  set textContent(value) { this._text = String(value); this._html = ""; this.children = []; }
  get textContent() { return this._text + this.children.map(c=>c.textContent || "").join(""); }
  setAttribute(key,value) { this.attributes[key] = String(value); }
  getAttribute(key) { return this.attributes[key] ?? null; }
  hasAttribute(key) { return Object.hasOwn(this.attributes,key); }
  append(...children) { for(const child of children) { this.children.push(child); child.parentElement=this; if(child.selected)this.value=child.value; } }
  appendChild(child) { this.append(child); return child; }
  replaceChildren(...children) { this._html = ""; this._text = ""; this.children = []; this.append(...children); }
  querySelector(selector) {
    for(const child of this.children) {
      if(selector === "select[data-locale-selector]" && child.tagName === "SELECT" && child.hasAttribute("data-locale-selector"))return child;
      if(selector.startsWith(".") && (child.className || "").split(" ").includes(selector.slice(1)))return child;
      const found = child.querySelector?.(selector); if(found)return found;
    }
    return null;
  }
  matches(selector) { return selector === "a[href]" && this.tagName === "A" && this.hasAttribute("href"); }
  closest(selector) { for(let node=this;node;node=node.parentElement)if(node.matches?.(selector))return node; return null; }
  querySelectorAll(selector) {
    const found=[];
    for(const child of this.children) { if(child.matches?.(selector))found.push(child); found.push(...(child.querySelectorAll?.(selector)||[])); }
    return found;
  }
  addEventListener(type,callback) { this.events[type] = callback; }
  dispatch(type) { assert.equal(typeof this.events[type],"function",`Missing ${type} handler`); this.events[type]({target:this}); }
  remove() { this.removed = true; }
  replaceWith(replacement) { this.replacement = replacement; }
  scrollIntoView() {}
  getContext() { return {createLinearGradient(){return {addColorStop(){}}}, fillRect(){}, fillText(){}}; }
}

function fixture(locale, options = {}) {
  const elements = new Map(), selectors = new Map(), documentEvents = new Map(), windowEvents = new Map(), eventOptions = new Map(), assigned = [], clipboard = [], shared = [];
  const storage = options.storage || new Map([["vq.locale",locale],["vq2lang",locale === "zh-CN"?"1":"0"]]);
  const href = options.href || `https://playviralquiz.com/?lang=${locale}`;
  const url = new URL(href);
  const document = {
    documentElement:new Element("html"), body:new Element("body"), readyState:options.readyState || "loading",
    getElementById(id) { if(!elements.has(id))elements.set(id,new Element()); return elements.get(id); },
    querySelector(key) { if(key.startsWith("[data-i18n"))return null; if(!selectors.has(key))selectors.set(key,new Element()); return selectors.get(key); },
    querySelectorAll(selector){return this.body.querySelectorAll(selector);}, createElement(tag){return new Element(tag);},
    addEventListener(name,callback,options){documentEvents.set(name,callback);eventOptions.set(name,options);}
  };
  const context = {
    document, location:{href, search:url.search, pathname:url.pathname, origin:url.origin, assign:value=>assigned.push(value)},
    history:{replaceState(){}}, navigator:{language:options.language||locale,languages:options.languages,clipboard:{writeText:async value=>clipboard.push(value)}, share:async value=>shared.push(value)},
    VQNativeLocale:options.nativeLocale,
    localStorage:{getItem:key=>storage.get(key) ?? null, setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)},
    console, URL, URLSearchParams, Intl, Math, JSON, Map, Set, Object, Array, Date, AbortSignal, AbortController,
    TextEncoder,crypto:require('node:crypto').webcrypto,
    performance:{now:()=>0}, setTimeout:()=>1, clearTimeout(){}, setInterval:()=>1, clearInterval(){},
    addEventListener(name,fn){if(!windowEvents.has(name))windowEvents.set(name,new Set());windowEvents.get(name).add(fn);},
    removeEventListener(name,fn){windowEvents.get(name)?.delete(fn);},
    // Offline fixtures only. No test can call a live service or spend API credit.
    fetch:async()=>({ok:true,json:async()=>({schema_version:1,support:{enabled:true,provider:"stripe",currency:"AUD",amount:5,url:"https://buy.stripe.com/test123"}})}),
    VQPlayer:{end(){},begin(){},answer(){},require:()=>true,route:value=>value}
  };
  context.window=context; context.globalThis=context; vm.createContext(context);
  const run = code=>vm.runInContext(code,context);
  const load = name=>vm.runInContext(fs.readFileSync(path.join(root,name+".js"),"utf8"),context,{filename:name+".js"});
  load("i18n-new-locales");load("localized-content-new-locales");
  load("i18n");
  const ready=()=>{document.readyState="interactive";documentEvents.get("DOMContentLoaded")?.();};
  const dispatchDocument=(type,event={})=>{
    assert.equal(typeof documentEvents.get(type),"function",`Missing delegated ${type} handler`);
    documentEvents.get(type)({type,button:type==="auxclick"?1:0,...event});
  };
  const dispatchWindow=(type,event={})=>{for(const fn of windowEvents.get(type)||[])fn({type,...event});};
  return {context,elements,selectors,storage,assigned,clipboard,shared,run,load,ready,dispatchDocument,dispatchWindow,eventOptions};
}

function homeFixture(locale, options) {
  const result=fixture(locale,options);
  for(const name of ["i18n-core","daily-habit-copy","free-exhaustion-copy","free-question-history","localized-questions","covers","questions","visual","fortune-play","video","voice","relationship","smart","quick-round-clock","quiz-coach","ai","free-daily-mix","adaptive-daily","speed-reasoning","featured-free","featured-progression","visual-arcade","puzzle-lab-copy","puzzle-lab","home-puzzle-discovery","free-quest","daily","social","monetization"])result.load(name);
  result.run("dailyMount=()=>{}");
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const inline=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(match=>match[1].includes("const VERSION"));
  assert(inline,"Homepage bootstrap is available to exercise"); result.run(inline[1]); result.ready();
  return result;
}

function assertSharedLocaleReload({from="en",to="zh-CN",quiz="visual-arcade"}={}) {
  const original=new URL(`https://playviralquiz.com/?quiz=${quiz}&seed=73&lang=${from}#games`);
  const f=homeFixture(from,{href:original.href});
  const box=f.elements.get("locale-picker"),select=box.querySelector("select[data-locale-selector]");
  assert(select,"Homepage mounts the shared locale selector");
  assert.equal(f.context.VQLocale.mountSelector("locale-picker"),select,"Mounting twice retains one selector");
  assert.equal(select.getAttribute("aria-label"),captions[from]);
  assert.equal(select.value,from,"Selector identifies the current page language");
  assert.deepEqual(select.children.map(option=>option.value),["system",...locales]);
  select.value=to; select.dispatch("change");
  assert.equal(f.assigned.length,1,"Changing the language navigates once");
  const destination=new URL(f.assigned[0]);
  assert.equal(destination.searchParams.get("lang"),to);
  assert.equal(destination.searchParams.get("quiz"),quiz,"Changing language retains the shared challenge route");
  assert.equal(destination.searchParams.get("seed"),"73","Changing language retains its deterministic seed");
  assert.equal(destination.hash,"#games");
  assert.equal(f.storage.get("vq.locale"),to);
  assert.equal(f.storage.get("vq2lang"),to==="zh-CN"?"1":"0");
  const reloaded=fixture(from,{href:destination.href,storage:f.storage});
  assert.equal(reloaded.context.VQLocale.get(),to,"The new page restores the selected locale");
  assert.equal(reloaded.context.document.documentElement.lang,to);
  return destination.href;
}

function checkSystemPreferenceSurfaces(){
  for(const locale of locales){
    const f=fixture(locale,{href:"https://playviralquiz.com/",storage:new Map(),languages:[locale]});f.ready();
    const select=f.elements.get("locale-picker").querySelector("select[data-locale-selector]");
    assert.equal(select.value,"system",locale+": fresh install selects Follow system");
    assert.equal(select.children.find(option=>option.value==="system").textContent,systemLabels[locale],locale+": system option is translated");
    assert.equal(select.children.length,locales.length+1);assert.equal(f.storage.has("vq.locale"),false);assert.equal(f.storage.has("vq2lang"),false);
  }
  const override=fixture("en",{href:"https://playviralquiz.com/?lang=ko",storage:new Map(),languages:["fr-FR"]});override.ready();
  assert.equal(override.elements.get("locale-picker").querySelector("select[data-locale-selector]").value,"ko","The selector honestly shows a temporary page override");
  assert.equal(override.context.VQLocale.getPreference().mode,"system");assert.equal(override.storage.size,0);
  const upgrade=fixture("de",{href:"https://playviralquiz.com/?quiz=logic&seed=73#games",languages:["id-ID"]});upgrade.ready();
  const select=upgrade.elements.get("locale-picker").querySelector("select[data-locale-selector]");select.value="system";select.dispatch("change");
  assert.equal(upgrade.storage.get("vq.locale.mode"),"system");assert.equal(upgrade.storage.has("vq.locale"),false);assert.equal(upgrade.storage.has("vq2lang"),false);
  assert.equal(upgrade.assigned[0],"https://playviralquiz.com/?quiz=logic&seed=73&lang=system#games");
  const resumed=fixture("en",{href:upgrade.assigned[0],languages:["id-ID"],storage:upgrade.storage});resumed.ready();
  assert.equal(resumed.context.VQLocale.get(),"id");assert.equal(resumed.elements.get("locale-picker").querySelector("select[data-locale-selector]").value,"system");
  for(const origin of ["https://playviralquiz.com","capacitor://localhost"]){
    const f=fixture("ko",{href:origin+"/daily-journey.html",storage:new Map(),languages:["ko-KR"]});
    const fixed=new Element("a"),ordinary=new Element("a"),child=new Element("span");fixed.setAttribute("href","daily-journey.html?lang=zh-Hant&resume=1");fixed.setAttribute("data-locale-fixed","");fixed.append(child);ordinary.setAttribute("href","contact.html?lang=en");f.context.document.body.append(fixed,ordinary);f.ready();
    assert.equal(new URL(fixed.getAttribute("href")).searchParams.get("lang"),"zh-TW","Initial translation preserves the session language");
    f.dispatchDocument("click",{target:child});f.dispatchDocument("auxclick",{target:child});
    assert.equal(new URL(fixed.getAttribute("href")).searchParams.get("lang"),"zh-TW","Click rewriting preserves the session language");
    assert.equal(new URL(ordinary.getAttribute("href")).searchParams.get("lang"),"system");assert.equal(f.storage.size,0);
  }
}

async function checkActiveRoundSystemLanguage(){
  let nativeLanguages=["zh-Hans-CN"];
  const nativeLocale={getLanguages:()=>nativeLanguages},f=homeFixture("en",{href:"https://playviralquiz.com/",storage:new Map(),languages:["en-US"],nativeLocale});
  await f.run('start("logic",12345)');const app=f.elements.get("app"),before=app.innerHTML,round=f.run('JSON.stringify({mode,n,score,kind,seed,question:round[n].q})');
  assert.equal(f.context.VQLocale.get(),"zh-CN");assert.equal(f.run('mode'),"quiz");
  assert(app.innerHTML.includes(f.run('round[n].q[1]')),"A fresh system-Chinese launch renders the actual Chinese question without legacy storage");
  assert.equal(f.storage.has("vq.locale"),false);assert.equal(f.storage.has("vq2lang"),false);
  nativeLanguages=["ko-KR"];f.context.navigator.languages=["ko-KR"];f.dispatchWindow("languagechange");f.dispatchWindow("vq:native-locale-changed",{detail:{languages:nativeLanguages}});
  assert.equal(f.assigned.length,0,"OS changes never navigate away from an active round");assert.equal(f.context.VQLocale.get(),"zh-CN");assert.equal(f.context.document.documentElement.lang,"zh-CN");
  assert.equal(app.innerHTML,before,"Visible question, options and progress are left intact");assert.equal(f.run('JSON.stringify({mode,n,score,kind,seed,question:round[n].q})'),round);
  const href=f.context.VQLocale.withLocale("free-library.html?category=logic"),next=fixture("en",{href,storage:f.storage,languages:["en-US"],nativeLocale});next.ready();
  assert.equal(next.context.VQLocale.get(),"ko","The next document uses the new native preference");assert.equal(new URL(href).searchParams.get("lang"),"system");
}

function visibleText(element) {
  return (element.innerHTML.replace(/<[^>]*>/g," ")+" "+element.textContent+" "+element.children.map(visibleText).join(" ")).replace(/\s+/g," ").trim();
}

function checkCatalogs() {
  const catalogs=[];
  const context={VQLocale:{register:(namespace,catalog)=>catalogs.push({namespace,catalog:extras.extend(namespace,catalog)})}};
  context.window=context; vm.createContext(context);
  for(const name of ["i18n-core","i18n-pages"])vm.runInContext(fs.readFileSync(path.join(root,name+".js"),"utf8"),context);
  assert(catalogs.length>=3,"Core, entry and page catalogs are present");
  for(const {namespace,catalog} of catalogs) {
    const keys=Object.keys(catalog.en).sort(); assert(keys.length>0);
    for(const locale of locales) {
      assert(catalog[locale],`${namespace}: missing ${locale} catalog`);
      assert.deepEqual(Object.keys(catalog[locale]).sort(),keys,`${namespace}: ${locale} has all English message keys`);
      for(const key of keys)assert(typeof catalog[locale][key]==="string" && catalog[locale][key].trim(),`${namespace}.${key}: empty ${locale} translation`);
    }
  }
}

function checkFirstPaint() {
  const f=fixture("ja"),label=new Element("span");
  label.setAttribute("data-i18n","fixture.label"); label.textContent="Initial English";
  f.context.VQLocale.register("fixture",{ja:{label:"日本語の表示"}});
  f.context.document.querySelectorAll=selector=>selector==="[data-i18n]"?[label]:[];
  assert.equal(f.context.document.documentElement.dataset.locale,"ja");
  assert.equal(f.context.document.documentElement.dataset.localeReady,undefined,"Parsing has not exposed untranslated copy");
  f.ready();
  assert.equal(label.textContent,"日本語の表示");
  assert.equal(f.elements.get("locale-picker").querySelector("select[data-locale-selector]").getAttribute("aria-label"),"言語");
  assert.equal(f.context.document.documentElement.dataset.localeReady,"true","Translated page is made visible after its selector is ready");
  for(const readyState of ["interactive","complete"]) {
    const late=fixture("de",{readyState});
    assert.equal(late.context.document.documentElement.dataset.localeReady,"true",`${readyState}: late-loaded locale engine exposes the page`);
    assert.equal(late.elements.get("locale-picker").querySelector("select[data-locale-selector]").value,"de");
  }
  const broken=fixture("fr");
  broken.context.document.querySelectorAll=()=>{throw new Error("Fixture render failure");};
  assert.throws(()=>broken.ready(),/Fixture render failure/);
  assert.equal(broken.context.document.documentElement.dataset.localeReady,"true","A render exception cannot leave the entire page permanently hidden");
}

function checkPageLinkLocales() {
  const f=fixture("fr",{href:"https://playviralquiz.com/member-login.html?lang=fr"});
  const api=f.context.VQLocale,body=f.context.document.body;
  const anchor=(href,attributes={})=>{
    const node=new Element("a"); node.setAttribute("href",href);
    for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);
    body.append(node); return node;
  };
  const plan=anchor("plans.html?plan=general_premium_monthly&offer=a%20b~c&token=A%2FB%2BC#choose");
  const home=anchor("./#games"),replacement=anchor("privacy.html?l%61ng=ja&ref=x+y&lang=en");
  const checkoutReturn=anchor("member-login.html?payment=success&session_id=cs_test_x&continue=%2F%3Fquiz%3Dlogic%26seed%3D73#account");
  const unchanged=[
    ["#games",{}],["",{}],["https://buy.stripe.com/test123?prefilled_email=a%2Bb%40example.com",{}],
    ["https://billing.stripe.com/p/session/test?flow_data=x%20y",{}],["https://example.org/plans.html?lang=en",{}],
    ["mailto:admin@playviralquiz.com?subject=Account%20help",{}],["tel:+61000000000",{}],
    ["/api/checkout?session_id=cs_test_x",{}],["/checkout/",{}],["questions.json?version=7",{}],
    ["brand-mark-192.png",{}],["data:text/plain,download",{}],["javascript:void(0)",{}],
    ["privacy.html?download=1",{download:"privacy.html"}]
  ].map(([href,attributes])=>({href,node:anchor(href,attributes)}));
  // Another tab may change shared storage after this page chose French.
  f.storage.set("vq.locale","ja"); f.storage.set("vq2lang","0"); f.ready();
  assert.equal(api.get(),"fr","An open page keeps its own explicitly chosen language");
  assert.equal(plan.getAttribute("href"),"https://playviralquiz.com/plans.html?plan=general_premium_monthly&offer=a%20b~c&token=A%2FB%2BC&lang=fr#choose","Only language is added; existing parameter bytes and fragment survive");
  assert.equal(home.getAttribute("href"),"https://playviralquiz.com/?lang=fr#games");
  assert.equal(replacement.getAttribute("href"),"https://playviralquiz.com/privacy.html?lang=fr&ref=x+y","An existing or duplicate encoded language key becomes the page locale");
  assert.equal(checkoutReturn.getAttribute("href"),"https://playviralquiz.com/member-login.html?payment=success&session_id=cs_test_x&continue=%2F%3Fquiz%3Dlogic%26seed%3D73&lang=fr#account","Payment-return and nested continuation state are not reserialized");
  for(const {href,node} of unchanged) {
    assert.equal(node.getAttribute("href"),href,`Initial pass leaves ${href} unchanged`);
    f.dispatchDocument("click",{target:node}); f.dispatchDocument("auxclick",{target:node});
    assert.equal(node.getAttribute("href"),href,`Delegated clicks leave ${href} unchanged`);
  }
  for(const [type,properties] of [["click",{}],["click",{ctrlKey:true}],["click",{metaKey:true}],["auxclick",{button:1}]]) {
    const dynamic=anchor("free-library.html?category=logic&seed=73#questions"),child=new Element("span");
    dynamic.append(child);
    f.dispatchDocument(type,{target:child,...properties});
    const url=new URL(dynamic.getAttribute("href"));
    assert.equal(url.searchParams.get("lang"),"fr",`${type}: a dynamically inserted nested link uses this window's language`);
    assert.equal(url.searchParams.get("category"),"logic"); assert.equal(url.searchParams.get("seed"),"73");
    assert.equal(url.hash,"#questions");
    assert.equal(fixture("ja",{href:url.href,storage:f.storage}).context.VQLocale.get(),"fr","The destination honors the carried page locale despite another tab's preference");
    f.storage.set("vq.locale","ja");
  }
  const right=anchor("contact.html"),cancelled=anchor("about.html"),scoped=anchor("premium-billing-terms.html");
  f.dispatchDocument("auxclick",{target:right,button:2});
  f.dispatchDocument("click",{target:cancelled,defaultPrevented:true});
  assert.equal(right.getAttribute("href"),"contact.html","Right-click does not rewrite dynamically inserted links");
  assert.equal(cancelled.getAttribute("href"),"about.html","Already-cancelled navigation is untouched");
  api.apply(scoped);
  assert.equal(new URL(scoped.getAttribute("href")).searchParams.get("lang"),"fr","Applying an individual anchor also carries the locale");
  assert.equal(f.eventOptions.get("click"),true); assert.equal(f.eventOptions.get("auxclick"),true);
  assert.equal(f.assigned.length,0,"Link propagation leaves normal browser navigation and modifier-key behavior in control");
  assert.equal(f.context.document.documentElement.dataset.localeReady,"true","Link propagation preserves the first-paint readiness flag");
}

async function checkSurfaces() {
  checkCatalogs(); checkFirstPaint(); checkPageLinkLocales();checkSystemPreferenceSurfaces();await checkActiveRoundSystemLanguage();
  const numbers={en:"1,234.5","zh-CN":"1,234.5",es:"1234,5","pt-BR":"1.234,5",ja:"1,234.5",de:"1.234,5",fr:"1 234,5","zh-TW":"1,234.5",id:"1.234,5",ko:"1,234.5"};
  const amounts={en:"AUD 5.00","zh-CN":"AUD 5.00",es:"5,00 AUD","pt-BR":"AUD 5,00",ja:"AUD 5.00",de:"5,00 AUD",fr:"5,00 AUD","zh-TW":"AUD 5.00",id:"AUD 5,00",ko:"AUD 5.00"};
  let questions=0;
  for(const locale of locales) {
    const f=homeFixture(locale),api=f.context.VQLocale,app=f.elements.get("app");
    await f.run("moneyBoot()"); f.run("home();moneyMount()");
    const home=visibleText(app);
    assert(home.includes(api.t("Start the daily challenge","开始每日挑战")),`${locale}: localized daily action`);
    assert(home.includes(api.t("Support A$5","支持5澳元")),`${locale}: localized readable payment action`);
    assert.equal(f.selectors.get(".site-nav").getAttribute("aria-label"),api.t("Main navigation","主导航"));
    assert.equal(f.selectors.get(".brand").getAttribute("aria-label"),api.t("ViralQuiz AI home","ViralQuiz 首页"));
    assert.equal(f.elements.get("install-app").getAttribute("aria-label"),api.t("Install ViralQuiz app","安装应用"));
    assert.equal(api.formatNumber(1234.5).replace(/\s/g," "),numbers[locale]);
    assert.equal(api.formatAUD(5).replace(/\s/g," "),amounts[locale]);
    assert.equal(new URL(api.withLocale("plans.html")).searchParams.get("lang"),locale);
    assert.equal(api.withLocale("https://buy.stripe.com/test123"),"https://buy.stripe.com/test123");
    for(const category of ["logic","trivia","visual","featured","random","daily","ai","aidaily"]) {
      await f.run(`start(${JSON.stringify(category)},12345)`);
      assert.equal(f.run("mode"),"quiz",`${locale}/${category}: a playable round starts`);
      assert.equal(f.run("round.length"),f.run("kind")==="daily-adaptive"?1:5,`${locale}/${category}: expected initial round size`);
      for(let index=0;index<5;index++) {
        const q=f.run("round[n].q"),chosenIndex=locale==="zh-CN"?1:0;
        assert(app.innerHTML.includes(q[chosenIndex]),`${locale}/${category}: chosen-language question is rendered`);
        if(api.isExtended())assert.equal(q.locale,locale,`${locale}/${category}: no English question fallback`);
        if(locale==="en")assert(!/[\u3400-\u9fff]/.test(visibleText(app)),`${category}: English question surface has no Chinese text`);
        assert(app.innerHTML.includes(api.t("Home","首页")),`${locale}: navigation is translated`);
        f.run("answer(round[n].opts.findIndex(option=>option.i===round[n].q[3]))");
        assert(app.innerHTML.includes(api.t("Correct!","答对了！")),`${locale}: correct-answer feedback is translated`);
        if(api.isExtended())assert(app.innerHTML.includes(q.explanation),`${locale}: explanation uses the same language`);
        f.run("next()"); questions++;
      }
      assert.equal(f.run("mode"),"result"); assert(app.innerHTML.includes("5/5"));
      assert(app.innerHTML.includes(api.t("YOUR RESULT","你的结果")),`${locale}: result label is translated`);
      await f.run("share()");
      const shared=f.shared.at(-1); assert.equal(new URL(shared.url).searchParams.get("lang"),locale);
      assert(shared.text.includes(api.t("Try my challenge!","来挑战我！")),`${locale}: shared challenge copy is translated`);
    }
    for(const item of f.context.VQVisualArcade.items) { api.t(...item.prompt); api.t(...item.why); }
    f.run("VQVisualArcade.start()");
    for(let i=0;i<5;i++) { f.run("VQVisualArcade.choose(0);VQVisualArcade.advance()"); }
    for(const native of ["memory","reflex","speed"]) {
      f.run(`extraHome(${JSON.stringify(native)});extraStart();extraResult(t('Time is up!','时间到！'))`);
      assert(app.innerHTML.includes(api.t("Time is up!","时间到！")),`${locale}/${native}: result is translated`);
      await f.run("shareExtra()"); assert.equal(new URL(f.shared.at(-1).url).searchParams.get("lang"),locale);
    }
    f.run("analytics()");
    assert.deepEqual(Array.from(api.getMissing()),[],`${locale}: rendered flows contain no missing translation keys`);
  }
  for(let index=0;index<locales.length;index++)assertSharedLocaleReload({from:locales[index],to:locales[(index+1)%locales.length]});
  const fallback=fixture("de",{href:"https://playviralquiz.com/?lang=unsupported",storage:new Map([["vq.locale","ja"]])});
  assert.equal(fallback.context.VQLocale.get(),"ja","An unsupported query does not erase a valid preference");
  assert.equal(fallback.context.VQLocale.set("unsupported"),false);
  assert.equal(fallback.assigned.length,0,"Unsupported language cannot navigate");
  console.log(`PASS: ${locales.length} complete locale catalogs; ${questions} rendered questions plus feedback, results, sharing, native games, accessible labels and locale reload/persistence.`);
}

module.exports={fixture,homeFixture,assertSharedLocaleReload,visibleText,checkSurfaces};
if(require.main===module)checkSurfaces().catch(error=>{console.error(error);process.exitCode=1;});
