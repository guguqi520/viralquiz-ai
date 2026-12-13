/* Presentation only. Codes are never persisted, logged, or treated as payment evidence. */
(function(root){'use strict';
 const normalize=value=>typeof value==='string'&&/^[A-Za-z0-9-]{1,80}$/.test(value.trim())?value.trim():null;
 const message=key=>root.VQLocale?.message('voucher.'+key)||root.VQVoucherCopy?.en?.[key]||'';
 function mount(platform){
  const document=root.document,box=document?.getElementById('redeem-code');if(!box)return null;
  const input=document.getElementById('voucher-code'),description=document.getElementById('voucher-description');
  const nativeActions=document.getElementById('voucher-native-actions'),copy=document.getElementById('voucher-copy');
  const status=document.getElementById('voucher-status'),inputSection=document.getElementById('voucher-input-section');
  description.textContent=message(platform==='google_play'?'googleBody':platform==='apple_storekit2'?'appleBody':'webBody');
  inputSection.hidden=platform==='apple_storekit2';
  if(nativeActions)nativeActions.hidden=platform!=='google_play';
  function notice(key){if(status){status.textContent=key?message(key):'';status.hidden=!key;}}
  function value(){if(!input.value.trim())return '';const code=normalize(input.value);if(!code){notice('invalid');input.focus?.();}return code;}
  if(copy)copy.onclick=async()=>{
   const code=value();if(!code){notice('invalid');return;}
   try{if(!root.navigator?.clipboard?.writeText)throw Error('clipboard_unavailable');await root.navigator.clipboard.writeText(code);notice('copied');}
   catch{input.focus?.();input.select?.();notice('copyFailed');}
  };
  input.addEventListener?.('input',()=>notice(''));
  root.addEventListener?.('pagehide',()=>{input.value='';notice('');});
  function openFromHash(){if(root.location?.hash==='#redeem-code')box.open=true;}
  root.addEventListener?.('hashchange',openFromHash);
  openFromHash();
  return Object.freeze({value,notice,disable:busy=>{input.disabled=busy===true;if(copy)copy.disabled=busy===true;}});
 }
 const api=Object.freeze({normalize,message,mount});root.VQVoucher=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
