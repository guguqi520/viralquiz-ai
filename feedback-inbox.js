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
 function renderTicket(ticket){
  if(!validRef(ticket?.ticket_reference)||!Object.hasOwn(statuses,ticket.status)||!Object.hasOwn(topics,ticket.topic)||typeof ticket.updated_at!=="string")throw Error("invalid_inbox_response");
  current=Object.freeze({...ticket});detail.replaceChildren();detail.hidden=false;
  detail.append(node("h3",topics[ticket.topic]),node("p",ticket.ticket_reference,"muted"));
  const fields=node("dl");
  for(const [label,value] of [["收到时间",stamp(ticket.received_at)],["语言 / 平台",String(ticket.locale||"")+" / "+String(ticket.platform||"")],["题目引用",ticket.question_id||"一般咨询或玩法反馈"],["玩法 / 版本",String(ticket.mode||"")+" / "+String(ticket.version||"")],["身份",ticket.verified_account?"已验证账户":"未登录提交"]])fields.append(node("dt",label),node("dd",value));
  detail.append(fields,node("h4","玩家说明"),node("p",ticket.message||"玩家未填写补充说明。","feedback-inbox-message"));
  if(ticket.reply_email){detail.append(node("h4","玩家提供的回复邮箱"),node("p",ticket.reply_email,"feedback-inbox-message"),node("p","请用 viralquizai@gmail.com 回复，并注明反馈编号。此页面不会自动发送邮件。","muted"))}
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
