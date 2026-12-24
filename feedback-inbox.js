/* Private support inbox. All authorization and state transitions are server-side. */
(function(root){"use strict";
const statuses={open:"待处理",in_progress:"处理中",resolved:"已处理"};
const topics={wrong_answer:"答案或解析",unclear_question:"题意不清",translation_issue:"翻译问题",broken_question:"题目无法作答",technical_issue:"技术问题",suggestion:"建议",complaint:"投诉",contact:"联系官方","general-game":"玩法反馈"};
function mount({host,request}){
 if(!host||typeof request!=="function")throw Error("inbox_configuration");
 const doc=host.ownerDocument||document;
 const node=(tag,text,cls)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e};
 const button=(text,fn,cls="alt")=>{const b=node("button",text,cls);b.type="button";b.addEventListener("click",fn);return b};
 let active=false,busy=false,generation=0,offset=0,hasMore=false,current=null;
 const controls=[],section=node("details",undefined,"card feedback-inbox");
 const summary=node("summary","玩家反馈与投诉");section.append(summary);
 section.append(node("p","玩家提交的意见会进入这里。查看后可标记处理进度；回复请使用官方客服邮箱。","muted"));
 const filterRow=node("div",undefined,"row"),statusFilter=node("select"),topicFilter=node("select");
 statusFilter.id="feedback-status-filter";topicFilter.id="feedback-topic-filter";
 for(const [value,label] of [["","所有状态"],...Object.entries(statuses)]){const o=node("option",label);o.value=value;statusFilter.append(o)}
 for(const [value,label] of [["","所有类型"],...Object.entries(topics)]){const o=node("option",label);o.value=value;topicFilter.append(o)}
 statusFilter.value="open";topicFilter.value="";
 const statusLabel=node("label","状态"),topicLabel=node("label","类型");statusLabel.htmlFor=statusFilter.id;topicLabel.htmlFor=topicFilter.id;
 const reload=button("刷新反馈",()=>load(true));filterRow.append(statusLabel,statusFilter,topicLabel,topicFilter,reload);
 const message=node("p","登录后可读取玩家反馈。","status");message.setAttribute("role","status");message.setAttribute("aria-live","polite");
 const list=node("div",undefined,"feedback-inbox-list"),detail=node("section",undefined,"feedback-inbox-detail");detail.hidden=true;
 const page=node("div",undefined,"row"),previous=button("上一页",()=>{if(offset){offset-=20;void load(false)}}),next=button("下一页",()=>{if(hasMore){offset+=20;void load(false)}});
 page.append(previous,next);controls.push(statusFilter,topicFilter,reload,previous,next);
 section.append(filterRow,message,list,page,detail);host.replaceChildren(section);
 function state(){for(const e of controls)e.disabled=!active||busy;previous.disabled=!active||busy||offset===0;next.disabled=!active||busy||!hasMore;for(const e of list.querySelectorAll("button"))e.disabled=!active||busy;for(const e of detail.querySelectorAll("button,select"))e.disabled=!active||busy}
 function say(text,error=false){message.textContent=text;message.classList.toggle("error",error)}
 function erase(){generation++;busy=false;offset=0;hasMore=false;current=null;list.replaceChildren();detail.replaceChildren();detail.hidden=true;state()}
 function clear(){active=false;erase();section.open=false;say("登录后可读取玩家反馈。")}
 function enable(){erase();active=true;state();say("点击“刷新反馈”读取最近 90 天的反馈。")}
 function failure(error){
  if([401,403].includes(error?.status)||["invalid_session","admin_required"].includes(error?.code)){clear();say("会话或管理权限已失效，请重新登录。",true);return}
  say(error?.code==="status_conflict"?"这条反馈已被更新，请重新打开详情后再处理。":error?.status===429?"读取过于频繁，请稍后重试。":"暂时无法读取或更新反馈，请重试。",true);
 }
 function stamp(value){try{const d=new Date(value);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat("zh-CN",{dateStyle:"short",timeStyle:"short"}).format(d):"—"}catch{return "—"}}
 function validRef(value){return typeof value==="string"&&/^VQ-[A-F0-9]{20}$/.test(value)}
 function renderRows(items){
  list.replaceChildren();
  if(!items.length){list.append(node("p","当前筛选下暂无反馈。","muted"));return}
  for(const ticket of items){
   if(!validRef(ticket.ticket_reference)||!Object.hasOwn(statuses,ticket.status)||!Object.hasOwn(topics,ticket.topic))throw Error("invalid_inbox_response");
   const item=node("article",undefined,"feedback-inbox-row"),title=node("strong",topics[ticket.topic]+" · "+statuses[ticket.status]);
   item.append(title,node("p",ticket.ticket_reference,"muted"),node("p",stamp(ticket.received_at)+" · "+String(ticket.locale||"")+" · "+String(ticket.platform||""),"muted"));
   if(ticket.question_id)item.append(node("code",ticket.question_id));
   item.append(button("查看反馈",()=>open(ticket.ticket_reference)));list.append(item);
  }
 }
 async function load(reset){
  if(!active||busy)return;if(reset)offset=0;busy=true;current=null;detail.replaceChildren();detail.hidden=true;list.replaceChildren();const run=++generation;state();say("正在读取反馈…");
  try{
   const payload={action:"admin_list",limit:20,offset};if(statusFilter.value)payload.status=statusFilter.value;if(topicFilter.value)payload.topic=topicFilter.value;
   const data=await request(payload);if(run!==generation||!active)return;
   if(data?.ok!==true||!Array.isArray(data.items)||data.items.length>20||typeof data.has_more!=="boolean")throw Error("invalid_inbox_response");
   renderRows(data.items);hasMore=data.has_more;say("本页 "+data.items.length+" 条反馈。");
  }catch(error){if(run===generation){list.replaceChildren();hasMore=false;failure(error)}}finally{if(run===generation){busy=false;state()}}
 }
function questionEvidence(ticket){
 const evidence=ticket.question_snapshot;
 if(!evidence||typeof evidence.prompt!=="string"||!Array.isArray(evidence.options)||evidence.options.length<2||evidence.options.length>16)return null;
 const card=node("section",undefined,"feedback-inbox-message");card.append(node("h4","题目快照（玩家端提供，须独立核验）"),node("p",evidence.prompt));
 const choices=node("ol");
 for(const [i,choice] of evidence.options.entries()){const mark=(i===evidence.selected_index?" [玩家选择]":"")+(i===evidence.revealed_index?" [页面显示正确]":"");choices.append(node("li",String(choice)+mark));}
 card.append(choices);if(Number.isInteger(evidence.limit_seconds))card.append(node("p","本题时间限制："+evidence.limit_seconds+" 秒"));
 // Reconstruct only the reported question from bounded text; never capture the user's screen.
 // Text length alone does not bound canvas height: line breaks are player-controlled.
 // Keep full text available, rather than allocating oversized memory or exporting a partial image.
 const unavailable=()=>{card.append(node("p","无法安全生成题目重建图（PNG）；完整题目文字仍显示在上方。","muted"));return card};
 try{
  const canvas=doc.createElement("canvas"),ctx=canvas.getContext("2d");if(!ctx)return unavailable();
  canvas.width=960;ctx.font="26px sans-serif";
  const wrap=value=>{const lines=[];for(const paragraph of String(value).split("\n")){let line="";for(const ch of paragraph){if(line&&ctx.measureText(line+ch).width>840){lines.push(line);line="";}line+=ch;}lines.push(line);}return lines};
  const rows=[...wrap(evidence.prompt),"",...evidence.options.flatMap((choice,i)=>wrap(String.fromCharCode(65+i)+". "+choice+(i===evidence.selected_index?" [selected]":"")+(i===evidence.revealed_index?" [revealed correct]":"")))];
  const height=Math.max(290,180+rows.length*37);if(height>4096)return unavailable();
  canvas.height=height;ctx.fillStyle="#111b2c";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle="#c5fa80";ctx.font="bold 25px sans-serif";ctx.fillText("ViralQuiz · Question reconstruction",40,54);ctx.fillStyle="#bdc8da";ctx.font="20px sans-serif";ctx.fillText(ticket.ticket_reference+" · "+ticket.locale+" · "+ticket.mode,40,92);if(evidence.limit_seconds)ctx.fillText("Time limit: "+evidence.limit_seconds+" seconds",40,120);
  ctx.fillStyle="#f5f7ff";ctx.font="26px sans-serif";rows.forEach((line,i)=>ctx.fillText(line,40,155+i*37));
  const png=canvas.toDataURL("image/png");if(typeof png!=="string"||!png.startsWith("data:image/png;base64,")||png.length<=22)return unavailable();
  canvas.style.maxWidth="100%";canvas.setAttribute("aria-label","根据反馈文字重建的题目图，不是原始屏幕截图");card.append(canvas);
  const download=node("a","下载题目重建图（PNG）");download.href=png;download.download=ticket.ticket_reference+"-question.png";card.append(download);
 }catch{return unavailable();}
 return card;
}
 function renderTicket(ticket){
  if(!validRef(ticket?.ticket_reference)||!Object.hasOwn(statuses,ticket.status)||!Object.hasOwn(topics,ticket.topic)||typeof ticket.updated_at!=="string")throw Error("invalid_inbox_response");
  current=Object.freeze({...ticket});detail.replaceChildren();detail.hidden=false;
  detail.append(node("h3",topics[ticket.topic]),node("p",ticket.ticket_reference,"muted"));
  const fields=node("dl");
  for(const [label,value] of [["收到时间",stamp(ticket.received_at)],["语言 / 平台",String(ticket.locale||"")+" / "+String(ticket.platform||"")],["题目引用",ticket.question_id||"一般咨询或玩法反馈"],["玩法 / 版本",String(ticket.mode||"")+" / "+String(ticket.version||"")],["身份",ticket.verified_account?"已验证账户":"未登录提交"]])fields.append(node("dt",label),node("dd",value));
  detail.append(fields,node("h4","玩家说明"),node("p",ticket.message||"玩家未填写补充说明。","feedback-inbox-message"));
  const evidence=questionEvidence(ticket);if(evidence)detail.append(evidence);else detail.append(node("p","此工单未保存题目快照。","muted"));
  const shot=ticket.screenshot_jpeg;
  if(typeof shot==="string"&&shot.length<=192000&&shot.startsWith("/9j/")&&/^[A-Za-z0-9+/]+={0,2}$/.test(shot)){
   const url="data:image/jpeg;base64,"+shot;
   const image=node("img");image.src=url;image.alt="玩家主动上传的截图（未核实）";image.setAttribute("style","max-width:100%;max-height:520px");
   const download=node("a","下载原始反馈截图（压缩 JPEG）");download.href=url;download.download=ticket.ticket_reference+"-screenshot.jpg";
   detail.append(node("h4","玩家上传的截图"),image,download);
  }
  if(ticket.diagnostics){const d=ticket.diagnostics;const diagnostic=node("dl");for(const [label,key] of [["页面","page"],["设备型号","model"],["系统版本","os"]])if(typeof d[key]==="string")diagnostic.append(node("dt",label),node("dd",d[key]));detail.append(node("h4","玩家同意提供的诊断信息"),diagnostic);}
  if(ticket.reply_email){detail.append(node("h4","玩家提供的回复邮箱"),node("p",ticket.reply_email,"feedback-inbox-message"),node("p","客服收件地址为 admin@playviralquiz.com。请通过已配置的邮箱回复，并注明反馈编号。此页面不会自动发送邮件。","muted"))}
  else detail.append(node("p","玩家未提供回复邮箱。","muted"));
  const actions=node("div",undefined,"row"),select=node("select"),label=node("label","处理状态");select.id="feedback-ticket-state";label.htmlFor=select.id;
  for(const [value,text] of Object.entries(statuses)){const option=node("option",text);option.value=value;select.append(option)}select.value=ticket.status;
  actions.append(label,select,button("保存处理状态",()=>save(select.value),""),button("关闭详情",()=>{current=null;detail.replaceChildren();detail.hidden=true}));detail.append(actions);detail.setAttribute("tabindex","-1");detail.focus?.({preventScroll:true});
 }
 async function open(reference){
  if(!active||busy||!validRef(reference))return;busy=true;current=null;detail.replaceChildren();detail.hidden=true;const run=++generation;state();say("正在读取反馈详情…");
  try{const data=await request({action:"admin_get",ticket_reference:reference});if(run!==generation||!active)return;if(data?.ok!==true||data.ticket?.ticket_reference!==reference)throw Error("invalid_inbox_response");renderTicket(data.ticket);say("已读取反馈详情。");}
  catch(error){if(run===generation){current=null;detail.replaceChildren();detail.hidden=true;failure(error)}}finally{if(run===generation){busy=false;state()}}
 }
 async function save(status){
  if(!active||busy||!current||!Object.hasOwn(statuses,status))return;
  if(status===current.status){say("处理状态未改变。");return}
  const ticket=current,run=++generation;busy=true;state();say("正在保存处理状态…");
  try{
   // Preserve the original timestamp including microseconds for optimistic locking.
   const data=await request({action:"admin_set_status",ticket_reference:ticket.ticket_reference,status,expected_updated_at:ticket.updated_at});if(run!==generation||!active)return;
   if(data?.ok!==true||data.ticket_reference!==ticket.ticket_reference||data.status!==status||typeof data.updated_at!=="string")throw Error("invalid_inbox_response");
   renderTicket({...ticket,status,updated_at:data.updated_at});list.replaceChildren();hasMore=false;offset=0;say("处理状态已保存。刷新列表可查看最新筛选结果。");
  }catch(error){if(run===generation){if(error?.code==="status_conflict"){current=null;detail.replaceChildren();detail.hidden=true}failure(error)}}finally{if(run===generation){busy=false;state()}}
 }
 for(const filter of [statusFilter,topicFilter])filter.addEventListener("change",()=>load(true));
 state();return Object.freeze({enable,clear});
}
root.VQFeedbackInbox=Object.freeze({mount});
if(typeof module!=="undefined"&&module.exports)module.exports={mount};
})(typeof window!=="undefined"?window:globalThis);
