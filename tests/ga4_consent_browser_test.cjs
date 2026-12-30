// Exercise the production controller against a synthetic website in Chromium.
// No website, account, analytics endpoint or third-party code is contacted.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {chromium}=require("playwright");
const source=readFileSync(require.resolve("../ga4-consent.js"),"utf8");
(async()=>{
 const browser=await chromium.launch();
 try{
  const context=await browser.newContext({viewport:{width:375,height:740},serviceWorkers:"block"});
  const requests=[];
  await context.route("**/*",route=>{
   const url=new URL(route.request().url());
   if(url.hostname==="fixture.invalid"&&route.request().resourceType()==="document")
    return route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="en"><body><main>Offline test</main><footer></footer></body></html>'});
   requests.push(url.hostname);
   return route.abort();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(4000);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  async function visit(path){
   await page.goto("https://fixture.invalid"+path);
   // Supply an isolated application object. Never change the browser's privacy signals.
   await page.evaluate(()=>{
    window.sample={location:new URL(location.pathname+location.search+location.hash,"https://playviralquiz.com"),
     navigator:{},document,localStorage,addEventListener:window.addEventListener.bind(window)};
   });
   await page.addScriptTag({content:"((window)=>{"+source+"\n})(window.sample)"});
  }
  const button=name=>page.getByRole("button",{name,exact:true});
  const tags=()=>page.locator('script[src*="googletagmanager"]').count();
  await visit("/");
  assert.equal(await tags(),0);
  await button("Decline").click();
  await visit("/");
  assert.equal(await tags(),0);
  assert.equal(await button("Allow").count(),0);
  await button("Analytics choices").click();
  await button("Allow").click();
  assert.equal(await tags(),1);
  await button("Analytics choices").click();
  await button("Allow").click();
  assert.equal(await page.evaluate(()=>window.sample.dataLayer.filter(e=>e[0]==="config"&&e[2].send_page_view===true).length),1);
  assert.equal(await page.evaluate(()=>window.sample.dataLayer.filter(e=>e[1]==="page_view").length),0);
  await button("Analytics choices").click();
  await button("Decline").click();
  assert.equal(await page.evaluate(()=>window.sample["ga-disable-G-ZJREHXG7MD"]),true);
  await visit("/privacy.html#traffic-privacy-heading");
  await button("Analytics choices").click();
  await button("Allow").click();
  assert.equal(await tags(),0);
  await visit("/?email=placeholder");
  assert.equal(await tags(),0);
  await visit("/#access_token=placeholder");
  assert.equal(await tags(),0);
  await visit("/member-login.html");
  assert.equal(await tags(),0);
  await visit("/?lang=system");
  assert.equal(await tags(),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  assert.ok(requests.every(host=>host==="www.googletagmanager.com"));
  console.log("Offline Chromium: decline, allow, single view, revoke, policy, sensitive URL, sign-in and 375px checks passed.");
 } finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
