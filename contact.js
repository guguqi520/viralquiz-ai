/* Contact form shares the same private feedback transport as question reports. */
(()=>{"use strict";
const params=new URLSearchParams(location.search),provided=params.get("question_id"),questionRef=window.VQQuestionFeedback.validReference(provided)?provided:undefined;
const rawMode=params.get("mode"),mode=rawMode&&/^[a-z0-9][a-z0-9-]{0,39}$/.test(rawMode)?rawMode:"contact";
const topic=questionRef?"unclear_question":"contact",buttons=[...document.querySelectorAll("[data-support-topic]")];
const controller=window.VQQuestionFeedback.mountForm(document.getElementById("contact-form"),{surface:"contact",mode,questionRef,editReference:true,hideTopic:true,locale:window.VQLocale?.get()||"en",topic});
const selected=value=>{for(const button of buttons){button.setAttribute("aria-pressed",String(button.dataset.supportTopic===value));button.setAttribute("aria-controls","contact-form");}};
selected(topic);
for(const button of buttons)button.addEventListener("click",()=>{
 if(!controller.setTopic(button.dataset.supportTopic))return;selected(button.dataset.supportTopic);document.getElementById("contact-form").scrollIntoView({block:"start",behavior:"auto"});
});
})();
