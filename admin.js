/* Private admin application. No business data is embedded or cached in storage. */
(() => {
  "use strict";
  const API = "https://trfnodkchvztuomvvtkm.supabase.co";
  const PUBLIC = "sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
  const SESSION = "viralquiz_auth_tab_session";
  const SVG = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  const list = value => Array.isArray(value) ? value : [];
  const present = value => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));
  const numeric = value => present(value) ? Number(value) : null;
  const total = items => items.reduce((sum, value) => sum + (numeric(value) ?? 0), 0);
  const count = value => present(value) ? Math.max(0, Math.round(Number(value))).toLocaleString("zh-CN") : "—";
  const percent = value => present(value) ? Number(value).toLocaleString("zh-CN", { maximumFractionDigits: 1 }) + "%" : "—";
  const categories = { logic:"逻辑推理",trivia:"知识问答",visual:"观察挑战",featured:"精选谜题",ai:"灵感挑战",daily:"每日挑战",random:"随机混合",personality:"趣味个性",memory:"记忆挑战",reflex:"反应挑战",speed:"速度挑战",couple:"关系互动",fortune:"趣味好运",premium:"会员题库",puzzle:"谜题实验室" };
  const platforms = { all:"全部平台",web:"网站",android:"Android",ios:"iOS",unknown:"未识别" };
  const languages = {en:"英语","en-us":"英语（美国）","en-gb":"英语（英国）","en-au":"英语（澳大利亚）",zh:"中文","zh-cn":"简体中文","zh-tw":"繁体中文","zh-hk":"繁体中文（香港）",es:"西班牙语",fr:"法语",de:"德语",pt:"葡萄牙语","pt-br":"葡萄牙语（巴西）",ja:"日语",ko:"韩语",hi:"印地语",id:"印度尼西亚语",ar:"阿拉伯语",und:"未识别语言",unknown:"未记录"};
  const ages = {"13_17":"13–17 岁","18_or_over":"18 岁及以上",unknown:"未声明年龄"};
  const providerNames = {google_play:"Google Play",apple:"App Store",stripe:"Stripe"};
  const stateNames = {verified:"已验证",pending:"等待付款",expired:"已过期",revoked:"已撤销",refunded:"已退款",voided:"已作废",rejected:"验证未通过",processing:"处理中",canceled:"已取消",unknown:"未知"};
  const metricNames = {downloads:"安装 / 首次下载",redownloads:"重新下载",updates:"更新",uninstalls:"卸载",store_visitors:"商店访问",purchases:"购买数量",gross_sales:"销售金额",refunds:"退款金额",net_proceeds:"平台报告收益"};
  const sourceInfo = {
    player_activity:{name:"游戏活跃",glyph:"VQ",description:"从已验证账号的游戏记录汇总玩家活跃、完成局数与前台活跃时长。",timing:"收到游戏记录后更新；后台每分钟刷新",coverage:"已记录的游戏会话，最近 90 天"},
    web_traffic:{name:"网站访问",glyph:"W",description:"目前只采集正式网站的页面访问和浏览器会话。原生 App 页面访问尚未接入；会话数不是独立人数或下载量。",timing:"收到访问记录后更新",coverage:"自采集启用起，不补造历史访问；已识别的开发流量单独归类"},
    google_play_downloads:{name:"Google Play 下载",glyph:"G",description:"同步 Google Play 官方安装统计，分别展示用户、设备、国家、语言与应用版本。下载数据的授权与内购验证授权分别配置。",timing:"官方日报可能延迟 3–7 天；后台刷新不等于来源更新",coverage:"官方月度安装报表；保留太平洋报告日期，不作为每日玩家数"},
    apple_downloads:{name:"App Store 下载",glyph:"A",description:"接收 App Store Connect 下载报告。首次下载、重新下载和更新分别记录。",timing:"日报通常需最多两天完成",coverage:"准备好 Apple 应用与报告授权后接入"},
    google_play_purchases:{name:"Google Play 购买",glyph:"G",description:"读取服务端验证的内购记录；测试购买与正式购买分别显示。",timing:"跟随购买验证与订单核对更新",coverage:"购买与会员状态；实际付款金额需官方财务报告"},
    stripe_purchases:{name:"网站购买",glyph:"S",description:"读取 Stripe 已验证会员记录与事件。真实销售额、退款和结算需财务对账。",timing:"跟随付款回调更新",coverage:"实际会员账本；不以商品标价推算收入"},
    ad_revenue:{name:"广告收入",glyph:"Ad",description:"用于接入 AdMob 广告展示、点击及预计收益；当前没有广告收入数据源。",timing:"接入后以广告平台报告时间为准",coverage:"待广告账户与报告授权接通"}
  };
  const statusInfo = {connected:["已连接","green"],collecting:["采集中","green"],manual_import:["报告已导入","blue"],not_connected:["待接入","neutral"],awaiting_report:["等待报告","amber"],stale:["等待更新","amber"],error:["连接异常","red"]};
  const pages = {"index.html":"游戏首页","free-library.html":"免费题库","plans.html":"会员购买页","premium-library.html":"会员题库","member-login.html":"账户登录","daily-journey.html":"每日挑战","premium-curriculum.html":"能力训练","community.html":"社区","contact.html":"帮助与反馈"};
  const viewInfo = {
    overview:["经营概览","每日经营，一目了然","从访问、游戏到购买，看清每一步的变化。"],
    traffic:["流量与活跃","看见玩家的每一次到访","观察网站访问、游戏参与和每天的活跃变化。"],
    stores:["商店与下载","从发现，到下载","汇总 Google Play 与 App Store 的官方报告。"],
    audience:["玩家画像","了解正在玩的人","查看真实可用的语言、年龄分组和地区数据。"],
    revenue:["购买与收入","每一笔，都有依据","已验证购买、会员状态与财务报告各自清楚。"],
    operations:["游戏与运营","把体验做得更好","从游戏表现、内容供给和玩家反馈中找到机会。"],
    social:["社媒周报","每周回顾与下一步","阅读 Facebook、Instagram 的真实数据、周环比及运营建议。"],
    forecast:["趋势与预测","为下一步做准备","在完整历史上判断趋势，用明确假设探索经营情景。"],
    chatgpt:["ChatGPT 新话题交接","继续开发，从这里出发","打开自己的 ChatGPT 账号，带上项目说明，再发出开发指令。"],
    assistant:["可选数据解读","OpenAI API 独立问答","解释汇总数据并提供建议；开发指令请在 ChatGPT 中发送。"],
    sources:["数据连接","知道每个数字从哪里来","查看连接状态、报告延迟和数据覆盖范围。"]
  };
  let state = { data:null,view:"overview",trafficMetric:"visits",epoch:0,privacyEpoch:0,loading:false,refreshPromise:null,threads:[],thread:null,messages:[],ai:null,aiBusy:false,pendingAI:null,importRows:[],importSignature:"",assistantLoaded:false,toastTimer:null,googlePlay:null,googlePlayLoading:false,googlePlaySyncing:false,googlePlayError:"",googlePlaySyncMessage:"",gameplay:null,gameplayLoading:false,gameplayError:"" };
  const CHATGPT_HANDOFF = [
    "请继续开发 ViralQuiz AI 的运营管理后台。",
    "网站：https://playviralquiz.com/",
    "管理后台：https://playviralquiz.com/admin.html",
    "代码仓库：https://github.com/guguqi520/viralquiz-ai",
    "",
    "接手前请检查仓库最新主分支、最近提交与部署状态，阅读 docs/admin-command-center.md 和 docs/admin-api-contract.md，并核对能够访问的最新项目交接记录。不要假定旧话题的进度仍然有效。",
    "",
    "我的主要目标是查看网站与 App 的真实运营数据：流量、下载、活跃、地区、可用年龄分组、语言、购买收入、趋势与有依据的预测。查看和刷新看板不需要 OpenAI API token。",
    "后台通过普通链接打开我的 ChatGPT 账号和新话题。我在 ChatGPT 发出开发指令；后台独立 API 数据解读是可选功能，不会自动执行开发任务。",
    "",
    "数据需注明来源、更新时间和覆盖范围。缺少连接或数据时显示未接入或未采集；区分测试记录、正式业务、已验证订单与真实收入，不补造数据。商店审核、上线和报表连接状态请重新核实。",
    "这段说明不包含旧话题的完整历史。请以最新代码、部署和交接记录恢复进度，并明确指出仍缺少的信息。",
    "",
    "我这次要你做的事情："
  ].join("\n");

  async function copyChatGPTHandoff() {
    const field=$("chatgpt-handoff"),status=$("chatgpt-copy-status");
    try {
      if(!navigator.clipboard?.writeText)throw Error("clipboard_unavailable");
      await navigator.clipboard.writeText(field.value);
      status.textContent="已复制。打开 ChatGPT 新话题后粘贴，再写下你的具体指令。";
    } catch {
      field.focus();field.select();
      status.textContent="浏览器未允许自动复制，已选中说明。请按 Ctrl+C 或 ⌘C 复制，再到 ChatGPT 粘贴。";
    }
  }

  function el(tag, text, className) { const node=document.createElement(tag);if(text!==undefined)node.textContent=String(text);if(className)node.className=className;return node; }
  function svg(tag, attributes={}) { const node=document.createElementNS(SVG,tag);for(const [key,value] of Object.entries(attributes))node.setAttribute(key,String(value));return node; }
  function duration(value) { if(!present(value))return "—";const s=Math.max(0,Math.round(Number(value)));if(s<60)return s+" 秒";if(s<3600)return Math.round(s/60)+" 分钟";return (s/3600).toLocaleString("zh-CN",{maximumFractionDigits:1})+" 小时"; }
  function date(value,short=false) { if(!value)return "未收到记录";const d=new Date(value);if(!Number.isFinite(d.getTime()))return "日期不可用";return new Intl.DateTimeFormat("zh-CN",short?{month:"2-digit",day:"2-digit",timeZone:"UTC"}:{dateStyle:"medium",timeStyle:"short",timeZone:"UTC"}).format(d)+(short?"":" UTC"); }
  function money(value,currency="AUD") { if(!present(value))return "—";try{return new Intl.NumberFormat("zh-CN",{style:"currency",currency,currencyDisplay:"code",maximumFractionDigits:2}).format(Number(value));}catch{return currency+" "+Number(value).toFixed(2);} }
  function language(key) {return languages[String(key||"unknown").toLowerCase()]||String(key||"未记录");}
  function country(key) { if(!key||key==="unknown")return "未记录地区";try{return new Intl.DisplayNames(["zh-CN"],{type:"region"}).of(String(key).toUpperCase())||String(key);}catch{return String(key);} }
  function stored() {try{const s=JSON.parse(sessionStorage.getItem(SESSION)||"null");return s&&typeof s.token==="string"&&typeof s.refresh==="string"?s:null;}catch{return null;} }
  // JWT subject is used only to discard stale UI responses, never to grant access.
  function sessionSubject(session) {try{const payload=session?.token?.split(".")[1];if(!payload)return null;const data=JSON.parse(atob(payload.replace(/-/g,"+").replace(/_/g,"/")));return typeof data.sub==="string"?data.sub:null;}catch{return null;} }
  function requireRequestSession(before,privacyEpoch) {
    const current=stored();
    if(privacyEpoch!==state.privacyEpoch||!current||(before.token!==current.token&&(!sessionSubject(before)||sessionSubject(before)!==sessionSubject(current)))){
      const error=Error("session_changed");error.status=401;throw error;
    }
    return current;
  }
  function clearSession(before) {const now=stored();if(!before||(now?.token===before.token&&now?.refresh===before.refresh))try{sessionStorage.removeItem(SESSION);}catch{}}
  async function request(path,body,token,timeout=20000) {
    const response=await fetch(API+path,{method:"POST",credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(timeout),headers:{apikey:PUBLIC,"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});
    const data=await response.json().catch(()=>null);
    if(!response.ok||data?.ok===false){const error=Error(data?.error||"request_failed");error.code=data?.error||"request_failed";error.status=response.status;throw error;}
    if(!data||typeof data!=="object")throw Error("invalid_response");return data;
  }
  async function refreshed(before,privacyEpoch) {
    requireRequestSession(before,privacyEpoch);
    if(state.refreshPromise)return state.refreshPromise;
    state.refreshPromise=(async()=>{const now=requireRequestSession(before,privacyEpoch);if(now.token!==before.token)return now;
      let next;try{next=await request("/auth/v1/token?grant_type=refresh_token",{refresh_token:before.refresh});}catch(error){if([400,401,403].includes(error.status))clearSession(before);throw error;}
      if(typeof next.access_token!=="string"||typeof next.refresh_token!=="string")throw Error("invalid_session");
      const current=requireRequestSession(before,privacyEpoch);if(current.token!==before.token||current.refresh!==before.refresh)throw Error("session_changed");
      const session={token:next.access_token,refresh:next.refresh_token};sessionStorage.setItem(SESSION,JSON.stringify(session));return session;
    })();try{return await state.refreshPromise;}finally{state.refreshPromise=null;}
  }
  async function authenticated(body,endpoint="admin-analytics") {
    const before=stored(),privacyEpoch=state.privacyEpoch;if(!before){const error=Error("login_required");error.status=401;throw error;}
    const timeout=endpoint==="admin-ai"?(body.action==="status"?30000:90000):endpoint==="google-play-reports"&&body.action==="sync"?90000:20000;
    let result;
    try{result=await request("/functions/v1/"+endpoint,body,before.token,timeout);}
    catch(error){
      if(error.status!==401)throw error;
      // A late 401 must never refresh or replay a mutation in a replacement session.
      requireRequestSession(before,privacyEpoch);
      const next=await refreshed(before,privacyEpoch);
      requireRequestSession(before,privacyEpoch);
      result=await request("/functions/v1/"+endpoint,body,next.token,timeout);
    }
    const current=stored();
    if(privacyEpoch!==state.privacyEpoch||!current)throw Error("session_changed");
    if(before.token!==current.token&&(!sessionSubject(before)||sessionSubject(before)!==sessionSubject(current))){clearPrivate();access("管理账户已改变","请重新核实当前账户的管理权限。",true,true);const error=Error("session_changed");error.status=401;throw error;}
    return result;
  }
  function errorText(error) {const messages={ai_not_configured:"OpenAI API 尚未连接。对话、项目背景与策略清单已经准备好，接通服务端密钥后即可使用。",ai_daily_limit:"今天的 AI 使用额度已达到限制，将在下方显示的 UTC 重置时间恢复。",ai_provider_quota:"OpenAI 账户额度或账单限制已触发。请检查 API 余额与账户限额；稍等后重试不会自动补充额度。",ai_provider_rate_limited:"OpenAI 暂时限制了请求频率，请稍候再试。",ai_provider_configuration:"OpenAI 密钥、模型或调用权限需要检查。",ai_budget_not_configured:"AI 模型与预算配置不匹配，请检查服务器配置。",ai_output_limit:"本次回答在生成可读内容前达到长度限制。请缩小问题范围后再发送。",ai_context_unavailable:"这条消息与项目背景合并后过长，请缩短或拆成几个问题。",request_in_progress:"这次请求仍在处理中。请稍后重试同一条请求。",ai_request_in_progress:"这次请求仍在处理中。请稍后重试同一条请求。",storage_limit:"已达到当前保存数量限制。请先整理已有记录。",admin_required:"此账户没有管理权限，请使用已授权管理账户登录。",invalid_request:"内容格式不符合要求，请检查输入。",report_timezone_mismatch:"下载报告时区与来源不一致：Google 使用太平洋时间，Apple 使用 UTC。财务报告请按来源标注选择。",report_replay_conflict:"此旧报告已经被后续报告修正。请检查并导入最新修订。",stale_report_revision:"这份旧报告已被更新版本替换，已停止回退。请选择最新报告。",report_cells_changed:"报告单元已被另一份报告修正，已停止重复导入。请检查最新报告。",not_found:"这条记录不存在或不属于当前账户。",body_too_large:"内容过长，请缩短后再试。",model_unavailable:"AI 服务暂时不可用，请稍后再试。",request_failed:"暂时无法连接服务，请稍后再试。"};return messages[error.code]||([401,403].includes(error.status)?"管理会话已失效或权限不足，请重新登录。":error.status===429?"请求较多，请稍候再试。":"网络或服务暂时无法响应，请稍后重试。");}
  function toast(text) {$('toast').textContent=text;$('toast').hidden=false;clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>{$('toast').hidden=true;},4500);}
  function badge(status) {const [label,color]=statusInfo[status]||["等待确认","neutral"];return el("span",label,"badge "+color);}
  function empty(container,title,detail="",symbol="⌁") {const box=el("div",undefined,"empty-state");box.append(el("span",symbol,"empty-icon"),el("strong",title));if(detail)box.append(el("p",detail));container.replaceChildren(box);}
  function metric(container,label,value,note,icon="◇") {const box=el("article",undefined,"metric-card"),top=el("div",undefined,"metric-top");top.append(el("span",label),el("span",icon,"metric-icon"));box.append(top,el("strong",value,"metric-value"),el("span",note,"metric-note"));container.append(box);}
  function metrics(id,items) {const target=$(id);target.replaceChildren();for(const item of items)metric(target,...item);}
  function definitions(id,rows) {const target=$(id);target.replaceChildren();for(const [label,value] of rows){const row=el("div",undefined,"definition-row");row.append(el("span",label),el("strong",value));target.append(row);}}
  function table(id,headers,rows,emptyTitle="暂无可用记录",caption="") {const target=$(id);target.replaceChildren();if(!rows.length){empty(target,emptyTitle);return;}const t=el("table");if(caption)t.append(el("caption",caption));const head=el("thead"),hr=el("tr");for(const label of headers){const cell=el("th",label);cell.scope="col";hr.append(cell);}head.append(hr);t.append(head);const body=el("tbody");for(const values of rows){const row=el("tr");for(const value of values)row.append(el("td",value??"—"));body.append(row);}t.append(body);target.append(t);}
  function bars(id,items,{label=item=>item.key,value=item=>item.value,note=null,emptyTitle="暂无可用数据",emptyDetail="",limit=12}={}) {const target=$(id);target.replaceChildren();const values=list(items).slice(0,limit);if(!values.length){empty(target,emptyTitle,emptyDetail);return;}const max=Math.max(1,...values.map(item=>numeric(value(item))??0));for(const item of values){const row=el("div",undefined,"bar-row"),line=el("div",undefined,"bar-label");line.append(el("span",label(item)),el("strong",count(value(item))));const track=el("div",undefined,"bar-track"),meter=el("meter");meter.min=0;meter.max=max;meter.value=numeric(value(item))??0;meter.setAttribute("aria-label",label(item)+"："+count(value(item)));track.append(meter);row.append(line,track);if(note)row.append(el("small",note(item),"bar-note"));target.append(row);}}

  function chart(id,rows,series,{emptyTitle="暂时没有可绘制的数据",emptyDetail="接收到真实记录后，趋势会显示在这里。",intervals=null}={}) {
    const target=$(id);target.replaceChildren();if(!rows.length||!series.some(s=>rows.some(r=>present(r[s.key])))){empty(target,emptyTitle,emptyDetail);return;}
    const width=760,height=270,left=47,right=18,top=18,bottom=39,cw=width-left-right,ch=height-top-bottom;
    const numbers=series.flatMap(s=>rows.map(r=>numeric(r[s.key])).filter(v=>v!==null));if(intervals)numbers.push(...intervals.map(r=>numeric(r.upper)).filter(v=>v!==null));
    const maximum=Math.max(1,...numbers);const magnitude=10**Math.floor(Math.log10(maximum));const max=Math.max(1,Math.ceil(maximum/magnitude*2)/2*magnitude);
    const x=i=>left+(rows.length===1?cw/2:i*cw/(rows.length-1));const y=value=>top+ch-(Number(value)/max)*ch;
    const root=svg("svg",{viewBox:`0 0 ${width} ${height}`,role:"img","aria-label":series.map(s=>s.label).join("与")+"，"+rows[0].date+" 至 "+rows[rows.length-1].date});
    const title=svg("title");title.textContent=series.map(s=>s.label).join("与")+"每日趋势；空缺日期不连接。";root.append(title);
    for(let tick=0;tick<=4;tick++){const value=max*tick/4,py=y(value);root.append(svg("line",{x1:left,y1:py,x2:width-right,y2:py,class:"chart-gridline"}));const label=svg("text",{x:left-10,y:py+4,"text-anchor":"end"});label.textContent=value>=1000?new Intl.NumberFormat("zh-CN",{notation:"compact",maximumFractionDigits:1}).format(value):value.toLocaleString("zh-CN",{maximumFractionDigits:max<4?1:0});root.append(label);}
    const labelIndices=new Set([0,rows.length-1]);for(let i=1;i<5;i++)labelIndices.add(Math.round((rows.length-1)*i/5));for(const index of labelIndices){const label=svg("text",{x:x(index),y:height-11,"text-anchor":"middle"});label.textContent=rows[index].date.slice(5).replace("-","/");root.append(label);}
    if(intervals?.length){const upper=[],lower=[];for(let i=0;i<rows.length;i++){const p=intervals.find(z=>z.date===rows[i].date);if(p&&present(p.lower)&&present(p.upper)){upper.push(`${x(i)},${y(p.upper)}`);lower.unshift(`${x(i)},${y(p.lower)}`);}}if(upper.length>1)root.append(svg("polygon",{points:upper.concat(lower).join(" "),fill:"#ede6fb",opacity:"0.85"}));}
    for(const s of series){let path="",open=false;for(let i=0;i<rows.length;i++){const value=numeric(rows[i][s.key]);if(value===null){open=false;continue;}path+=(open?" L ":" M ")+x(i)+" "+y(value);open=true;}if(path)root.append(svg("path",{d:path,fill:"none",stroke:s.color||"#8061d4","stroke-width":2.6,"stroke-linecap":"round","stroke-linejoin":"round",...(s.dashed?{"stroke-dasharray":"6 5"}:{})}));for(let i=0;i<rows.length;i++){const value=numeric(rows[i][s.key]);if(value===null)continue;const point=svg("circle",{cx:x(i),cy:y(value),r:rows.length<15?3.4:2.5,fill:"#fff",stroke:s.color||"#8061d4","stroke-width":1.7});const tip=svg("title");tip.textContent=rows[i].date+" · "+s.label+"："+count(value);point.append(tip);root.append(point);}}
    target.append(root);
  }

  const playFlows={install_events:"安装事件",update_events:"更新事件",uninstall_events:"卸载事件",downloads:"用户安装（旧报表字段）",device_downloads:"设备安装（旧报表字段）",uninstalls:"设备卸载（旧报表字段）",updates:"设备更新（旧报表字段）"};
  const playSnapshots={current_user_installs:"当前安装用户",current_device_installs:"当前安装设备",active_device_installs:"活跃设备安装量（非游戏日活）",total_user_installs:"累计用户安装"};
  const playDimensions={country:"国家与地区",language:"商店报告语言",app_version:"应用版本"};
  const playNotes={
    "Official Google Play reports use America/Los_Angeles report dates and are delayed, not realtime.":"Google Play 官方报表按太平洋时间归日，通常延迟 3–7 天更新。",
    "Daily User Installs is the Google user-install measure, not first-ever downloads or app opens.":"用户安装采用 Google 的 Daily User Installs 口径；不等同于首次新增用户，也不代表打开 App 的人数。",
    "Install, update and uninstall events are independent from legacy user/device counts. Install events can include repeat installations; updates are not downloads.":"安装、更新、卸载事件独立于旧用户／设备安装字段。安装事件可能包括重复安装，更新不等于下载。",
    "A blank language in the original Google report is shown as Not reported, never inferred.":"原始报表未提供语言时显示未报告，不推测玩家语言。",
    "Installed-base metrics are latest snapshots, not daily active players. This export contains no gameplay DAU.":"安装存量按最新日期的快照展示；本安装报表不提供每日游戏玩家或 App 打开人数。",
    "Official reports do not separate the application internal test-account ledger. Missing or suppressed values stay unknown.":"官方安装数据不能按后台测试账号账本拆分。缺失或因隐私门槛隐藏的值保持不可用，不估算补齐。",
    "Country and language are Google report dimensions; no city, age or player identity is inferred.":"国家和语言使用 Google 报告提供的维度，不推算城市、年龄或个人身份。",
    "Automatic refresh rechecks current and previous month. Older uncovered dates stay empty.":"来源同步检查本月和上月报表；更早尚未覆盖的日期保持为空。"
  };
  const playPrivateIds=["google-play-metrics","google-play-chart","google-play-snapshots","google-play-countries","google-play-languages","google-play-versions","google-play-breakdown-table","google-play-daily-table","google-play-source","google-play-reports-table","google-play-notes","google-play-coverage","google-play-breakdown-note"];
  let playRequest=0,playSyncRequest=0;
  function googlePlayAllowed(data=state.data){return !!data&&["all","android"].includes(data.filters?.platform||"all")&&data.filters?.environment!=="test";}
  function currentGooglePlay(){return googlePlayAllowed()&&state.googlePlay?.days===state.data?.days?state.googlePlay:null;}
  function officialGooglePlayForStore(){const data=currentGooglePlay();return data&&(data.series.length||data.reports.length)?data:null;}
  function googlePlayTotal(key){return list(currentGooglePlay()?.totals).find(row=>row.metric===key)?.value??null;}
  function googlePlaySource(){const d=currentGooglePlay();if(!d)return null;return {id:"google_play_downloads",status:({no_reports:"awaiting_report",syncing:"collecting"})[d.source.status]||d.source.status,latest_report_date:d.source.latest_report_date,latest_event_at:d.source.last_success_at,updated_at:d.source.last_attempt_at};}
  function effectiveSources(){return list(state.data?.sources).map(source=>source.id==="google_play_downloads"?(googlePlaySource()||source):source);}
  function combinedStoreDownloads(){if(!officialGooglePlayForStore())return state.data?.kpis?.store_downloads??null;const values=[googlePlayTotal("downloads")];if(state.data?.filters?.platform!=="android")values.push(list(state.data?.stores?.totals).find(row=>row.source==="apple"&&row.metric==="downloads"&&!row.currency)?.value??null);return values.some(present)?total(values):null;}
  function playValue(value){return value===null||(typeof value==="number"&&Number.isFinite(value)&&value>=0);}
  function validGooglePlayDashboard(data,days){
    const iso=value=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value);
    if(data?.ok!==true||data.schema_version!==1||data.days!==days||data.source?.package_name!=="com.playviralquiz.mobile"||data.source.timezone!=="America/Los_Angeles"||!data.coverage||!["not_connected","connected","syncing","error","no_reports"].includes(data.source.status))return false;
    if(!["totals","snapshots","series","breakdowns","reports","notes"].every(key=>Array.isArray(data[key]))||data.series.length>days*(Object.keys(playFlows).length+Object.keys(playSnapshots).length)||data.breakdowns.length>100000)return false;
    if(!iso(data.coverage.start_date)||!iso(data.coverage.end_date)||data.coverage.start_date>data.coverage.end_date)return false;
    if(data.totals.some(row=>!row||!Object.hasOwn(playFlows,row.metric)||row.aggregation!=="sum"||!playValue(row.value)))return false;
    if(data.snapshots.some(row=>!row||!Object.hasOwn(playSnapshots,row.metric)||row.aggregation!=="latest"||!iso(row.date)||!playValue(row.value)))return false;
    const cells=new Set();
    for(const row of data.series){if(!row||!iso(row.date)||row.date<data.coverage.start_date||row.date>data.coverage.end_date||!Object.hasOwn({...playFlows,...playSnapshots},row.metric)||!playValue(row.value)||cells.has(row.date+"/"+row.metric))return false;cells.add(row.date+"/"+row.metric);}
    return data.breakdowns.every(row=>row&&Object.hasOwn(playDimensions,row.dimension)&&typeof row.key==="string"&&playValue(row.value)&&((Object.hasOwn(playFlows,row.metric)&&row.aggregation==="sum")||(Object.hasOwn(playSnapshots,row.metric)&&row.aggregation==="latest"&&iso(row.date))))&&data.notes.every(note=>typeof note==="string");
  }
  function googlePlayDaily(data){
    if(!data)return [];
    const cells=new Map();for(const row of data.series){if(!cells.has(row.date))cells.set(row.date,{date:row.date,reported:true});cells.get(row.date)[row.metric]=row.value;}
    const rows=[],start=Date.parse(data.coverage.start_date+"T00:00:00Z"),end=Date.parse(data.coverage.end_date+"T00:00:00Z");
    for(let timestamp=start;timestamp<=end&&rows.length<90;timestamp+=86400000){const day=new Date(timestamp).toISOString().slice(0,10);rows.push({date:day,...Object.fromEntries(Object.keys(playFlows).map(key=>[key,null])),...cells.get(day)});}
    return rows;
  }
  function googlePlayErrorText(error){const code=typeof error==="string"?error:error?.code;return ({provider_not_configured:"Google Play 报表连接尚未配置。",provider_credentials_unavailable:"Google 暂未签发报表访问凭证，请检查服务端连接。",reports_permission_denied:"Google 暂未允许读取官方报表。请核对账号级报表只读权限；刚更新的权限最多可能需要 48 小时生效。后台会按计划再次检查。",reports_unavailable:"Google 报表服务暂时无法响应，请稍后同步。",report_too_large:"官方报表超出本次处理范围，请检查报表同步服务。",invalid_report:"官方报表格式未通过检查，已有成功数据保留。",invalid_provider_response:"Google 返回的数据未通过检查，已有成功数据保留。",report_changed:"Google 正在更新报表，请稍后重新同步。",stale_report_generation:"已有更新版本的报表，本次未覆盖新数据。",sync_in_progress:"另一次 Google Play 同步正在进行，请稍后刷新。",sync_lease_expired:"本次同步已过期，请重新同步。",rate_limited:"同步请求较多，请稍后再试。",service_unavailable:"Google Play 数据服务暂时不可用，请稍后再试。"})[code]||"暂时无法读取 Google Play 报表，请刷新或稍后再试。";}
  function clearGooglePlay(){
    ++playRequest;++playSyncRequest;state.googlePlay=null;state.googlePlayLoading=false;state.googlePlaySyncing=false;state.googlePlayError="";state.googlePlaySyncMessage="";
    for(const id of playPrivateIds)$(id)?.replaceChildren();
    if($("google-play-content"))$("google-play-content").hidden=true;
    if($("google-play-status"))$("google-play-status").textContent="登录后读取官方报告及同步状态。";
    if($("google-play-badge")){$("google-play-badge").textContent="等待读取";$("google-play-badge").className="badge neutral";}
    if($("google-play-sync"))$("google-play-sync").disabled=true;
  }
  function renderGooglePlayBreakdowns(){
    const d=currentGooglePlay(),selected=$("google-play-breakdown-metric").value,key=Object.hasOwn(playFlows,selected)||Object.hasOwn(playSnapshots,selected)?selected:"install_events";
    if(!d)return;
    const snapshot=Object.hasOwn(playSnapshots,key),metricLabel=playFlows[key]||playSnapshots[key];
    const rows=d.breakdowns.filter(row=>row.metric===key&&row.aggregation===(snapshot?"latest":"sum")).sort((a,b)=>(numeric(b.value)??-1)-(numeric(a.value)??-1));
    const label=row=>row.dimension==="country"?country(row.key):row.dimension==="language"?(row.key==="__not_reported__"?"未报告":language(row.key.replaceAll("_","-"))):row.key;
    for(const [dimension,id] of [["country","google-play-countries"],["language","google-play-languages"],["app_version","google-play-versions"]])bars(id,rows.filter(row=>row.dimension===dimension),{label,value:row=>row.value,note:row=>(snapshot?"报告日 "+row.date:count(row.reported_days)+" 个报告日")+" · "+metricLabel,emptyTitle:"此维度暂不可用",emptyDetail:"等待 Google 提供该维度的官方报表。",limit:10});
    $("google-play-breakdown-note").textContent=(snapshot?"各维度最新快照的":"所选期间的")+metricLabel+"分布 · 图表展示前 10 项，完整数据见下表；各维度覆盖天数可能不同。";
    table("google-play-breakdown-table",["维度","分类",metricLabel,snapshot?"报告日期":"报告天数"],rows.map(row=>[playDimensions[row.dimension],label(row),count(row.value),snapshot?row.date:count(row.reported_days)]),"尚无维度报表");
  }
  function renderGooglePlay(){
    const allowed=googlePlayAllowed(),d=currentGooglePlay(),source=d?.source,status=$("google-play-status"),indicator=$("google-play-badge");
    $("google-play-content").hidden=!allowed||!d;$("google-play-sync").disabled=!allowed||state.googlePlayLoading||state.googlePlaySyncing;
    $("google-play-export").disabled=!allowed||!d;
    if(!allowed){
      for(const id of playPrivateIds)$(id)?.replaceChildren();
      status.textContent=state.data?.filters?.environment==="test"?"当前是测试视图。官方安装报表无法按购买测试环境拆分，因此不在此视图展示。":"当前筛选为网站或 iOS。切换到 Android 或全部平台可查看 Google Play 官方报表。";
      indicator.textContent="不适用当前筛选";indicator.className="badge neutral";return;
    }
    const names={not_connected:["待连接","neutral"],connected:["官方报表已接入","green"],syncing:["正在同步","blue"],error:["同步待恢复","amber"],no_reports:["等待官方报表","amber"]},statusInfo=names[source?.status]||["等待读取","neutral"];
    indicator.textContent=statusInfo[0];indicator.className="badge "+statusInfo[1];
    const activeMessage=state.googlePlaySyncing?"正在刷新已同步的报表…":state.googlePlayLoading?"正在读取 Google Play 官方数据…":"";
    status.textContent=activeMessage||state.googlePlayError||state.googlePlaySyncMessage||(source?.last_error?googlePlayErrorText(source.last_error):d?source.status==="no_reports"?"已检查来源，Google 尚未提供可用报表。缺少报表不代表零下载。":source.status==="not_connected"?"尚未收到成功同步记录。系统会按计划检查官方报表。":"已读取后台保存的官方报表。":"等待连接 Google Play 数据服务。");
    $("google-play-scope").textContent="范围：Google Play Android 全部官方安装数据。正式／测试购买筛选不能拆分商店安装；这里不提供正式下载与测试下载的分列。";
    if(!d)return;
    const c=d.coverage,flow=key=>d.totals.find(row=>row.metric===key),note=key=>{const item=flow(key);return item?"有数值 "+count(item.known_days)+" / "+count(item.reported_days)+" 个报告日 · 空值会使合计不可用":"等待此指标的官方报告";};
    $("google-play-coverage").textContent=c.start_date+" 至 "+c.end_date+"（太平洋时间） · 已收到 "+count(c.reported_days)+" / "+count(c.requested_days)+" 个报告日 · 用户安装有数值 "+count(c.known_download_days)+" 天"+(present(c.known_install_event_days)?" · 安装事件有数值 "+count(c.known_install_event_days)+" 天":"")+"。所选期间可能尚不完整。";
    metrics("google-play-metrics",Object.entries(playFlows).map(([key,label])=>["期间"+label,count(flow(key)?.value),note(key),key==="downloads"?"⇩":"◇"]));
    const rows=googlePlayDaily(d);
    chart("google-play-chart",rows,d.series.some(r=>["install_events","update_events","uninstall_events"].includes(r.metric))?[{key:"install_events",label:"安装事件",color:"#8061d4"},{key:"update_events",label:"更新事件",color:"#699fda"},{key:"uninstall_events",label:"卸载事件",color:"#50a98e"}]:[{key:"downloads",label:"用户安装",color:"#8061d4"},{key:"device_downloads",label:"设备安装",color:"#699fda"},{key:"uninstalls",label:"设备卸载",color:"#50a98e"}],{emptyTitle:"等待 Google 发布安装日报",emptyDetail:"官方报表一般延迟 3–7 天；尚无数据时不绘制预测或零值。"});
    metrics("google-play-snapshots",Object.entries(playSnapshots).map(([key,label])=>{const row=d.snapshots.find(item=>item.metric===key);return [label,count(row?.value),row?"报告日 "+row.date+" · 当日快照":"尚无此指标的有效报告日","◎"];}));
    renderGooglePlayBreakdowns();
    table("google-play-daily-table",["日期（太平洋）",...Object.values(playFlows),"报告状态"],rows.slice().reverse().map(row=>[row.date,...Object.keys(playFlows).map(key=>count(row[key])),!row.reported?"等待报告":Object.keys(playFlows).every(key=>present(row[key]))?"已收到":"部分指标不可用"]),"暂无官方日报");
    definitions("google-play-source",[["数据来源","Google Play 官方安装统计"],["应用",source.package_name],["来源时区",source.timezone],["最新报告日期",source.latest_report_date||"尚未收到"],["距最新报告",present(source.report_lag_days)?count(source.report_lag_days)+" 天":"待来源返回日期"],["上次同步成功",source.last_success_at?date(source.last_success_at):"尚无成功同步"],["上次同步尝试",source.last_attempt_at?date(source.last_attempt_at):"尚未同步"],["后台读取时间",date(d.generated_at)]]);
    table("google-play-reports-table",["报告月份","报表维度","最近来源更新","数据行数"],d.reports.map(report=>[report.report_month,playDimensions[report.dimension]||(report.dimension==="total"?"全部汇总":report.dimension),date(report.updated_at),count(report.row_count)]),"尚未保存官方报表");
    $("google-play-notes").replaceChildren(...d.notes.map(note=>el("li",playNotes[note]||note)));
  }
  function refreshGooglePlayViews(){if(!state.data)return;renderGooglePlay();renderStores();renderOverview();renderSources();}
  async function loadGooglePlay(read=authenticated){
    if(!state.data)return;
    if(!googlePlayAllowed()){++playRequest;state.googlePlayLoading=false;renderGooglePlay();return;}
    const privacyEpoch=state.privacyEpoch,request=++playRequest,days=state.data.days;
    const current=()=>!!state.data&&privacyEpoch===state.privacyEpoch&&request===playRequest&&days===state.data.days&&googlePlayAllowed();
    state.googlePlayLoading=true;state.googlePlayError="";renderGooglePlay();
    try{const response=await read({action:"dashboard",days},"google-play-reports");if(!current())return;if(!validGooglePlayDashboard(response,days))throw Error("invalid_google_play_response");state.googlePlay=response;}
    catch(error){if(!current())return;if([401,403].includes(error.status)||error.message==="session_changed"){clearPrivate();access("需要重新验证管理权限","请使用已授权的管理员账户登录。",true,true);return;}state.googlePlayError=googlePlayErrorText(error)+(currentGooglePlay()?" 当前保留上次成功读取的数据。":"");}
    finally{if(current()){state.googlePlayLoading=false;refreshGooglePlayViews();}}
  }
  async function syncGooglePlay(read=authenticated){
    if(!googlePlayAllowed()||state.googlePlaySyncing)return;
    const privacyEpoch=state.privacyEpoch,request=++playSyncRequest;
    const current=()=>!!state.data&&privacyEpoch===state.privacyEpoch&&request===playSyncRequest;
    state.googlePlaySyncing=true;state.googlePlayError="";state.googlePlaySyncMessage="";renderGooglePlay();
    try{await loadGooglePlay(read);if(current()&&!state.googlePlayError)state.googlePlaySyncMessage="已刷新后台报表显示。Google 官方报表由系统每天自动同步四次，来源数据可能延迟。";}
    catch(error){if(!current())return;if([401,403].includes(error.status)||error.message==="session_changed"){clearPrivate();access("需要重新验证管理权限","请使用已授权的管理员账户登录。",true,true);return;}state.googlePlayError=googlePlayErrorText(error);}
    finally{if(current()){state.googlePlaySyncing=false;renderGooglePlay();}}
  }
  function exportGooglePlay(){
    const d=currentGooglePlay();if(!d)return;
    const rows=[["source","package_name","report_date","metric","value","aggregation","dimension","dimension_key","source_timezone","last_success_at"]];
    for(const row of d.series)rows.push(["google_play",d.source.package_name,row.date,row.metric,row.value,Object.hasOwn(playSnapshots,row.metric)?"daily_snapshot":"daily_value",row.dimension,"",d.source.timezone,d.source.last_success_at]);
    for(const row of d.breakdowns)rows.push(["google_play",d.source.package_name,row.date??d.coverage.start_date+"/"+d.coverage.end_date,row.metric,row.value,row.aggregation,row.dimension,row.key,d.source.timezone,d.source.last_success_at]);
    downloadCSV("ViralQuiz_Google_Play_Report.csv",rows);toast("已导出官方安装与分布报表；空值保留为空，来源时区单独标注。");
  }

  const gameplayPrivateIds=["android-gameplay-metrics","android-gameplay-chart","android-gameplay-coverage","android-gameplay-daily-table"];
  let gameplayRequest=0;
  function currentGameplay(){const d=state.gameplay;return googlePlayAllowed()&&d?.days===state.data?.days&&d.filters?.platform==="android"&&d.filters?.environment===state.data?.filters?.environment?d:null;}
  function clearGameplay(){++gameplayRequest;state.gameplay=null;state.gameplayLoading=false;state.gameplayError="";for(const id of gameplayPrivateIds)$(id)?.replaceChildren();if($("android-gameplay-panel"))$("android-gameplay-panel").hidden=true;if($("android-gameplay-status"))$("android-gameplay-status").textContent="等待读取游戏记录。";}
  function validGameplay(data,days,environment){
    const keys=["active_players","rounds","completed_rounds","daily_sessions","training_sessions"];
    return data?.ok===true&&data.schema_version===1&&data.timezone==="UTC"&&data.days===days&&data.filters?.platform==="android"&&data.filters?.environment===environment&&data.measurement?.basis==="verified_account_game_starts"&&data.measurement.platform_basis==="request_origin"&&data.measurement.platform_attested===false&&data.kpis&&keys.every(key=>playValue(data.kpis[key]))&&data.coverage&&Array.isArray(data.daily)&&data.daily.length<=days&&new Set(data.daily.map(row=>row?.date)).size===data.daily.length&&data.daily.every(row=>row&&/^\d{4}-\d{2}-\d{2}$/.test(row.date)&&keys.every(key=>playValue(row[key])));
  }
  function renderAndroidGameplay(){
    const allowed=googlePlayAllowed(),d=currentGameplay(),status=$("android-gameplay-status");$("android-gameplay-panel").hidden=!allowed;
    if(!allowed){for(const id of gameplayPrivateIds)$(id)?.replaceChildren();status.textContent="当前筛选不展示 Android 游戏记录。";return;}
    status.textContent=state.gameplayLoading?"正在读取 Android 游戏开始记录…":state.gameplayError||(!d?"等待游戏数据服务。":!d.measurement.capture_started_at?"平台标记尚未开始采集；历史 Android 玩家数不可用。":"已读取 Android 游戏记录 · 更新于 "+date(d.generated_at));
    if(!d){for(const id of gameplayPrivateIds)$(id)?.replaceChildren();return;}
    const starts=row=>[row.rounds,row.daily_sessions,row.training_sessions].every(present)?total([row.rounds,row.daily_sessions,row.training_sessions]):null;
    const captured=!!d.measurement.capture_started_at,rows=captured?d.daily.map(row=>({...row,game_starts:starts(row)})):[],today=String(d.generated_at).slice(0,10),todayRow=rows.find(row=>row.date===today),k=d.kpis;
    metrics("android-gameplay-metrics",[["期间游戏玩家",captured?count(k.active_players):"—","期间内开始过游戏的已验证账号","◎"],["今日游戏玩家",captured?count(todayRow?.active_players):"—","UTC 今日截至最近读取 · 未结束","◇"],["期间开始局数",captured?count(starts(k)):"—","普通游戏、每日挑战与训练合计","⌁"],["近 5 分钟活跃",captured?count(k.online_players):"—","收到普通游戏心跳的账号","◷"]]);
    chart("android-gameplay-chart",rows,[{key:"active_players",label:"每日游戏玩家",color:"#8061d4"},{key:"game_starts",label:"开始局数",color:"#50a98e"}],{emptyTitle:"等待可识别平台的游戏记录",emptyDetail:"采集开始前的 Android 数据保留为空；历史平台未知的玩家不会补算到这里。"});
    $("android-gameplay-coverage").textContent=(d.filters.environment==="live"?"已排除后台登记的测试账号。":"当前包含正式与测试账号。")+(captured?"平台标记从 "+date(d.measurement.capture_started_at)+" 开始采集。":"尚无平台采集开始时间。")+" 所选期间的全平台记录中，已标记 "+count(d.coverage.tagged_game_starts)+" 局，平台未知 "+count(d.coverage.unknown_game_starts)+" 局；未知记录未计入 Android 人数。采集首日和今日可能不完整，0 表示已采集范围内没有收到记录。";
    table("android-gameplay-daily-table",["日期（UTC）","每日玩家","普通游戏开始","普通游戏完成","每日挑战","训练局数","覆盖状态"],d.daily.slice().reverse().map(row=>[row.date,...["active_players","rounds","completed_rounds","daily_sessions","training_sessions"].map(key=>captured?count(row[key]):"—"),!captured||row.active_players===null?"历史平台不可用":row.complete?"完整采集日":"当日 / 采集首日不完整"]),"尚无游戏统计");
  }
  async function loadGameplay(read=authenticated){
    if(!state.data)return;
    if(!googlePlayAllowed()){++gameplayRequest;state.gameplayLoading=false;renderAndroidGameplay();return;}
    const privacyEpoch=state.privacyEpoch,request=++gameplayRequest,days=state.data.days,environment=state.data.filters?.environment||"live";
    const current=()=>!!state.data&&privacyEpoch===state.privacyEpoch&&request===gameplayRequest&&state.data.days===days&&state.data.filters?.environment===environment&&googlePlayAllowed();
    state.gameplayLoading=true;state.gameplayError="";renderAndroidGameplay();
    try{const response=await read({action:"gameplay_metrics",days,platform:"android",environment});if(!current())return;if(!validGameplay(response,days,environment))throw Error("invalid_gameplay_response");state.gameplay=response;}
    catch(error){if(!current())return;if([401,403].includes(error.status)||error.message==="session_changed"){clearPrivate();access("需要重新验证管理权限","请使用已授权的管理员账户登录。",true,true);return;}state.gameplayError="Android 游戏数据暂时无法读取，Google Play 安装报表仍可独立查看。"+(currentGameplay()?" 当前保留上次成功读取的游戏数据。":"");}
    finally{if(current()){state.gameplayLoading=false;renderAndroidGameplay();}}
  }

  function sourceBy(id) {return effectiveSources().find(x=>x.id===id)||{id,status:"not_connected"};}
  function renderSources() {const summary=$("source-summary"),all=$("sources-list");summary.replaceChildren();all.replaceChildren();const sources=effectiveSources();for(const s of sources){const info=sourceInfo[s.id]||{name:s.id,glyph:"◇",description:"以此来源已接收的真实记录为准。",timing:"以最近记录为准",coverage:"未提供"};if(["player_activity","web_traffic","google_play_downloads","apple_downloads"].includes(s.id)){const row=el("div",undefined,"source-row"),identity=el("div"),words=el("span");words.append(el("strong",info.name),el("small",s.latest_report_date?"报告截至 "+s.latest_report_date:s.latest_event_at?"最近记录 "+date(s.latest_event_at,true):"暂未收到数据"));identity.append(el("span",info.glyph,"source-glyph"),words);row.append(identity,badge(s.status));summary.append(row);}const card=el("article",undefined,"card source-card"),heading=el("div",undefined,"card-heading"),intro=el("div");intro.append(el("h2",info.name));heading.append(intro,badge(s.status));card.append(heading,el("p",info.description,"source-description"));const meta=el("dl",undefined,"source-meta");for(const [key,val] of [["更新方式",info.timing],["覆盖范围",info.coverage],["最新记录",s.latest_event_at?date(s.latest_event_at):"尚未收到"],["报告日期",s.latest_report_date||"尚未导入"],["连接更新",s.updated_at?date(s.updated_at):"以服务记录为准"]])meta.append(el("dt",key),el("dd",val));card.append(meta);all.append(card);}}
  function renderOverview() {const d=state.data,k={...d.kpis,store_downloads:combinedStoreDownloads()},b=d.breakdowns||{};metrics("overview-metrics",[["活跃玩家",count(k.active_players),"所选期间 · 开始过游戏的账号","◎"],["已完成游戏",count(k.completed_rounds),"完成率 "+percent(k.completion_rate),"◇"],["已验证订单",count(k.paid_orders),({live:"正式订单记录",test:"测试订单记录",all:"全部订单记录"})[d.filters?.environment]||"按购买环境筛选","▤"],["商店安装 / 首次下载",count(k.store_downloads),k.store_downloads===null?"等待官方下载报表":"已导入报告日的合计，可能不完整","⇩"]]);chart("overview-chart",list(d.series),[{key:"active_players",label:"活跃玩家",color:"#8061d4"},{key:"completed_rounds",label:"完成局数",color:"#50a98e"}]);bars("top-games",b.categories,{label:r=>categories[r.key]||r.key,value:r=>r.rounds,note:r=>"完成 "+count(r.completed_rounds)+" 局 · "+duration(r.active_seconds),limit:5,emptyTitle:"等待玩家开始游戏",emptyDetail:"有真实游玩记录后，这里会显示最受欢迎的类型。"});const connected=effectiveSources().filter(s=>["connected","collecting","manual_import"].includes(s.status)).length;$("overview-headline").textContent=connected+" 个数据来源已连接或开始采集";$("overview-summary").textContent="近 "+d.days+" 天 · "+(present(k.active_players)?count(k.active_players)+" 位活跃玩家":"该平台历史活跃无法拆分")+" · "+count(k.paid_orders)+" 笔已验证购买记录";const notes=[];if(d.filters?.environment==="test")notes.push(["当前查看测试交易","这些购买用于验证功能，不计入正式收入。"]);if(!present(k.store_downloads))notes.push(["商店下载等待官方报告","在“商店与下载”查看来源状态与最新报告日期；未收到数据不代表零下载。"]);if(!d.purchases?.amounts_available)notes.push(["收入金额等待财务报表","购买数量已经可以统计，金额不会用商品标价推算。"]);const pending=total(list(d.operations?.feedback).filter(f=>!['resolved','closed'].includes(f.status)).map(f=>f.count));if(pending)notes.push([count(pending)+" 条玩家反馈需要关注","进入题库审核与反馈页面，查看并处理。"]);if(!notes.length)notes.push(["继续观察新增与完成率","把趋势变化与更新日期一起看，更容易判断改动的效果。"]);const target=$("attention-list");target.replaceChildren();notes.slice(0,3).forEach(([title,detail],i)=>{const row=el("div",undefined,"attention-item"),body=el("div");body.append(el("strong",title),el("p",detail));row.append(el("span",i+1,"attention-number"),body);target.append(row);});}
  function renderWebsiteCountries(data) {
    const picker=$("website-countries-day"), status=$("website-countries-status");
    const report=data.website_countries, filters=data.filters||{};
    const eligible=["all","web"].includes(filters.platform)&&["all","live"].includes(filters.environment);
    const available=eligible&&data.coverage?.website_countries_available===true&&report?.property_id==="571844680";
    const rows=available?list(report.rows):[];
    const selected=picker.value;
    picker.replaceChildren();
    picker.disabled=true;
    if(!rows.length){
      status.textContent=eligible?"所选时段暂无可核验的 GA4 报告。":"请选择网站或全部平台，并切换到正式交易或全部交易。";
      table("website-countries-table",[],[],"暂无国家数据，访问量未知");
      return;
    }
    // Use the property's original calendar dates. Do not shift them into UTC or sum users.
    const days=[...new Set(rows.map(row=>row?.date))].sort().reverse();
    const seen=new Set();
    const valid=n=>Number.isSafeInteger(n)&&n>=0;
    const validDay=value=>typeof value==="string"&&/^\d{4}-\d\d-\d\d$/.test(value)&&
      Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
    if(typeof report.timezone!=="string"||!report.timezone.trim()||report.latest_report_date!==days[0]||
       !days.every(validDay)||rows.some(row=>{
      const key=row?.date+"/"+row?.country_code;
      if(!/^(?:[A-Z]{2}|unknown)$/.test(row?.country_code)||
         !valid(row.sessions)||!valid(row.active_users)||seen.has(key))return true;
      seen.add(key);
      return false;
    })){
      status.textContent="报告日期、时区或国家明细有待核验。";
      table("website-countries-table",[],[],"国家数据暂不可用");
      return;
    }
    const day=days.includes(selected)?selected:days[0];
    for(const value of days){const option=el("option",value);option.value=value;picker.append(option);}
    picker.disabled=false;
    picker.value=day;
    status.textContent="报告时区 "+report.timezone+" · 最新报告日 "+days[0]+" · 最近导入 "+date(report.last_imported_at);
    table("website-countries-table",["报告日","国家或地区","会话","活跃用户"],
      rows.filter(row=>row.date===day).map(row=>[day,country(row.country_code),count(row.sessions),count(row.active_users)]));
  }
  function renderTraffic() {const d=state.data,k=d.kpis||{},b=d.breakdowns||{};metrics("traffic-metrics",[["页面浏览",count(k.page_views),"本网站收到的页面访问记录","⌁"],["浏览会话",count(k.traffic_sessions),"同一标签页会话 · 不是独立人数","◎"],["近 5 分钟活跃",count(k.online_players),"收到游戏记录的账号","◇"],["平均每位活跃玩家",duration(k.average_active_seconds),"所选期间的累计前台活跃时长","◷"]]);$("traffic-coverage").textContent=(d.coverage?.traffic_since?"网站访问从 "+date(d.coverage.traffic_since)+" 开始采集，之前的日期保留为空。":"网站访问正在等待采集启用。")+(d.coverage?.email_signin_since?" 邮箱验证事件从 "+date(d.coverage.email_signin_since)+" 开始采集，首日可能不完整。":" 邮箱登录事件尚未启用。")+(d.coverage?.web_gameplay_since?" 网站试玩来源标记从 "+date(d.coverage.web_gameplay_since)+" 开始，首日可能不完整。":" 网站试玩来源标记尚未启用。");const visitors=state.trafficMetric==="visits";chart("traffic-chart",list(d.series),visitors?[{key:"page_views",label:"页面浏览",color:"#8061d4"},{key:"traffic_sessions",label:"浏览会话",color:"#50a98e"}]:[{key:"active_players",label:"活跃玩家",color:"#8061d4"},{key:"rounds",label:"开始局数",color:"#50a98e"}]);const legend=$("traffic-legend");legend.replaceChildren(el("span",visitors?"页面浏览":"活跃玩家","legend-purple"),el("span",visitors?"浏览会话":"开始局数","legend-green"));bars("page-breakdown",b.pages,{label:r=>pages[r.key]||r.key,emptyTitle:"等待页面访问",emptyDetail:"启用采集后才会生成页面排名。"});bars("platform-breakdown",b.platforms,{label:r=>platforms[r.key]||r.key,note:()=>"页面访问记录"});table("traffic-table",["日期（UTC）","页面浏览","网站浏览会话","访问后邮箱登录账户","网站试玩账户","新增账号（全平台）","完成局数（全平台）"],list(d.series).slice().reverse().map(r=>[r.date+(r.complete===false?" · 可能不完整":""),count(r.page_views),count(r.traffic_sessions),count(r.website_email_signins),count(r.website_game_players),count(r.new_accounts),count(r.completed_rounds)]));}
  function storeTotal(source,metric) {if(source==="google_play"&&officialGooglePlayForStore())return googlePlayTotal(metric);return list(state.data?.stores?.totals).find(r=>r.source===source&&r.metric===metric&&!r.currency)?.value??null;}
  function storeExportRecords(){
    const official=officialGooglePlayForStore(),platform=state.data?.filters?.platform||"all";
    if(state.data?.filters?.environment==="test"||platform==="web")return [];
    const records=list(state.data?.stores?.series).filter(row=>(!official||row.source!=="google_play")&&(row.source!=="google_play"||googlePlayAllowed())&&(row.source!=="apple"||["all","ios"].includes(platform)));
    if(official)records.push(...official.series.map(row=>({...row,source:"google_play"})));
    return records;
  }
  function storeSeriesRecords(){return storeExportRecords().filter(row=>row.metric==="downloads"&&!row.currency);}
  function renderStores() {
    const container=$("store-cards"),official=officialGooglePlayForStore();container.replaceChildren();
    const platform=state.data?.filters?.platform||"all",allowed=state.data?.filters?.environment!=="test";
    for(const source of ["google_play","apple"]){
      if(!allowed||(source==="google_play"&&!googlePlayAllowed())||(source==="apple"&&!["all","ios"].includes(platform)))continue;
      const s=sourceBy(source==="google_play"?"google_play_downloads":"apple_downloads"),card=el("article",undefined,"card store-card"),top=el("div",undefined,"store-top"),name=el("div");
      name.append(el("h2",providerNames[source]),el("small",source==="google_play"?"Android 应用":"iPhone 与 iPad 应用"));top.append(el("span",source==="google_play"?"G":"A","store-logo "+(source==="apple"?"apple":"")),name,badge(s.status));
      const kp=el("div",undefined,"store-kpi"),keys=source==="google_play"?[["用户安装","downloads"],["设备安装","device_downloads"]]:[["首次下载","downloads"],["重新下载","redownloads"]];
      for(const [label,key] of keys){const item=el("div");item.append(el("strong",count(storeTotal(source,key))),el("span",label));kp.append(item);}
      const origin=source==="google_play"&&official?"官方同步报表":"手动导入报表";
      card.append(top,kp,el("p",s.latest_report_date?origin+" · 最近报告："+s.latest_report_date+" · 仅汇总已收到日期，可能不是完整期间":"尚无官方报告。未接入不代表零下载。","store-footnote"));container.append(card);
    }
    const records=storeSeriesRecords(),knownDates=[...new Set(records.map(row=>row.date))].sort(),days=[];
    if(knownDates.length){for(let value=new Date(knownDates[0]+"T00:00:00Z").getTime();value<=new Date(knownDates.at(-1)+"T00:00:00Z").getTime()&&days.length<90;value+=86400000)days.push(new Date(value).toISOString().slice(0,10));}
    chart("store-chart",days.map(day=>({date:day,google:records.find(row=>row.date===day&&row.source==="google_play")?.value??null,apple:records.find(row=>row.date===day&&row.source==="apple")?.value??null})),[{key:"google",label:"Google Play 用户安装",color:"#8061d4"},{key:"apple",label:"App Store 首次下载",color:"#699fda"}],{emptyTitle:"当前范围暂无官方下载报告",emptyDetail:"商店报告保留各自来源日期；缺失数据不补成零。"});
    const breakdowns=allowed&&platform!=="web"?list(state.data.stores?.breakdowns).filter(row=>row.dimension==="country"&&row.metric==="downloads"&&(!official||row.source!=="google_play")&&(row.source!=="google_play"||googlePlayAllowed())):[];
    if(official)breakdowns.push(...official.breakdowns.filter(row=>row.dimension==="country"&&row.metric==="downloads"&&row.aggregation==="sum").map(row=>({...row,source:"google_play"})));
    bars("store-country-breakdown",breakdowns.sort((a,b)=>(numeric(b.value)??-1)-(numeric(a.value)??-1)),{label:row=>country(row.key)+" · "+(providerNames[row.source]||row.source),emptyTitle:"暂无下载地区报告",emptyDetail:"国家或地区来自官方商店报表。"});
    renderGooglePlay();renderAndroidGameplay();
  }
  function renderAudience() {const d=state.data,b=d.breakdowns||{},age=list(b.ages),known=total(age.filter(r=>r.key!=="unknown").map(r=>r.value)),all=total(age.map(r=>r.value)),langs=list(b.languages);metrics("audience-metrics",[["已验证账号",count(d.kpis?.accounts),"账户总量，不等于下载量","◎"],["期间新增账号",count(d.kpis?.new_accounts),"所选期间内注册","◇"],["已声明年龄",d.filters?.platform==="all"?count(known):"—","年龄覆盖率 "+(all?percent(known/all*100):"—"),"◷"],["已观测语言",count(new Set(langs.filter(r=>r.key!=="unknown").map(r=>r.key)).size),"游戏会话与访问记录","⌘"]]);bars("country-breakdown",b.countries,{label:r=>country(r.key),emptyTitle:"暂无玩家地区记录",emptyDetail:"不根据界面语言或网站访问地区推断玩家所在国家。"});const basis={daily_sessions:"每日挑战会话",training_sessions:"训练会话",page_views:"页面访问"};bars("language-breakdown",langs,{label:r=>language(r.key),note:r=>(basis[r.basis]||"已记录的使用事件")+" · 不是独立玩家数",emptyTitle:"等待语言记录"});bars("age-breakdown",age,{label:r=>ages[r.key]||r.key,note:()=>"已验证账号 · 自行声明"});definitions("audience-coverage",[["年龄已声明 / 已验证账号",d.filters?.platform==="all"?count(known)+" / "+count(all):"无法按平台拆分"],["未声明年龄",d.filters?.platform==="all"?count(total(age.filter(r=>r.key==="unknown").map(r=>r.value))):"无法按平台拆分"],["玩家地区来源",list(b.countries).length?"已接收的来源":"暂未接入"],["语言统计口径","按会话或访问事件分列"],["历史游戏平台",d.coverage?.activity_platform?"可按平台拆分":"原记录未保存平台，保留未知"]]);}
  function renderRevenue() {const d=state.data,k=d.kpis||{},p=d.purchases||{},r=list(p.revenue);metrics("revenue-metrics",[["已验证订单",count(k.paid_orders),"按本地记录日期 · 含后来退款订单","▤"],["有效会员",count(k.active_members),"当前生效的已验证会员","◎"],["财务报告币种",r.length?count(new Set(r.map(x=>x.currency)).size):"—",r.length?"按币种分别汇总":"尚未导入金额报告","◇"],["广告收入","—","AdMob 报表待接入","⌁"]]);$("revenue-note").textContent=p.amounts_available?"金额来自已导入的官方财务报告。各币种独立显示，销售额、退款与平台报告收益不自动互相代替。":"当前可读取已验证的购买数量与会员状态。业务账本未保存实际支付币种金额，因此销售额、退款金额和平台到账暂不可用；导入官方财务报告后即可汇总。";chart("revenue-chart",list(d.series),[{key:"paid_orders",label:"已验证订单",color:"#8061d4"}]);const groups=new Map();for(const item of r){const key=item.source+"/"+item.currency;if(!groups.has(key))groups.set(key,{source:item.source,currency:item.currency});groups.get(key)[item.metric]=item.value;}table("revenue-table",["来源","币种","销售金额","退款金额","平台报告收益"],[...groups.values()].map(row=>[providerNames[row.source]||row.source,row.currency,money(row.gross_sales,row.currency),money(row.refunds,row.currency),money(row.net_proceeds,row.currency)]),"尚未导入真实金额报表");const products={general_three_day_google:"三天体验",general_monthly_google:"月度会员",general_annual_google:"年度会员",general_remove_ads_google:"永久去广告",general_three_day:"三天体验",general_monthly:"月度会员",general_annual:"年度会员"};table("products-table",["商品","来源","环境","购买记录"],list(p.by_product).map(row=>[products[row.product]||row.product,providerNames[row.provider]||row.provider,row.environment==="test"?"测试":"正式",count(row.paid_orders)]),"所选期间没有购买记录");bars("purchase-statuses",p.states,{label:r=>(stateNames[r.status]||r.status)+" · "+(r.environment==="test"?"测试":"正式"),value:r=>r.count,note:r=>providerNames[r.provider]||r.provider,emptyTitle:"暂无购买状态记录"});}
  function renderOperations() {const d=state.data,o=d.operations||{},q=o.questions||{},f=list(o.feedback),gen=list(o.daily_generation);metrics("operations-metrics",[["已发布会员题",count(q.premium),"现有会员题库","◇"],["每日挑战题",count(q.daily),"每日挑战内容记录","▦"],["训练题关联",count(q.training),"训练单元中的题目关联数","⌘"],["期间反馈",count(total(f.map(r=>r.count))),"玩家主动提交","◎"]]);table("games-table",["游戏类型","开始局数","完成局数","完成率","答对率","活跃时长"],list(d.breakdowns?.categories).map(r=>[categories[r.key]||r.key,count(r.rounds),count(r.completed_rounds),r.rounds?percent(r.completed_rounds/r.rounds*100):"—",percent(r.correct_rate),duration(r.active_seconds)]),d.filters?.platform!=="all"?"历史游戏记录尚不能按平台拆分":"等待游戏记录");definitions("content-summary",[["期间每日挑战会话",count(o.daily_sessions)],["期间训练会话",count(o.training_sessions)],["期间新题验收记录",count(total(gen.map(r=>r.accepted)))],["期间新题发布记录",count(total(gen.map(r=>r.published)))],["记录的生成用量费用",money(o.ai_spend_usd,"USD")]]);const fn={new:"待处理",open:"待处理",in_progress:"处理中",resolved:"已处理",closed:"已关闭"};definitions("support-summary",f.length?f.map(r=>[fn[r.status]||r.status,count(r.count)]):[["所选期间反馈","0 条"]]);}

  function forecast(series,coverageSince,now=new Date()) {
    if(!coverageSince)return {ready:false,days:0,reason:"尚无可核实的历史覆盖起点。"};const first=new Date(coverageSince);if(!Number.isFinite(first.getTime()))return {ready:false,days:0,reason:"历史覆盖起点不可用。"};const firstFull=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth(),first.getUTCDate()+1)).toISOString().slice(0,10);const today=now.toISOString().slice(0,10);
    const usable=list(series).filter(r=>r.complete!==false&&r.date>=firstFull&&r.date<today&&present(r.active_players)).sort((a,b)=>a.date.localeCompare(b.date));const history=[];for(let i=usable.length-1;i>=0;i--){if(history.length){const gap=(new Date(history[0].date)-new Date(usable[i].date))/86400000;if(gap!==1)break;}history.unshift(usable[i]);}
    const yesterday=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-1)).toISOString().slice(0,10);if(history.length&&history.at(-1).date!==yesterday)return {ready:false,days:history.length,reason:"最近完整记录尚未覆盖到昨天，先补齐最近日期后再预测未来。"};if(history.length<28)return {ready:false,days:history.length,reason:"需要至少 28 天连续完整记录，目前有 "+history.length+" 天。"};const training=history.slice(-28);if(training.filter(r=>Number(r.active_players)>0).length<7)return {ready:false,days:history.length,reason:"已有完整日期，但活跃记录过于稀疏。继续积累至少 7 个有玩家活动的日期后再估计趋势。"};const last=new Date(training.at(-1).date+"T00:00:00Z"),predictions=[];
    for(let offset=1;offset<=7;offset++){const d=new Date(last.getTime()+offset*86400000),dow=d.getUTCDay();const samples=training.filter(r=>new Date(r.date+"T00:00:00Z").getUTCDay()===dow).map(r=>Number(r.active_players));const mean=total(samples)/samples.length;const variance=total(samples.map(x=>(x-mean)**2))/Math.max(1,samples.length-1);const spread=1.96*Math.sqrt(variance);predictions.push({date:d.toISOString().slice(0,10),prediction:Math.max(0,Math.round(mean)),lower:Math.max(0,Math.floor(mean-spread)),upper:Math.max(0,Math.ceil(mean+spread))});}
    return {ready:true,days:history.length,history:training,predictions};
  }
  function renderForecast() {const d=state.data,result=forecast(d.series,d.coverage?.activity_since,new Date(d.generated_at));if(!result.ready){$("forecast-status").textContent="历史数据积累中";$("forecast-status").className="badge amber";empty($("forecast-chart"),"暂不生成统计预测",result.reason);$("forecast-detail").textContent="可以使用下面的情景计算器探索不同增长和转化假设；它不会替代真实预测。";return;}$("forecast-status").textContent="已具备 "+result.days+" 个完整日";$("forecast-status").className="badge green";const past=result.history.map(r=>({date:r.date,actual:r.active_players,prediction:null}));past[past.length-1].prediction=past[past.length-1].actual;const future=result.predictions.map(r=>({...r,actual:null}));chart("forecast-chart",[...past,...future],[{key:"actual",label:"历史实际值",color:"#8061d4"},{key:"prediction",label:"预测值",color:"#a48adf",dashed:true}],{intervals:result.predictions});$("forecast-method").textContent="按过去 4 周相同星期的均值估计未来 7 天，训练窗口为 28 个完整日。";$("forecast-detail").textContent="浅色区域为同星期历史值标准差的 1.96 倍参考范围，并非保证或经过回测校准的置信区间。方法未考虑广告投放、节假日或产品改版；上线早期变化可能很大。";}
  function renderScenario() {const users=Number($("scenario-users").value),conversion=Number($("scenario-conversion").value),price=Number($("scenario-price").value),currency=$("scenario-currency").value,target=$("scenario-result");target.replaceChildren();if(!Number.isFinite(users)||!Number.isFinite(conversion)||!Number.isFinite(price)||users<0||users>1000000||conversion<0||conversion>100||price<0||price>1000000){empty(target,"请填写有效的情景参数");return;}const monthly=users*30,buyers=monthly*conversion/100;for(const [label,value] of [["假设 30 天新增玩家",count(monthly)],["假设购买次数",buyers.toLocaleString("zh-CN",{maximumFractionDigits:1})],["假设销售金额",money(buyers*price,currency)]]){const box=el("div",undefined,"scenario-result");box.append(el("span",label),el("strong",value));target.append(box);}}

  function renderNotes() {const target=$("context-list");target.replaceChildren();const notes=list(state.data?.context_notes);if(!notes.length){target.append(el("p","尚未导入项目背景。","context-empty"));return;}for(const note of notes){const item=el("div",undefined,"context-item");item.append(el("strong",note.title),el("small","最近保存 "+date(note.updated_at)));target.append(item);}}
  function renderTasks() {const target=$("task-list");target.replaceChildren();const tasks=list(state.data?.strategies).filter(t=>t.status!=="archived");if(!tasks.length){target.append(el("p","把第一项策略写下来，逐步跟踪落实。","task-empty"));return;}const options={planned:"待开始",in_progress:"进行中",done:"已完成",archived:"归档"};for(const task of tasks){const row=el("div",undefined,"task-item "+(task.status==="done"?"done":"")),content=el("div"),select=el("select");content.append(el("strong",task.title),el("small",date(task.updated_at)));for(const [key,label] of Object.entries(options)){const option=el("option",label);option.value=key;select.append(option);}select.value=task.status;select.setAttribute("aria-label",task.title+"的执行状态");select.addEventListener("change",async()=>{const before=task.status;select.disabled=true;try{const result=await authenticated({action:"strategy_update",strategy_id:task.id,status:select.value});task.status=result.strategy.status;task.updated_at=result.strategy.updated_at;renderTasks();$("task-status").textContent="已保存策略进度。";}catch(error){select.value=before;$("task-status").textContent=errorText(error);}finally{select.disabled=false;}});row.append(content,select);target.append(row);}}
  let socialRequest=0;
  function renderSocialReports(reports,expanded=null) {
    const target=$("social-reports-list"),status=$("social-reports-status");
    target.replaceChildren();
    if(!reports.length){status.textContent="尚无已同步的周报。";return;}
    status.textContent="最新报告在前 · 共 "+reports.length+" 期";
    for(const [index,report] of reports.entries()){
      const item=el("details",undefined,"card");
      item.dataset.periodEnd=report.period_end;
      item.open=expanded===null?index===0:expanded.has(report.period_end);
      item.append(el("summary",report.period_start+" 至 "+report.period_end));
      const summary=el("p",report.summary),coverage=el("p","数据来源与覆盖："+report.coverage);
      for(const node of [summary,coverage]){node.style.whiteSpace="pre-wrap";node.style.overflowWrap="anywhere";}
      item.append(summary,coverage,el("small","同步时间："+date(report.generated_at)));
      target.append(item);
    }
  }
  async function loadSocialReports(read=authenticated){
    if(!state.data)return;
    const privacyEpoch=state.privacyEpoch,request=++socialRequest;
    const current=()=>!!state.data&&privacyEpoch===state.privacyEpoch&&request===socialRequest;
    // The dashboard polls every minute. Preserve which weeks the administrator
    // chose to read, including the case where every period was collapsed.
    const target=$("social-reports-list");
    const expanded=target.children.length
      ? new Set(Array.from(target.children).filter(item=>item.open).map(item=>item.dataset.periodEnd))
      : null;
    target.replaceChildren();
    $("social-reports-status").textContent="正在读取周报…";
    try{
      const response=await read({action:"social_reports"});
      if(!current())return;
      if(response.ok!==true||!Array.isArray(response.reports)||response.reports.length>26||response.reports.some(r=>!r||typeof r.period_start!=="string"||typeof r.period_end!=="string"||typeof r.summary!=="string"||typeof r.coverage!=="string"||typeof r.generated_at!=="string"))throw Error("invalid_social_response");
      renderSocialReports(response.reports,expanded);
    }catch(error){
      if(!current())return;
      target.replaceChildren();
      if([401,403].includes(error.status)||error.message==="session_changed"){
        clearPrivate();access("需要重新验证管理权限","请使用已授权的管理员账户登录。",true,true);
      }else $("social-reports-status").textContent="暂时无法读取周报，请刷新或稍后再试。";
    }
  }
  function render(data) {state.data=data;$("access-panel").hidden=true;$("dashboard").hidden=false;$("logout").hidden=false;$("role-label").textContent="管理员 · 已验证";$("connection-badge").textContent="已连接";$("connection-badge").className="badge green";$("last-updated").textContent="更新于 "+date(data.generated_at);$("report-timezone").textContent="游戏与站内访问按 UTC 归日 · GA4 与商店使用各自报告时区";renderOverview();renderTraffic();renderWebsiteCountries(data);renderStores();renderAudience();renderRevenue();renderOperations();renderSources();renderForecast();renderNotes();renderTasks();if(data.filters?.platform!=="all"){notice("历史游戏记录未保存平台，相关活跃指标暂不按平台拆分。账户与年龄统计属于账号口径；网站访问和商店报表仍使用当前平台筛选。","warning");}else if(data.filters?.environment==="all"){notice("当前包含测试交易与测试账号。请切回“正式交易”查看正式经营口径。","warning");}else if(data.filters?.environment==="test"){notice("当前为测试交易和测试账号诊断视图，不代表实际经营收入。","warning");}else notice("");}
  function notice(text,kind="") {const node=$("global-notice");node.textContent=text;node.className="notice "+kind;node.hidden=!text;}
  function access(title,message,signin,retry) {$("access-panel").hidden=false;$("access-title").textContent=title;$("access-message").textContent=message;$("signin-link").hidden=!signin;$("retry-access").hidden=!retry;}
  function clearPrivate() {state.privacyEpoch++;clearGooglePlay();clearGameplay();++socialRequest;$("social-reports-list")?.replaceChildren();if($("social-reports-status"))$("social-reports-status").textContent="等待读取周报。";state.data=null;state.threads=[];state.thread=null;state.messages=[];state.ai=null;state.aiBusy=false;state.pendingAI=null;state.importRows=[];state.assistantLoaded=false;$("dashboard").hidden=true;$("logout").hidden=true;$("role-label").textContent="等待登录";for(const id of ["overview-metrics","traffic-metrics","audience-metrics","revenue-metrics","operations-metrics","overview-chart","traffic-chart","store-chart","revenue-chart","forecast-chart","thread-list","chat-messages","context-list","task-list","revenue-table","products-table","traffic-table","website-countries-day","website-countries-status","website-countries-table","games-table","age-breakdown","country-breakdown","language-breakdown","store-cards","source-summary","sources-list","content-summary","support-summary","top-games","attention-list","purchase-statuses","audience-coverage","page-breakdown","platform-breakdown","store-country-breakdown","import-preview-table","ai-usage","ai-last-success","ai-reset","ai-provider-limits"]){$(id)?.replaceChildren();}for(const id of ["chat-input","context-title","context-content","task-title","import-key","import-file"])if($(id))$(id).value="";$("import-preview").hidden=true;$("connection-badge").textContent="未连接";$("connection-badge").className="badge neutral";}
  async function load(background=false) {if(background&&state.loading)return;const epoch=++state.epoch;state.loading=true;$("refresh").disabled=true;$("apply-filters").disabled=true;if(!state.data)access("正在核实管理权限","正在安全读取业务数据，请稍候。",false,false);try{const data=await authenticated({action:"dashboard",days:Number($("days").value),platform:$("platform").value,environment:$("environment").value});if(epoch!==state.epoch)return;if(data.ok!==true||!data.kpis||!Array.isArray(data.series))throw Error("invalid_dashboard");render(data);void loadGooglePlay();void loadGameplay();if(state.view==="social")void loadSocialReports();if(state.view==="assistant"){if(!state.assistantLoaded)void loadAssistant();else void refreshAIStatus();}}catch(error){if(epoch!==state.epoch)return;if([400,401,403].includes(error.status)){clearPrivate();access(error.status===403?"此账户没有管理权限":"登录你的管理中心",error.status===403?"请使用已授权的管理员账户登录。":"使用现有 ViralQuiz 管理账户，即可查看真实数据、趋势和策略。",true,true);}else if(state.data){$("days").value=String(state.data.days);$("platform").value=state.data.filters?.platform||"all";$("environment").value=state.data.filters?.environment||"live";$("connection-badge").textContent="刷新失败";$("connection-badge").className="badge amber";notice("未能刷新，当前保留上次成功读取的数据。"+errorText(error),"warning");}else{clearPrivate();access("暂时无法连接后台",errorText(error),false,true);}}finally{if(epoch===state.epoch){state.loading=false;$("refresh").disabled=false;$("apply-filters").disabled=false;}}}
  function view(name) {if(!viewInfo[name])return;
    if(state.view==="social"&&name!=="social"){
      ++socialRequest;
      $("social-reports-list").replaceChildren();
      $("social-reports-status").textContent="等待读取周报。";
    }
    $("dashboard-filter-fields").hidden=name==="social";
    state.view=name;document.querySelectorAll(".view").forEach(node=>{node.hidden=node.id!=="view-"+name;});document.querySelectorAll(".nav-item[data-view]").forEach(node=>{const active=node.dataset.view===name;node.classList.toggle("active",active);if(active)node.setAttribute("aria-current","page");else node.removeAttribute("aria-current");});const [title,kicker,subtitle]=viewInfo[name];$("page-title").textContent=title;$("breadcrumb-current").textContent=title;$("section-kicker").textContent=kicker;$("page-subtitle").textContent=subtitle;document.title=title+" · 管理中心 | ViralQuiz AI";$("export-report").hidden=name==="social";if(name==="stores"&&state.data){if(!state.googlePlayLoading)void loadGooglePlay();if(!state.gameplayLoading)void loadGameplay();}if(name==="social"&&state.data)void loadSocialReports();if(name==="assistant"&&state.data&&!state.assistantLoaded)void loadAssistant();}

  function csvCell(value) {let text=value===null||value===undefined?"":String(value);if(/^[=+@\-\t\r]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';}
  function downloadCSV(name,rows) {const text="\uFEFF"+rows.map(row=>row.map(csvCell).join(",")).join("\r\n");const blob=new Blob([text],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download=name;a.rel="noopener";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function exportReport() {if(!state.data)return;const d=state.data;if(state.view==="stores"){downloadCSV("ViralQuiz_Store_Report.csv",[["source","date","metric","value","currency","dimension","source_timezone"],...storeExportRecords().map(r=>[r.source,r.date,r.metric,r.value,r.currency,r.dimension,r.timezone])]);}else if(state.view==="revenue"){downloadCSV("ViralQuiz_Revenue_Report.csv",[["source","metric","currency","amount","period_days","environment"],...list(d.purchases?.revenue).map(r=>[r.source,r.metric,r.currency,r.value,d.days,d.filters?.environment])]);}else{downloadCSV("ViralQuiz_Daily_Report.csv",[["date_utc","complete_day","new_accounts","active_players","rounds","completed_rounds","active_seconds","page_views","observed_browser_sessions","verified_orders","platform","purchase_environment"],...list(d.series).map(r=>[r.date,r.complete,r.new_accounts,r.active_players,r.rounds,r.completed_rounds,r.active_seconds,r.page_views,r.traffic_sessions,r.paid_orders,d.filters?.platform,d.filters?.environment])]);}toast("已导出当前筛选范围的报表。空值表示不可用。");}

  function parseDelimited(text) {if(typeof text!=="string"||text.length>1048576)throw Error("文件超过 1 MB 上限。");text=text.replace(/^\uFEFF/,"");const first=text.split(/\r?\n/,1)[0],separator=first.includes("\t")?"\t":",";const rows=[];let row=[],field="",quoted=false;for(let i=0;i<text.length;i++){const char=text[i];if(char==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else if(!quoted&&field.length){throw Error("引号位置不正确。");}else quoted=!quoted;}else if(char===separator&&!quoted){row.push(field);field="";}else if((char==="\n"||char==="\r")&&!quoted){if(char==="\r"&&text[i+1]==="\n")i++;row.push(field);if(row.some(c=>c.trim()!==""))rows.push(row);row=[];field="";}else field+=char;}if(quoted)throw Error("文件包含未闭合的引号。");row.push(field);if(row.some(c=>c.trim()!==""))rows.push(row);if(rows.length<2)throw Error("文件中没有可导入的数据行。");if(rows.length>1001)throw Error("最多支持 1,000 行数据。");const headers=rows.shift().map(h=>h.trim().toLowerCase());if(new Set(headers).size!==headers.length)throw Error("报告包含重复的列名。");return rows.map((values,index)=>{if(values.length!==headers.length)throw Error("第 "+(index+2)+" 行的列数不一致。");return Object.fromEntries(headers.map((h,i)=>[h,values[i].trim()]));});}
  function reportNumber(value,allowNegative=false) {if(value===null||value===undefined||value===""||["—","-","N/A","null","suppressed","**"].includes(value))return null;const text=String(value);if(!(allowNegative?/^-?\d+(\.\d+)?$/:/^\d+(\.\d+)?$/).test(text))throw Error("数值不能含货币符号、千位逗号；仅平台净收益允许负数。空值可以保留。");const num=Number(text);if(!Number.isFinite(num)||Math.abs(num)>1e12)throw Error("数值超出允许范围。");return num;}
  function normalizeReport(parsed,source,dimension) {const output=[],first=parsed[0]||{},moneyMetrics=new Set(["gross_sales","refunds","net_proceeds"]),metricsSet=new Set(Object.keys(metricNames));let mode;
    if("metric" in first&&"date" in first&&"value" in first)mode="normalized";else if("daily user installs" in first&&"date" in first)mode="google";else if("download type" in first&&"counts" in first&&"date" in first)mode="apple";else throw Error("未识别的报表列。请使用规范模板，或包含 Date / Daily User Installs 的 Google 报告、Date / Download Type / Counts 的 Apple 报告。");
    if(mode==="google"&&source!=="google_play")throw Error("这是 Google 报告，请选择 Google Play。");if(mode==="apple"&&source!=="apple")throw Error("这是 Apple 报告，请选择 App Store。");
    let appIdentity=null;if(mode==="google"&&!parsed.every(row=>row["package name"]==="com.playviralquiz.mobile"))throw Error("Google 原始报表必须包含 Package Name，且每行都属于 com.playviralquiz.mobile。");if(mode==="apple"){const ids=new Set(parsed.map(row=>row["app apple identifier"]||"")),names=new Set(parsed.map(row=>row["app name"]||""));if(ids.size!==1||names.size!==1||!/^\d+$/.test([...ids][0])||![...names][0].toLowerCase().replace(/[^a-z]/g,"").includes("viralquiz"))throw Error("Apple 原始报表必须包含唯一的 ViralQuiz App Name 与 App Apple Identifier，不可混入其他应用。");appIdentity={id:[...ids][0],name:[...names][0]};}if(mode!=="normalized"){if("country" in first||"territory" in first)dimension="country";else if("language" in first)dimension="language";else if("app version code" in first||"app version" in first)dimension="app_version";else dimension="total";}
    for(const row of parsed){const day=row.date,parsedDay=new Date(day+"T00:00:00Z");if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(parsedDay.getTime())||parsedDay.toISOString().slice(0,10)!==day)throw Error("日期必须是有效的 YYYY-MM-DD。");if(day>new Date().toISOString().slice(0,10))throw Error("不能导入未来日期的实际报告。");if(row["package name"]&&row["package name"]!=="com.playviralquiz.mobile")throw Error("报告包含其他应用的包名，已停止导入。");const key=mode==="normalized"?(row.key||"all"):dimension==="country"?(row.country||row.territory||"unknown"):dimension==="language"?row.language:dimension==="app_version"?(row["app version code"]||row["app version"]):"all";let metric,value,currency=null;
      if(mode==="normalized"){metric=row.metric;value=reportNumber(row.value,row.metric==="net_proceeds");currency=row.currency?row.currency.toUpperCase():null;}else if(mode==="google"){metric="downloads";value=reportNumber(row["daily user installs"]);}else{const kind=row["download type"].toLowerCase();if(/first.?time|first download/.test(kind))metric="downloads";else if(/redownload|re.?download/.test(kind))metric="redownloads";else if(/update/.test(kind))metric="updates";else throw Error("Apple 报告包含未识别的下载类型："+row["download type"]);value=reportNumber(row.counts);}
      if(!metricsSet.has(metric))throw Error("不支持的指标："+metric);if(moneyMetrics.has(metric)&&!(/^[A-Z]{3}$/.test(currency||"")))throw Error("金额指标必须提供三位币种代码。");if(!moneyMetrics.has(metric)){currency=null;if(value!==null&&!Number.isInteger(value))throw Error("下载与次数指标必须为整数。");}if(!key||key.length>100)throw Error("维度值缺失或过长。");if(dimension==="total"&&key!=="all")throw Error("全部汇总维度的 key 必须为 all；地区、语言等请选对应维度。");output.push({date:day,key,metric,value,currency});}
    const unique=new Map();for(const row of output){const key=[row.date,row.key,row.metric,row.currency||""].join("|");if(unique.has(key)){if(mode==="normalized")throw Error("规范报表存在重复的日期/维度/指标/币种单元，请先整理。");const old=unique.get(key);old.value=old.value===null||row.value===null?null:old.value+row.value;}else unique.set(key,{...row});}return {rows:[...unique.values()],dimension,mode,appIdentity};
  }
  async function previewImport() {state.importRows=[];$("import-preview").hidden=true;$("import-status").textContent="";const file=$("import-file").files?.[0];if(!file)return;if(file.size>1048576){$("import-status").textContent="文件不能超过 1 MB。";return;}try{const bytes=new Uint8Array(await file.arrayBuffer());let encoding="utf-8";if(bytes[0]===255&&bytes[1]===254)encoding="utf-16le";else if(bytes[0]===254&&bytes[1]===255)encoding="utf-16be";const parsed=parseDelimited(new TextDecoder(encoding,{fatal:true}).decode(bytes)),normalized=normalizeReport(parsed,$("import-source").value,$("import-dimension").value);$("import-dimension").value=normalized.dimension;state.importRows=normalized.rows;$("import-key").value=file.name.replace(/\.[^.]+$/,"").replace(/[^A-Za-z0-9._-]/g,"-").slice(0,100)||"report-"+new Date().toISOString().slice(0,10);state.importSignature=[$("import-source").value,$("import-dimension").value,file.name,file.size].join("|");$("import-preview-summary").textContent="已识别 "+count(normalized.rows.length)+" 个数据单元 · 来源："+providerNames[$("import-source").value]+(normalized.mode==="google"?" · 指标：Daily User Installs（用户安装），未使用设备安装数":"")+(normalized.appIdentity?" · 应用："+normalized.appIdentity.name+"（Apple ID "+normalized.appIdentity.id+"，来自文件，尚未与平台自动核对）":"")+" · 下方预览前 8 行。请检查维度和报告时区；同一报告标识将替换该报告的前一版。";table("import-preview-table",["日期","维度值","指标","数值","币种"],normalized.rows.slice(0,8).map(r=>[r.date,r.key,metricNames[r.metric],r.value===null?"空值 / 不可用":r.value,r.currency||"—"]));$("import-preview").hidden=false;}catch(error){state.importRows=[];$("import-status").textContent=error.message||"文件解析失败。";}}
  async function importStore(event) {event.preventDefault();if(!state.importRows.length)return;const file=$("import-file").files?.[0],signature=[$("import-source").value,$("import-dimension").value,file?.name,file?.size].join("|");if(signature!==state.importSignature){$("import-status").textContent="来源或维度已改变，请重新选择文件以检查预览。";return;}$("import-submit").disabled=true;try{const result=await authenticated({action:"import_store",source:$("import-source").value,report_key:$("import-key").value.trim(),dimension:$("import-dimension").value,timezone:$("import-timezone").value,rows:state.importRows});$("import-status").textContent="已保存 "+count(result.imported_rows)+" 个数据单元。同标识的前一版报告已替换；相同单元不会重复累加。";state.importRows=[];$("import-preview").hidden=true;$("import-file").value="";await load(true);}catch(error){$("import-status").textContent=errorText(error);}finally{$("import-submit").disabled=false;}}

  function welcome() {const box=el("div",undefined,"chat-welcome");box.append(el("span","✦"),el("h3","今天，先看什么？"),el("p","一起分析真实数据变化，找到玩家体验的改进机会，或制定下一周的增长计划。"));$("chat-messages").replaceChildren(box);}
  function renderMessages() {const target=$("chat-messages");if(!state.messages.length){welcome();return;}target.replaceChildren();for(const message of state.messages){if(!["assistant","user"].includes(message.role))continue;const item=el("div",undefined,"chat-message "+message.role);item.append(el("span",message.role==="assistant"?"✦":"我","chat-avatar"),el("div",message.content,"chat-bubble"));target.append(item);}target.scrollTop=target.scrollHeight;}
  function renderThreads() {const target=$("thread-list");target.replaceChildren();if(!state.threads.length){target.append(el("p","还没有历史对话。","context-empty"));return;}for(const thread of state.threads){const button=el("button",undefined,"thread-item "+(state.thread?.id===thread.id?"active":""));button.type="button";button.append(el("span",thread.title),el("small",date(thread.updated_at)));button.addEventListener("click",()=>void openThread(thread.id));target.append(button);}}
  async function openThread(id) {if(state.aiBusy){toast("当前消息仍在处理中，请稍候。");return;}try{const data=await authenticated({action:"thread_read",thread_id:id});state.thread=data.thread;state.messages=list(data.messages);state.pendingAI=null;$("chat-title").textContent=data.thread.title;renderThreads();renderMessages();}catch(error){$("chat-status").textContent=errorText(error);}}
  function renderAIStatus() {
    const ai=state.ai;
    if(!ai){$("ai-state").textContent="AI 配置状态待确认";return;}
    $("ai-state").textContent=ai.configured?"已配置 · "+(ai.model||"OpenAI"):"OpenAI API 未连接 · 项目背景和策略仍可保存";
    $("send-message").disabled=state.aiBusy||!ai.configured;
    $("chat-input").placeholder=ai.configured?"例如：玩家最近更喜欢哪类游戏？我该如何提高付费转化？":"接通服务端 OpenAI API 后即可在这里对话。你可以先保存下方项目背景与策略。";
    const usage=ai.usage||{},limits=ai.limits||{},reserved=numeric(usage.reserved_usd),used=numeric(usage.estimated_used_usd);
    const committed=used===null||reserved===null?null:used+reserved;
    $("ai-usage").textContent="今日调用 "+count(usage.requests)+" / "+count(limits.max_requests)+" 次 · 已用及预留 "+(committed===null?"—":"US$"+committed.toFixed(5))+" / "+(present(ai.daily_limit_usd)?"US$"+Number(ai.daily_limit_usd).toFixed(2):"—");
    $("ai-last-success").textContent=ai.last_success?.completed_at?"最近成功调用："+date(ai.last_success.completed_at)+"（"+(ai.last_success.model||"OpenAI")+"）。保存新密钥后，需要再次成功对话才能确认新密钥可用。":"尚无成功调用记录。已配置表示服务器配置就绪，首次收到回答后才完成连接验证。";
    $("ai-reset").textContent=limits.reset_at?"额度下次重置："+date(limits.reset_at)+"。所有管理员共用以上额度；失败的调用也可能占用次数。":"额度按 UTC 每日 00:00 重置，所有管理员共用。";
    $("ai-output-limit").textContent="每次回答最多 "+count(limits.output_tokens)+" tokens（含模型思考，不等于中文字数）。长分析可分段继续；达到长度上限会明确提示。";
    renderChatInputLimit();
  }
  function renderChatInputLimit() {
    const bytes=new TextEncoder().encode($("chat-input").value).length;
    $("chat-input-limit").textContent=count(bytes)+" / 4,000 字节 · 中文约 1,300 字以内";
    $("chat-input").setAttribute("aria-invalid",String(bytes>4000));
  }
  function renderProviderLimits(limits) {
    const node=$("ai-provider-limits");node.replaceChildren();
    if(!limits)return;
    const items=[];
    if(present(limits.limit_requests))items.push("请求剩余 "+count(limits.remaining_requests)+" / "+count(limits.limit_requests));
    if(present(limits.limit_tokens))items.push("文本剩余 "+count(limits.remaining_tokens)+" / "+count(limits.limit_tokens));
    if(present(limits.limit_project_tokens))items.push("项目文本剩余 "+count(limits.remaining_project_tokens)+" / "+count(limits.limit_project_tokens));
    if(items.length)node.textContent="最近调用返回的 OpenAI 短期速率额度："+items.join("；")+"。这些数值会随其他 API 使用变化，并非账户余额。";
  }
  async function refreshAIStatus() {
    const privacyEpoch=state.privacyEpoch;
    try{const status=await authenticated({action:"status"},"admin-ai");if(!state.data||privacyEpoch!==state.privacyEpoch)return;state.ai=status;renderAIStatus();}
    catch{/* Preserve the answer or actionable error; quota refresh must not replace it. */}
  }
  async function loadAssistant() {state.assistantLoaded=true;const results=await Promise.allSettled([authenticated({action:"threads"}),authenticated({action:"status"},"admin-ai")]);if(!state.data)return;if(results[0].status==="fulfilled"){state.threads=list(results[0].value.threads);renderThreads();}else{$("thread-list").textContent=errorText(results[0].reason);}if(results[1].status==="fulfilled"){state.ai=results[1].value;renderAIStatus();}else{$("ai-state").textContent="AI 连接状态暂时无法读取";$("chat-status").textContent=errorText(results[1].reason);}if(!state.messages.length)welcome();}
  function renderRetry() {let button=$("retry-ai");if(!button){button=el("button","重试同一条请求","button secondary compact chat-retry");button.type="button";button.id="retry-ai";button.addEventListener("click",()=>void sendAI(true));$("chat-form").append(button);}button.hidden=!state.pendingAI;}
  async function sendAI(retry=false) {
    if(state.aiBusy||!state.data)return;
    if(state.ai?.configured===false){$("chat-status").textContent="OpenAI API 尚未连接，请先完成服务端配置。";return;}
    let pending=retry?state.pendingAI:null;
    if(!pending){
      const message=$("chat-input").value.trim();if(!message)return;
      if(new TextEncoder().encode(message).length>4000){$("chat-status").textContent="这条消息超过 4,000 字节，请缩短后发送（中文约 1,300 字以内）。";renderChatInputLimit();return;}
      if(state.pendingAI){$("chat-status").textContent="上一条请求结果尚未确认，请先重试同一条请求，避免重复调用。";renderRetry();return;}
      pending={action:"chat",request_id:crypto.randomUUID(),thread_id:state.thread?.id||null,message,days:Number($("days").value),platform:$("platform").value,environment:$("environment").value,locale:"zh-CN"};
      state.pendingAI=pending;state.messages.push({role:"user",content:message});$("chat-input").value="";renderChatInputLimit();renderMessages();
    }
    if(!pending)return;
    state.aiBusy=true;$("send-message").disabled=true;$("new-thread").disabled=true;$("chat-status").textContent="正在结合当前汇总数据分析…";$("retry-ai")?.remove();
    const privacyEpoch=state.privacyEpoch;
    try{
      const response=await authenticated(pending,"admin-ai");if(!state.data||privacyEpoch!==state.privacyEpoch)return;
      state.pendingAI=null;if(!state.thread)state.thread={id:response.thread_id,title:pending.message.slice(0,30),updated_at:new Date().toISOString()};
      if(response.message?.content)state.messages.push(response.message);else throw Error("invalid_ai_response");
      renderMessages();$("chat-title").textContent=state.thread.title;
      $("chat-status").textContent=(response.truncated?"本次回答已到长度上限，已保存可读部分；可以继续追问。":"建议已生成，不会自动执行业务修改。")+(present(response.usage?.estimated_cost_usd)?" 估算 API 用量费用：US$"+Number(response.usage.estimated_cost_usd).toFixed(5):"");
      renderProviderLimits(response.provider_limits);
      try{const threads=await authenticated({action:"threads"});if(state.data&&privacyEpoch===state.privacyEpoch){state.threads=list(threads.threads);renderThreads();}}
      catch{/* A saved answer stays visible even when the history list cannot refresh. */}
    }catch(error){
      if(!state.data||privacyEpoch!==state.privacyEpoch)return;
      $("chat-status").textContent=errorText(error);
      if(error.code==="ai_not_configured"){state.ai={configured:false};state.pendingAI=null;renderAIStatus();}
      else if(error.code==="request_failed"&&error.status===409){state.pendingAI=null;$("chat-input").value=pending.message;$("chat-status").textContent="上一次请求已结束且未生成回答。原问题已放回输入框，你可以明确点击发送重新尝试。";renderChatInputLimit();}
      else if([400,401,403].includes(error.status)||["ai_daily_limit","storage_limit","ai_provider_quota","ai_provider_configuration","ai_budget_not_configured","ai_output_limit","ai_context_unavailable"].includes(error.code)){state.pendingAI=null;$("chat-input").value=pending.message;renderChatInputLimit();}
      else renderRetry();
    }finally{
      if(state.data&&privacyEpoch===state.privacyEpoch)await refreshAIStatus();
      if(privacyEpoch===state.privacyEpoch){state.aiBusy=false;$("new-thread").disabled=false;$("send-message").disabled=state.ai?.configured===false;}
    }
  }
  async function saveContext(event) {event.preventDefault();const title=$("context-title").value.trim(),content=$("context-content").value.trim();if(title.length>150||content.length>12000){$("context-status").textContent="标题最多 150 字，项目背景最多 12,000 字。";return;}$("save-context").disabled=true;try{const result=await authenticated({action:"context_save",title,content});const notes=list(state.data?.context_notes).filter(n=>n.id!==result.note.id);notes.unshift(result.note);state.data.context_notes=notes;renderNotes();$("context-status").textContent="项目背景已保存，后续 AI 对话可参考这些内容。同名标题会更新原记录。";$("context-title").value="";$("context-content").value="";}catch(error){$("context-status").textContent=errorText(error);}finally{$("save-context").disabled=false;}}
  async function saveTask(event) {event.preventDefault();const title=$("task-title").value.trim();if(!title||title.length>150){$("task-status").textContent="策略标题需要 1–150 字。";return;}const button=event.currentTarget.querySelector("button");button.disabled=true;try{const result=await authenticated({action:"strategy_save",title,description:title});state.data.strategies=[result.strategy,...list(state.data.strategies)];renderTasks();$("task-title").value="";$("task-status").textContent="已加入行动清单。";}catch(error){$("task-status").textContent=errorText(error);}finally{button.disabled=false;}}
  async function logout() {const before=stored();++state.epoch;clearSession(before);clearPrivate();access("已退出管理中心","此标签页的管理会话已清除。",true,false);if(before)try{await request("/auth/v1/logout",{},before.token);}catch{/* Local credentials and private content are already cleared. */}}

  if(typeof module!=="undefined"&&module.exports){module.exports={renderWebsiteCountries,gameplayForTests:{loadGameplay,renderAndroidGameplay,currentGameplay,validGameplay,clearPrivate,reset:(data={})=>{state={...state,...data};},getState:()=>state},googlePlayForTests:{renderGooglePlay,loadGooglePlay,syncGooglePlay,clearPrivate,googlePlayAllowed,currentGooglePlay,googlePlayDaily,validGooglePlayDashboard,combinedStoreDownloads,storeSeriesRecords,renderGooglePlayBreakdowns,exportGooglePlay,reset:(data={})=>{state={...state,...data};},getState:()=>state},socialForTests:{renderSocialReports,loadSocialReports,clearPrivate,reset:(data={})=>{state={...state,...data};}},parseDelimited,normalizeReport,reportNumber,csvCell,forecast,present,aiForTests:{sendAI,refreshAIStatus,renderAIStatus,errorText,reset:(data={})=>{state={...state,...data};},getState:()=>state},authForTests:{authenticated,invalidate:()=>{state.privacyEpoch++;},reset:()=>{state.privacyEpoch=0;state.refreshPromise=null;}}};return;}
  document.querySelectorAll("[data-view]").forEach(button=>button.addEventListener("click",()=>view(button.dataset.view)));
  $("chatgpt-handoff").value=CHATGPT_HANDOFF;
  $("copy-chatgpt-handoff").addEventListener("click",()=>void copyChatGPTHandoff());
  document.querySelectorAll("[data-traffic-metric]").forEach(button=>button.addEventListener("click",()=>{state.trafficMetric=button.dataset.trafficMetric;document.querySelectorAll("[data-traffic-metric]").forEach(b=>b.classList.toggle("active",b===button));if(state.data)renderTraffic();}));
  $("website-countries-day").addEventListener("change",()=>{if(state.data)renderWebsiteCountries(state.data);});
  $("filters").addEventListener("submit",event=>{event.preventDefault();void load();});$("refresh").addEventListener("click",()=>void load());$("retry-access").addEventListener("click",()=>void load());$("logout").addEventListener("click",()=>void logout());$("export-report").addEventListener("click",exportReport);
  $("scenario-form").addEventListener("input",renderScenario);$("scenario-form").addEventListener("submit",event=>event.preventDefault());
  $("import-file").addEventListener("change",()=>void previewImport());$("import-source").addEventListener("change",()=>{$("import-timezone").value=$("import-source").value==="google_play"?"America/Los_Angeles":"UTC";void previewImport();});$("import-dimension").addEventListener("change",()=>void previewImport());$("store-import-form").addEventListener("submit",importStore);
  $("google-play-sync").addEventListener("click",()=>void syncGooglePlay());$("google-play-export").addEventListener("click",exportGooglePlay);$("google-play-breakdown-metric").addEventListener("change",renderGooglePlayBreakdowns);
  $("download-template").addEventListener("click",()=>downloadCSV("ViralQuiz_Store_Import_Template.csv",[["date","key","metric","value","currency"]]));
  $("chat-input").addEventListener("input",renderChatInputLimit);$("chat-form").addEventListener("submit",event=>{event.preventDefault();void sendAI();});document.querySelectorAll("[data-prompt]").forEach(button=>button.addEventListener("click",()=>{$("chat-input").value=button.dataset.prompt;renderChatInputLimit();$('chat-input').focus();}));
  $("new-thread").addEventListener("click",()=>{if(state.aiBusy)return;if(state.pendingAI){toast("请先确认上一条请求的结果，再新建对话。");return;}state.thread=null;state.messages=[];$("chat-title").textContent="新的策略对话";$("chat-input").value="";renderChatInputLimit();renderThreads();welcome();});
  $("context-form").addEventListener("submit",saveContext);$("task-form").addEventListener("submit",saveTask);
  const mobileLogout=el("button","退出登录","text-button");mobileLogout.id="logout-mobile";mobileLogout.type="button";mobileLogout.addEventListener("click",()=>void logout());$("dashboard").querySelector(".workspace-footer").append(mobileLogout);
  setInterval(()=>{if(!document.hidden&&$("auto-refresh").checked&&state.data&&!state.aiBusy)void load(true);},60000);
  window.addEventListener("pagehide",()=>{++state.epoch;clearPrivate();});window.addEventListener("pageshow",event=>{if(event.persisted){state.loading=false;void load();}});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&state.data&&$("auto-refresh").checked&&!state.aiBusy)void load(true);});
  renderScenario();void load();
})();


