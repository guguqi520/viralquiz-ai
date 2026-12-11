"use strict";
// Synthetic responses only: verify the visible paid-content gate without
// connecting to authentication, payment, or private question services.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"..");
function fixture({failure="list",locale="en",token=true,reason="not_authorized",empty=false}={}) {
  const elements=new Map(),calls=[],intervals=new Set();let intervalId=0;
  function element(tag="div") {
    const classes=new Set();
    return {tag,textContent:"",children:[],disabled:false,dataset:{},
      classList:{add:v=>classes.add(v),remove:v=>classes.delete(v),contains:v=>classes.has(v)},
      replaceChildren(...children){this.children=children;this.textContent=""},
      append(...children){this.children.push(...children)},prepend(...children){this.children.unshift(...children)},
      querySelector(selector){return this.children.find(child=>child.tag===selector)||null},
      querySelectorAll(selector){return this.children.filter(child=>child.tag==="button"&&(selector!=="button.option"||child.className==="option"))},
      setAttribute(){},getAttribute(){return null}
    };
  }
  function byId(id){if(!elements.has(id))elements.set(id,element());return elements.get(id)}
  byId("courses").classList.add("hidden");
  const context={
    document:{documentElement:{dataset:{}},getElementById:byId,createElement:element,querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}},
    localStorage:{getItem:key=>key==="vq.locale"?locale:locale==="zh-CN"?"1":"0",setItem(){}},
    sessionStorage:{getItem:()=>token?JSON.stringify({token:"synthetic.jwt.token"}):null},
    location:{href:"https://playviralquiz.com/premium-library.html?lang="+locale},navigator:{language:locale},
    URL,Intl,AbortController,console,
    setTimeout:()=>1,clearTimeout(){},setInterval:()=>{const id=++intervalId;intervals.add(id);return id},clearInterval:id=>intervals.delete(id),
    addEventListener(){},
    fetch:async(url,options)=>{
      assert(url.endsWith("/functions/v1/general-premium-game"),"Only the server-authorized game endpoint is permitted");
      assert.equal(options.headers.Authorization,"Bearer synthetic.jwt.token");
      const body=JSON.parse(options.body);calls.push(body.action);assert.equal(body.locale,locale);
      if(body.action===failure)return {ok:false,status:403,json:async()=>({ok:false,reason})};
      let result;
      if(body.action==="list")result={ok:true,locale,question_ids:empty?[]:["gq-synthetic0001"]};
      else if(body.action==="get")result={ok:true,question:locale==="en"?{
        question_en:"Synthetic question",question_zh:"测试问题",options_en:["One","Two","Three","Four"],options_zh:["一","二","三","四"]
      }:{locale,question:"Question de test",options:["Un","Deux","Trois","Quatre"]}};
      else result={ok:true,is_correct:true,locale,explanation:"Synthetic explanation"};
      return {ok:true,status:200,json:async()=>result};
    }
  };
  context.window=context;context.globalThis=context;vm.createContext(context);
  for(const name of ["i18n.js","i18n-core.js","i18n-pages.js","premium-library.js"])vm.runInContext(fs.readFileSync(path.join(root,name),"utf8"),context,{filename:name});
  return {context,byId,calls,intervals};
}
async function settle(){for(let i=0;i<80;i++)await Promise.resolve()}
function assertLocked(f){
  assert(f.byId("courses").classList.contains("hidden"),"Private questions remain hidden on failure");
  assert(!f.byId("locked").classList.contains("hidden"),"The account/access gate is visible");
  assert.equal(f.intervals.size,0,"No private game countdown continues after denial");
  assert(f.byId("message").textContent.trim(),"A localized failure message is shown");
}
(async()=>{
  const anonymous=fixture({token:false});await settle();assertLocked(anonymous);assert.deepEqual(anonymous.calls,[]);
  for(const failure of ["list","get","answer"]){
    const f=fixture({failure});await settle();
    if(failure==="answer"){
      assert(!f.byId("courses").classList.contains("hidden"),"Authorized server responses allow the synthetic question");
      assert.equal(f.intervals.size,1);
      await f.byId("question").querySelectorAll("button.option")[0].onclick();await settle();
    }
    assertLocked(f);
    assert.deepEqual(f.calls,failure==="list"?["list"]:failure==="get"?["list","get"]:["list","get","answer"],"Denied operations are not silently retried or bypassed");
    assert.match(f.byId("message").textContent,/membership|Premium/);
  }
  for(const scenario of [{failure:"get",reason:"translation_unavailable"},{failure:"none",empty:true}]){
    const f=fixture({locale:"fr",...scenario});await settle();assertLocked(f);
    assert.equal(f.byId("message").textContent,f.context.VQLocale.message("pages.languageUnavailable"),"Missing translation is explained distinctly while the content gate remains closed");
  }
  console.log("PASS: anonymous, denied list/get/answer, and unavailable translations keep Premium hidden with stopped timers and no request replay.");
})().catch(error=>{console.error(error);process.exitCode=1});
