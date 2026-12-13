/* Read public copy only. No network, question generation or private content. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const files=['i18n-core.js','i18n-pages.js','i18n-account.js','i18n-age.js','i18n-password.js',
 'premium-learning-copy.js','premium-value-copy.js','puzzle-lab-copy.js','training-copy.js',
 'question-feedback-copy.js','social-auth-copy.js','voucher-copy.js',
 'mobile/native/web/native-shell-copy.js','mobile/native/web/native-messages.js','mobile/native/ios/discovery-copy.js'];
function extract(){
 const namespaces={};
 function capture(namespace,catalog){
  namespaces[namespace]??={en:{},'zh-CN':{}};
  for(const locale of ['en','zh-CN'])Object.assign(namespaces[namespace][locale],catalog[locale]);
 }
 const context={VQLocale:{register:capture},document:{readyState:'loading',addEventListener(){},querySelectorAll(){return[];}}};
 context.window=context;context.globalThis=context;vm.createContext(context);
 for(const file of files)vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
 for(const [namespace,file,exportName]of[
  ['community','community-copy.js','VQCommunityCopy'],
  ['nativeAge','mobile/native/web/native-age-copy.js','VQNativeAgeCopy']
 ]){vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});capture(namespace,context[exportName]);}
 capture('iosPreview',JSON.parse(fs.readFileSync(path.join(root,'mobile/native/ios/preview-copy.json'),'utf8')));
 // This file starts its network behavior after the copy declaration. Do not run it.
 const deletion=fs.readFileSync(path.join(root,'account-deletion.js'),'utf8').split('const $=')[0]+'})();';
 vm.runInContext(deletion,context,{filename:'account-deletion.js:copy'});
 let nativePrivacy;
 const previous=context.VQLocale.register;context.VQLocale.register=(namespace,catalog)=>{nativePrivacy=catalog;};
 vm.runInContext(fs.readFileSync(path.join(root,'mobile/native/web/native-privacy.js'),'utf8'),context,{filename:'native-privacy.js'});
 context.VQLocale.register=previous;capture('nativePrivacy',nativePrivacy);
 return namespaces;
}
if(require.main===module){
 const namespaces=extract(),output=path.join(root,'localization');fs.mkdirSync(path.join(output,'pending'),{recursive:true});
 const source={schema_version:1,namespaces};
 const source_sha256=crypto.createHash('sha256').update(JSON.stringify(source)).digest('hex');
 fs.writeFileSync(path.join(output,'source-ui.json'),JSON.stringify({...source,source_sha256},null,2)+'\n');
 for(const locale of ['id','ko']){
  const target=path.join(output,'pending',locale+'.json');
  if(fs.existsSync(target))continue;
  const pending=Object.fromEntries(Object.entries(namespaces).map(([name,rows])=>[name,Object.fromEntries(Object.keys(rows.en).map(key=>[key,null]))]));
  fs.writeFileSync(target,JSON.stringify({locale,source_sha256,namespaces:pending},null,2)+'\n');
 }
 console.log(JSON.stringify({source_sha256,namespaces:Object.fromEntries(Object.entries(namespaces).map(([name,rows])=>[name,Object.keys(rows.en).length]))},null,2));
}
module.exports={extract};
