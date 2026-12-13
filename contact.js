/* Contact form shares the same private feedback transport as question reports. */
(()=>{"use strict";
const params=new URLSearchParams(location.search),provided=params.get("question_id"),questionRef=window.VQQuestionFeedback.validReference(provided)?provided:undefined;
const rawMode=params.get("mode"),mode=rawMode&&/^[a-z0-9][a-z0-9-]{0,39}$/.test(rawMode)?rawMode:"contact";
const controller=window.VQQuestionFeedback.mountForm(document.getElementById("contact-form"),{surface:"contact",mode,questionRef,editReference:true,locale:window.VQLocale?.get()||"en",topic:questionRef?"unclear_question":"contact"});
for(const button of document.querySelectorAll("[data-support-topic]"))button.addEventListener("click",()=>{
 controller.setTopic(button.dataset.supportTopic);document.getElementById("contact-form").scrollIntoView({block:"start",behavior:"auto"});
});
})();
