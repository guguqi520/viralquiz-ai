/* Optional social links only. No sign-in, follow detection, tracking or rewards. */
(function(root){'use strict';
 const doc=root.document;
 const selected=root.VQLocale?.get()||'en';
 const copy=root.VQCommunityCopy?.[selected]||root.VQCommunityCopy?.en;
 if(!doc||!copy)return;
 doc.querySelectorAll('[data-community]').forEach(item=>{const value=copy[item.dataset.community];if(typeof value==='string')item.textContent=value;});
 doc.title=copy.title;
})(typeof window!=='undefined'?window:globalThis);
