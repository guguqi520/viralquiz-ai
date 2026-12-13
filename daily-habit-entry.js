(function(root){'use strict';
async function mount(){
 const link=document.querySelector('[data-daily-habit-link]');if(!link||!root.VQDailyHabitAPI)return;
 await root.VQDailyHabitAPI.ready;if(!link.isConnected||!root.VQDailyHabitAPI.hasSession())return;
 const marker=root.VQDailyHabitAPI.sessionMarker();
 try{const state=await root.VQDailyHabitAPI.request('status',{locale:root.VQLocale.get()});if(!link.isConnected||root.VQDailyHabitAPI.sessionMarker()!==marker)return;const target=link.querySelector('[data-habit-count]');if(target&&state.enrolled)target.textContent=String(state.progress?.current||0)+' '+root.VQDailyHabitCopy[root.VQLocale.get()].days;}catch{}
}
root.VQDailyHabitEntry=Object.freeze({mount});
})(window);
