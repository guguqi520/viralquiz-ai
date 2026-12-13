'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const catalog=require('../voucher-copy.js');
const code=fs.readFileSync(require.resolve('../voucher-entry.js'),'utf8');
function fixture(platform,locale='en',hash=''){
 const names=['redeem-code','voucher-code','voucher-description','voucher-native-actions','voucher-copy','voucher-status','voucher-input-section'];
 const nodes=Object.fromEntries(names.map(id=>[id,{id,value:'',textContent:'',hidden:false,disabled:false,open:false,events:{},
  addEventListener(name,fn){this.events[name]=fn;},focus(){this.focused=true;},select(){this.selected=true;}}]));
 const writes=[],navigation=[],listeners={};
 const window={document:{getElementById:id=>nodes[id]},VQVoucherCopy:catalog,
  VQLocale:{message:key=>catalog[locale][key.split('.')[1]]},
  navigator:{clipboard:{writeText:async value=>writes.push(value)}},
  location:{hash,assign:url=>navigation.push(url)},addEventListener:(name,fn)=>listeners[name]=fn};
 vm.runInNewContext(code,{window});
 const api=window.VQVoucher.mount(platform);
 return {api,nodes,writes,navigation,window,listeners};
}
test('all supported locales contain every redeem-code message and use their selected language',()=>{
 assert.deepEqual(Object.keys(catalog),['en','zh-CN','es','pt-BR','ja','de','fr',...require('../i18n-new-locales.js').ready]);
 const keys=Object.keys(catalog.en).sort();
 for(const [locale,copy] of Object.entries(catalog)){
  assert.deepEqual(Object.keys(copy).sort(),keys);
  for(const value of Object.values(copy))assert.equal(typeof value,'string');
  const f=fixture('web',locale);
  assert.equal(f.nodes['voucher-description'].textContent,copy.webBody);
  assert.equal(f.nodes['voucher-native-actions'].hidden,true);
  assert.equal(f.nodes['redeem-code'].open,false);
 }
});
test('initial account deep link opens the collapsed entry without redeeming or buying',()=>{
 const f=fixture('web','zh-CN','#redeem-code');
 assert.equal(f.nodes['redeem-code'].open,true);
 assert.deepEqual(f.navigation,[]);assert.deepEqual(f.writes,[]);
});
test('same-page account deep link opens the entry after mount without redeeming or buying',()=>{
 const f=fixture('web','en');
 assert.equal(f.nodes['redeem-code'].open,false);
 f.window.location.hash='#other-section';f.listeners.hashchange();
 assert.equal(f.nodes['redeem-code'].open,false,'Unrelated anchors do not open the code entry');
 f.nodes['voucher-code'].value='SYNTHETIC-CODE';
 f.window.location.hash='#redeem-code';f.listeners.hashchange();
 assert.equal(f.nodes['redeem-code'].open,true);
 assert.equal(f.nodes['voucher-code'].value,'SYNTHETIC-CODE','Hash navigation only expands the disclosure');
 assert.deepEqual(f.navigation,[]);assert.deepEqual(f.writes,[]);
 assert.equal(f.window.membership,undefined);assert.equal(f.window.entitlementGranted,undefined);
});
test('malformed code cannot silently become a full-price request',()=>{
 const f=fixture('web');
 for(const value of ['https://evil.invalid','CODE&price=1','<script>','a'.repeat(81),'CODE\nOTHER','全角']){
  f.nodes['voucher-code'].value=value;assert.equal(f.api.value(),null);
  assert.equal(f.nodes['voucher-status'].textContent,catalog.en.invalid);
 }
 f.nodes['voucher-code'].value='';assert.equal(f.api.value(),'');
 f.nodes['voucher-code'].value='  Synthetic-Code-42  ';assert.equal(f.api.value(),'Synthetic-Code-42');
 assert.deepEqual(f.navigation,[]);
});
test('Android copies only into the clipboard and keeps redemption in the existing Play payment sheet',async()=>{
 const f=fixture('google_play');
 assert.equal(f.nodes['voucher-native-actions'].hidden,false);
 assert.equal(f.nodes['voucher-description'].textContent,catalog.en.googleBody);
 f.nodes['voucher-code'].value='SYNTHETIC-CODE';await f.nodes['voucher-copy'].onclick();
 assert.deepEqual(f.writes,['SYNTHETIC-CODE']);assert.deepEqual(f.navigation,[]);
 assert.equal(f.nodes['voucher-status'].textContent,catalog.en.copied);
 assert.equal(f.window.membership,undefined);assert.equal(f.window.entitlementGranted,undefined);
 f.api.disable(true);assert.equal(f.nodes['voucher-code'].disabled,true);assert.equal(f.nodes['voucher-copy'].disabled,true);
});
test('clipboard denial has a manual copy fallback without claiming redemption',async()=>{
 const f=fixture('google_play');f.window.navigator.clipboard.writeText=async()=>{throw Error('denied');};
 f.nodes['voucher-code'].value='SYNTHETIC-CODE';await f.nodes['voucher-copy'].onclick();
 assert.equal(f.nodes['voucher-code'].selected,true);
 assert.equal(f.nodes['voucher-status'].textContent,catalog.en.copyFailed);
 assert.deepEqual(f.navigation,[]);
});
test('iOS preview accurately hides unsupported redemption controls',()=>{
 const f=fixture('apple_storekit2','fr');
 assert.equal(f.nodes['voucher-input-section'].hidden,true);
 assert.equal(f.nodes['voucher-native-actions'].hidden,true);
 assert.equal(f.nodes['voucher-description'].textContent,catalog.fr.appleBody);
 assert.deepEqual(f.navigation,[]);
});
