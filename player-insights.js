/* Private admin shell. Email data is loaded only from the server-authorized endpoint.
 * Never caches profiles, renders user values as HTML, or sends marketing messages.
 */
(()=>{"use strict";
const API="https://trfnodkchvztuomvvtkm.supabase.co";
const PUBLIC="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const SESSION="viralquiz_auth_tab_session";
const labels={logic:"逻辑推理",trivia:"知识问答",visual:"观察挑战",featured:"精选谜题",ai:"灵感暴击",daily:"每日挑战",random:"随机混合",personality:"趣味个性",memory:"记忆挑战",reflex:"反应挑战",speed:"速度挑战",couple:"关系互动",video:"视频挑战",fortune:"趣味好运",premium:"Premium 题库"};
const difficulty={any:"难度不限",easy:"轻松",medium:"适中",hard:"有挑战"};
const byId=id=>document.getElementById(id);
const count=value=>Number.isFinite(Number(value))?Math.max(0,Math.floor(Number(value))):0;
const number=value=>count(value).toLocaleString("zh-CN");
let offset=0,total=0,loading=false,requestId=0;
function element(tag,text,className){const node=document.createElement(tag);if(text!==undefined)node.textContent=String(text);if(className)node.className=className;return node;}
function duration(value){const seconds=count(value);if(seconds<60)return seconds+" 秒";const minutes=Math.floor(seconds/60);return minutes<60?minutes+" 分钟":Math.floor(minutes/60)+" 小时 "+minutes%60+" 分钟";}
function date(value){if(!value)return "—";const parsed=new Date(value);return Number.isFinite(parsed.getTime())?new Intl.DateTimeFormat("zh-CN",{dateStyle:"medium",timeStyle:"short",timeZone:"Etc/GMT-8"}).format(parsed):"—";}
function saved(){try{const value=JSON.parse(sessionStorage.getItem(SESSION)||"null");return value&&typeof value.token==="string"&&typeof value.refresh==="string"?value:null}catch{return null;}}
function clearIf(previous){const current=saved();if(current?.token===previous?.token&&current?.refresh===previous?.refresh)try{sessionStorage.removeItem(SESSION)}catch{}}
async function request(path,body,token){
 const response=await fetch(API+path,{method:"POST",credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000),headers:{apikey:PUBLIC,"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});
 const data=await response.json().catch(()=>null);
 if(!response.ok){const error=Error("request_failed");error.status=response.status;throw error;}
 return data;
}
async function authenticated(body){
 const before=saved();if(!before){const error=Error("login_required");error.status=401;throw error;}
 try{return await request("/functions/v1/player-analytics",body,before.token)}
 catch(error){
  if(error.status!==401)throw error;
  let fresh;
  try{fresh=await request("/auth/v1/token?grant_type=refresh_token",{refresh_token:before.refresh});}
  catch(next){if([400,401,403].includes(next.status))clearIf(before);throw next;}
  if(typeof fresh?.access_token!=="string"||typeof fresh?.refresh_token!=="string")throw Error("invalid_session");
  if(saved()?.token!==before.token||saved()?.refresh!==before.refresh)throw Error("session_changed");
  sessionStorage.setItem(SESSION,JSON.stringify({token:fresh.access_token,refresh:fresh.refresh_token}));
  return request("/functions/v1/player-analytics",body,fresh.access_token);
 }
}
function clearData(){
 byId("dashboard").hidden=true;
 for(const id of ["metrics","categories-body","preferences","players-body"])byId(id).replaceChildren();
 for(const id of ["summary","player-count","page-status"])byId(id).textContent="";
}
function access(title,message,signin=false,retry=false){
 byId("access-panel").hidden=false;byId("access-title").textContent=title;byId("access-message").textContent=message;
 byId("signin-link").hidden=!signin;byId("retry-access").hidden=!retry;
}
function metric(label,value){const box=element("div",undefined,"metric");box.append(element("strong",value),element("span",label));byId("metrics").append(box);}
function row(cells){const tr=element("tr");for(const text of cells)tr.append(element("td",text));return tr;}
function renderCategories(items){
 byId("categories-empty").hidden=items.length>0;
 for(const item of items)byId("categories-body").append(row([labels[item.category]||"其他",number(item.players),number(item.completed_rounds)+" / "+number(item.rounds),duration(item.active_seconds)]));
}
function renderPreferences(items,respondents){
 byId("preferences-empty").hidden=items.length>0;
 for(const item of items){
  const container=element("div"),line=element("div",undefined,"preference-label");
  line.append(element("span",labels[item.category]||"其他"),element("span",number(item.players)+" 人"));
  const meter=element("meter");meter.min=0;meter.max=Math.max(1,count(respondents));meter.value=count(item.players);meter.setAttribute("aria-label",(labels[item.category]||"其他")+"："+number(item.players)+" 人");
  container.append(line,meter);byId("preferences").append(container);
 }
}
function categoryLine(item){return element("small",(labels[item.category]||"其他")+" · "+number(item.rounds)+" 局 · "+duration(item.active_seconds));}
function renderPlayer(player){
 const tr=element("tr"),identity=element("td"),usage=element("td"),played=element("td"),preferences=element("td"),consent=element("td");
 identity.append(element("strong",player.email||"邮箱不可用"),element("small","最近访问："+date(player.last_seen_at)),element("small","注册："+date(player.registered_at)));
 usage.append(element("strong",duration(player.active_seconds)),element("small","完成 "+number(player.completed_rounds)+" / 开始 "+number(player.rounds)+" 局"),element("small","已结束 "+number(player.answered_count)+" 题 · 超时 "+number(player.timeouts_count)+" 题"));
 const categories=Array.isArray(player.top_categories)?player.top_categories:[];
 if(!categories.length)played.append(element("small","此时间段尚未游玩"));
 for(const item of categories.slice(0,3))played.append(categoryLine(item));
 if(categories.length>3){const details=element("details");details.append(element("summary","另外 "+(categories.length-3)+" 种类型"));for(const item of categories.slice(3))details.append(categoryLine(item));played.append(details);}
 if(!player.survey_updated_at)preferences.append(element("small","未填写问卷"));
 else{
  const selected=Array.isArray(player.preferred_categories)?player.preferred_categories:[];
  preferences.append(element("span",selected.length?selected.map(value=>labels[value]||"其他").join("、"):"尚未选择偏好类型"),element("small",difficulty[player.preferred_difficulty]||"难度不限"),element("small",player.preferred_session_minutes?"每次约 "+number(player.preferred_session_minutes)+" 分钟":"时长不限"));
 }
 if(player.marketing_opt_in===true){
  consent.append(element("strong","已明确同意","good"),element("small","同意："+date(player.marketing_opt_in_at)),element("small","账户偏好页 · 版本 "+(player.consent_version||"—")));
 }else if(player.consent_source==="age-policy"){
  consent.append(element("strong","因年龄条件暂停","warm"),element("small","推广邮件订阅已暂停；这不是玩家主动撤回"));
 }else{
  consent.append(element("strong",player.marketing_withdrawn_at?"已撤回":"未同意","warm"),element("small",player.marketing_withdrawn_at?"撤回："+date(player.marketing_withdrawn_at):"未订阅营销邮件"));
 }
 tr.append(identity,usage,played,preferences,consent);byId("players-body").append(tr);
}
function render(data){
 const t=data.totals||{};
 metric("登记玩家 · 当前筛选",number(t.accounts));metric("所选时间段新增账户",number(t.new_accounts));
 metric("活跃玩家",number(t.active_players));metric("估计活跃总时长",duration(t.active_seconds));
 metric("平均每位活跃玩家",duration(count(t.active_players)?count(t.active_seconds)/count(t.active_players):0));
 metric("完成局数 / 开始局数",number(t.completed_rounds)+" / "+number(t.started_rounds));
 metric("已明确同意营销邮件",number(t.marketing_opt_in_players));metric("已填写偏好问卷",number(t.survey_respondents));
 renderCategories(Array.isArray(data.categories)?data.categories:[]);
 renderPreferences(Array.isArray(data.preferences)?data.preferences:[],t.survey_respondents);
 for(const player of data.players)renderPlayer(player);
 total=count(data.total_players);
 byId("players-empty").hidden=data.players.length>0;
 byId("player-count").textContent=number(total)+" 位玩家";
 byId("page-status").textContent=total?"第 "+number(offset+1)+"–"+number(Math.min(offset+data.players.length,total))+" 位 / 共 "+number(total)+" 位":"暂无玩家";
 byId("previous-page").disabled=offset===0;
 byId("next-page").disabled=offset+50>=total||offset+50>10000;
 byId("summary").textContent="最近 "+number(data.days)+" 天 · 更新时间 "+date(data.generated_at)+" · 所有统计均应用当前筛选条件";
 byId("access-panel").hidden=true;byId("dashboard").hidden=false;
}
async function load(){
 if(loading)return;
 loading=true;const current=++requestId;
 clearData();access("正在核实管理权限","正在安全读取筛选结果…");
 try{
  const data=await authenticated({action:"admin_dashboard",days:Number(byId("days").value),category:byId("category").value,consent:byId("consent").value,search:byId("search").value.trim(),limit:50,offset});
  if(current!==requestId)return;
  if(data?.ok!==true||!Array.isArray(data.players))throw Error("invalid_dashboard");
  render(data);
 }catch(error){
  if(current!==requestId)return;
  clearData();
  if(error.status===401||error.status===400)access("请登录管理账户","使用已授权管理权限的邮箱登录后，即可查看玩家资料。",true);
  else if(error.status===403)access("此账户没有管理权限","玩家资料仅对已授权的管理账户开放。请切换至管理账户。",true,true);
  else if(error.status===429)access("请稍后再刷新","短时间内请求次数较多，请约 5 分钟后再试。",false,true);
  else access("暂时无法读取资料","请检查网络后重新检查。已有记录不会因此更改。",false,true);
 }finally{if(current===requestId)loading=false;}
}
for(const [value,label] of Object.entries(labels)){const option=element("option",label);option.value=value;byId("category").append(option);}
byId("filters").addEventListener("submit",event=>{event.preventDefault();offset=0;void load();});
byId("previous-page").addEventListener("click",()=>{if(!loading){offset=Math.max(0,offset-50);void load();}});
byId("next-page").addEventListener("click",()=>{if(!loading&&offset+50<total&&offset+50<=10000){offset+=50;void load();}});
byId("retry-access").addEventListener("click",()=>void load());
// No private data survives a bfcache page snapshot or account navigation.
window.addEventListener("pagehide",()=>{requestId++;clearData();});
window.addEventListener("pageshow",event=>{if(event.persisted){loading=false;void load();}});
void load();
})();
