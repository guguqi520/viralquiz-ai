/* ViralQuiz PWA installation: show a real button only if the browser supports
   an actual install prompt. No tracking, notifications or native billing. */
(function(root){
 "use strict";
 const api={
  attach(win,doc){
   let pending=null;
   const button=doc.getElementById("install-app");
   if(!button)return;
   const hide=()=>{pending=null;button.hidden=true;};
   hide();
   if(win.matchMedia?.("(display-mode: standalone)")?.matches||
      win.navigator?.standalone===true)return;
   win.addEventListener("beforeinstallprompt",event=>{
    if(!event||typeof event.prompt!=="function")return;
    event.preventDefault();
    pending=event;button.hidden=false;
   });
   win.addEventListener("appinstalled",hide);
   button.addEventListener("click",async()=>{
    if(!pending)return;
    const prompt=pending;hide();
    try{await prompt.prompt();}catch{}
   });
  }
 };
 root.VQInstall=api;
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
