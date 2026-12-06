"use strict";
const API="https://trfnodkchvztuomvvtkm.supabase.co";
const PK="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
let lang="en";try{lang=localStorage.getItem("vq2lang")==="1"?"zh":"en"}catch{}
const $=id=>document.getElementById(id);
function t(en,zh){return lang==="zh"?zh:en}
function message(s,error=false){$("message").textContent=s;$("message").className=error?"error":"muted"}
function localise(){document.documentElement.lang=lang==="zh"?"zh-CN":"en";document.title=t("Premium Course Library | ViralQuiz AI","私有课程题库 | ViralQuiz AI");document.querySelectorAll("[data-en][data-zh]").forEach(el=>el.textContent=el.dataset[lang]);$("lang-label").textContent=t("中文","English")}
$("lang").onclick=()=>{lang=lang==="en"?"zh":"en";try{localStorage.setItem("vq2lang",lang==="zh"?"1":"0")}catch{}localise()};
function jwt(){try{const s=JSON.parse(sessionStorage.getItem("viralquiz_auth_tab_session")||"null");return typeof s?.token==="string"?s.token:null}catch{return null}}
async function rpc(name,body,token){
 const ctl=new AbortController();const stop=setTimeout(()=>ctl.abort(),12000);
 try{const resp=await fetch(API+"/rest/v1/rpc/"+name,{method:"POST",headers:{"apikey":PK,"Authorization":"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",signal:ctl.signal});
 const data=await resp.json().catch(()=>null);if(!resp.ok)throw new Error(data?.message||("HTTP "+resp.status));return data;
 }finally{clearTimeout(stop)}
}
function textNode(tag,content){const node=document.createElement(tag);node.textContent=content;return node}
function lock(){ $("courses").classList.add("hidden");$("locked").classList.remove("hidden")}
async function start(){
 lock();const token=jwt();if(!token){message(t("Please sign in first.","请先登录。"));return}
 message(t("Checking server access…","正在向服务器查询访问权限…"));
 try{
   const access=await rpc("member_access_status",{},token);
   if(access?.premium_access_allowed!==true){message(t("Access not available for this account.","当前账户尚未获得访问权限。"));return}
   // The release switch is checked INSIDE the server-side course RPC again.
   const modules=await rpc("premium_course_modules",{},token);
   if(!Array.isArray(modules))throw new Error("Invalid module response");
   $("module-list").replaceChildren();
   for(const m of modules){
     const block=document.createElement("div");block.className="card";
     block.append(textNode("strong",lang==="zh"?m.title_zh:m.title_en));
     const button=document.createElement("button");button.className="alt";button.textContent=t("Module details","查看章节");
     button.onclick=()=>{ $("question").replaceChildren(textNode("p",t("Lesson selection will be available after the private question index is completed.","私有题目索引完善后可选择课程中的题目。"))) };
     block.append(button);$("module-list").append(block);
   }
   if(!modules.length)$("module-list").append(textNode("p",t("No published modules yet.","暂时没有已发布的章节。")));
   $("locked").classList.add("hidden");$("courses").classList.remove("hidden");
   message(t("Access confirmed by server.","服务器已确认访问权限。"));
 }catch(e){lock();message(t("Private course access is disabled or unavailable. No content was released.","私有课程尚未启用或暂时无法访问，没有泄露付费内容。"))}
}
localise();start();
