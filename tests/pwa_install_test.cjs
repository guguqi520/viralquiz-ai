"use strict";
const assert=require("node:assert/strict");
const install=require("../pwa-install.js");
const listeners={};
const button={hidden:false,listeners:{},addEventListener(type,fn){this.listeners[type]=fn;}};
const doc={getElementById:id=>id==="install-app"?button:null};
const win={navigator:{standalone:false},matchMedia:()=>({matches:false}),addEventListener(type,fn){listeners[type]=fn;}};
install.attach(win,doc);
assert.equal(button.hidden,true,"Must not advertise unsupported installation");
let prompted=0,prevented=0;
listeners.beforeinstallprompt({prompt:()=>{prompted++;return Promise.resolve();},preventDefault:()=>prevented++});
assert.equal(prevented,1);
assert.equal(button.hidden,false);
(async()=>{
 await button.listeners.click();
 assert.equal(prompted,1);
 assert.equal(button.hidden,true);
 listeners.appinstalled();
 assert.equal(button.hidden,true);
 const standaloneButton={hidden:false,addEventListener(){}};
 install.attach({...win,navigator:{standalone:true}}, {getElementById:()=>standaloneButton});
 assert.equal(standaloneButton.hidden,true,"Installed app should not ask to install again");
 console.log("PASS: install prompt is conditional, triggered only by user click.");
})().catch(e=>{console.error(e);process.exitCode=1;});

// Verify the real announcement builder across every supported locale, with no duplicate or in-game banner.
const locales=["en","zh-CN","zh-TW","es","pt-BR","ja","de","fr","id","ko"];
function testLaunch(locale){
 const handlers={},nodes=new Map();let home=true,inserted=0;
 const createElement=tag=>({tag,children:[],attributes:{},append(...nodes){this.children.push(...nodes);},setAttribute(k,v){this.attributes[k]=v;}});
 const hero={before(section){inserted++;nodes.set(section.id,section);}};
 const document={getElementById:id=>nodes.get(id)||null,querySelector:selector=>{assert.equal(selector,"#app .lobby-hero");return home?hero:null;},createElement};
 const window={VQLocale:{get:()=>locale},addEventListener(type,handler){handlers[type]=handler;}};
 install.attach(window,document);
 const banner=nodes.get("vq-store-launch");assert.ok(banner,locale);assert.equal(banner.attributes["aria-labelledby"],"vq-store-launch-title");
 const [copy,link]=banner.children;assert.equal(copy.children[0].id,"vq-store-launch-title");assert.ok(copy.children[0].textContent.length>8);assert.ok(copy.children[1].textContent.includes("iOS"));assert.ok(link.textContent.length>3);
 assert.equal(link.href,"https://play.google.com/store/apps/details?id=com.playviralquiz.mobile");assert.equal(link.rel,"noopener noreferrer");assert.equal(link.target,"_blank");
 handlers["vq:home"]();assert.equal(inserted,1,"No duplicates");
 home=false;nodes.clear();handlers["vq:home"]();assert.equal(inserted,1,"No gameplay insertion");
 home=true;handlers["vq:home"]();assert.equal(inserted,2,"Restored on return to home");
}
for(const locale of locales)testLaunch(locale);
console.log("PASS: localized store launch links in 10 locales, idempotent and home-only.");
