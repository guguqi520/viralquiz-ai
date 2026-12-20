/* A player's actual result or earned milestone, rendered locally. No invented
 * ranking, account identifier, email, location, or private question is shared. */
(function(root){'use strict';
 const copy={
  en:['Your achievement','Share image','Save image','Close','MY RESULT','Can you beat my result?','Correct answers','Best streak','days','Milestone unlocked','Image ready. Save it to share.','Image saved.','Sharing is unavailable. Try saving the image.'],
  'zh-CN':['我的成就','分享图片','保存图片','关闭','我的成绩','你能超越我的成绩吗？','答对题数','最长连对','天','解锁新奖杯','图片已生成，可保存后分享。','图片已保存。','暂时无法分享，请尝试保存图片。'],
  'zh-TW':['我的成就','分享圖片','儲存圖片','關閉','我的成績','你能超越我的成績嗎？','答對題數','最長連對','天','解鎖新獎盃','圖片已產生，可儲存後分享。','圖片已儲存。','暫時無法分享，請嘗試儲存圖片。'],
  es:['Tu logro','Compartir imagen','Guardar imagen','Cerrar','MI RESULTADO','¿Puedes superar mi resultado?','Respuestas correctas','Mejor racha','días','Nuevo hito','Imagen lista. Guárdala para compartir.','Imagen guardada.','No se puede compartir. Prueba a guardar la imagen.'],
  'pt-BR':['Sua conquista','Compartilhar imagem','Salvar imagem','Fechar','MEU RESULTADO','Consegue superar meu resultado?','Respostas certas','Melhor sequência','dias','Nova conquista','Imagem pronta. Salve para compartilhar.','Imagem salva.','Não foi possível compartilhar. Tente salvar a imagem.'],
  ja:['あなたの記録','画像を共有','画像を保存','閉じる','今回の記録','この記録を超えられる？','正解数','最高連続正解','日','新しい実績を達成','画像を保存して共有できます。','画像を保存しました。','共有できません。画像の保存をお試しください。'],
  de:['Dein Erfolg','Bild teilen','Bild speichern','Schließen','MEIN ERGEBNIS','Kannst du mein Ergebnis schlagen?','Richtige Antworten','Beste Serie','Tage','Neuer Meilenstein','Bild bereit. Zum Teilen speichern.','Bild gespeichert.','Teilen nicht möglich. Versuche das Bild zu speichern.'],
  fr:['Ta réussite','Partager l’image','Enregistrer l’image','Fermer','MON RÉSULTAT','Peux-tu battre mon résultat ?','Bonnes réponses','Meilleure série','jours','Nouveau palier','Image prête. Enregistre-la pour la partager.','Image enregistrée.','Partage indisponible. Essaie d’enregistrer l’image.'],
  id:['Pencapaianmu','Bagikan gambar','Simpan gambar','Tutup','HASIL SAYA','Bisakah kamu mengalahkan hasilku?','Jawaban benar','Rentetan terbaik','hari','Pencapaian baru','Gambar siap. Simpan untuk dibagikan.','Gambar disimpan.','Belum dapat dibagikan. Coba simpan gambarnya.'],
  ko:['나의 성취','이미지 공유','이미지 저장','닫기','나의 기록','내 기록을 넘을 수 있나요?','정답 수','최고 연속 정답','일','새로운 목표 달성','이미지를 저장한 후 공유하세요.','이미지가 저장되었습니다.','공유할 수 없습니다. 이미지를 저장해 보세요.']
 };
 function locale(){
  let value='en';try{value=String(root.VQLocale?.get?.()||'en').replace(/_/g,'-');}catch{}
  if(copy[value])return value;
  const low=value.toLowerCase();if(low.startsWith('zh'))return /hant|tw|hk|mo/.test(low)?'zh-TW':'zh-CN';
  if(low.startsWith('pt'))return 'pt-BR';return copy[low.split('-')[0]]?low.split('-')[0]:'en';
 }
 const wordsFor=value=>copy[value]||copy.en;
 const t=i=>wordsFor(locale())[i];
 function clean(value,max=90){return typeof value==='string'?Array.from(value.replace(/[\u0000-\u001f\u007f]/g,' ').trim()).slice(0,max).join(''):'';}
 function normalise(value={}){
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid_achievement');
  const n=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max?v:null;
  const total=n(value.total,1000),score=n(value.score,1000),days=n(value.days,36500),streak=n(value.streak,1000);
  if((total===null||total<1||score===null||score>total)&&(days===null||days<1))throw Error('invalid_achievement');
  // A public landing page cannot accidentally carry an account identifier,
  // private challenge token, or arbitrary query/hash from a calling surface.
  const url='https://playviralquiz.com/';
  return Object.freeze({title:clean(value.title,70)||'ViralQuiz',score:total&&score!==null?score:null,total,days,streak,url});
 }
 function rounded(ctx,x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
 function fit(ctx,text,width,size,min=30){let font=size;for(;;){ctx.font='800 '+font+'px system-ui, sans-serif';if(ctx.measureText(text).width<=width||font<=min)return font;font=Math.max(min,font-2);}}
 function ellipsis(ctx,value,width){let result=Array.from(value.trimEnd());while(result.length&&ctx.measureText(result.join('')+'…').width>width)result.pop();return result.join('')+'…';}
 function titleRows(ctx,value,width){
  // Prefer a balanced break between words in the narrower illustrated header.
  if(ctx.measureText(value).width<=width)return [value];
  let best=null,maxLine=width;
  for(const space of value.matchAll(/\s+/gu)){
   const left=value.slice(0,space.index),right=value.slice(space.index+space[0].length);
   const widest=Math.max(ctx.measureText(left).width,ctx.measureText(right).width);
   if(widest<=maxLine){best=[left,right];maxLine=widest;}
  }
  if(best)return best;
  const rows=[];let line='';
  for(const char of Array.from(value)){
   if(line&&ctx.measureText(line+char).width>width){
    if(rows.length===1){rows.push(ellipsis(ctx,line,width));return rows;}
    rows.push(line.trimEnd());line=char.trimStart();
   }else line+=char;
  }
  if(line)rows.push(line);return rows;
 }
 // Both files ship with the app. A missing or slow asset must not block a result.
 function artwork(src){
  return new Promise(resolve=>{
   const img=new root.Image();
   const finish=value=>{clearTimeout(timer);img.onload=img.onerror=null;resolve(value);};
   const timer=setTimeout(()=>finish(null),1800);
   img.onload=()=>finish(img);
   img.onerror=()=>finish(null);
   img.src=src;
  }).catch(()=>null);
 }
 // The home screen owns the local holiday calendar. Use only bundled portraits
 // and fixed coordinates so repeated exports of the same result stay identical.
 function seasonalSky(ctx,winter){
  const tau=Math.PI*2;
  function dot(x,y,r,colour){
   ctx.fillStyle=colour;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
  }
  function glint(x,y,r,colour){
   ctx.fillStyle=colour;ctx.beginPath();ctx.moveTo(x,y-r);
   for(let i=1;i<8;i++){
    const angle=i*tau/8,length=i%2?r*.28:r;
    ctx.lineTo(x+Math.sin(angle)*length,y-Math.cos(angle)*length);
   }
   ctx.fill();
  }
  function firework(x,y,r,colour){
   ctx.strokeStyle=colour;ctx.lineWidth=3;
   ctx.beginPath();
   for(let i=0;i<24;i++){
    const angle=i*tau/24,dx=r*Math.cos(angle),dy=r*Math.sin(angle),size=i%2 ? .72 : 1;
    ctx.moveTo(x+dx*.32,y+dy*.32);ctx.lineTo(x+dx*size,y+dy*size);
    ctx.moveTo(x+dx*(size+.07),y+dy*(size+.07));ctx.lineTo(x+dx*(size+.11),y+dy*(size+.11));
   }
   ctx.stroke();glint(x,y,r*.18,'#ffe4a1');
  }
  for(let i=1;i<=105;i++){
   const x=(i*313)%1080,y=(i*i*29+i*13)%1350;
   if(x<60||x>1020||y<63||x>670&&y<416||y>925&&(x<224||x>856))dot(x,y,i%3+1,'#fff4d799');
  }
  if(winter){
   // A string of warm lights above the logo, with two folded trees below.
   const cord=x=>6+31*Math.sin(Math.PI*x/730);
   ctx.strokeStyle='#dac694a6';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,cord(0));
   for(let x=12;x<=850;x+=12)ctx.lineTo(x,cord(x));
   ctx.stroke();
   for(let i=0;i<12;i++){
    const x=31+i*64,y=cord(x)+6;
    dot(x,y,15,'#ffde9122');dot(x,y,6,['#ffdd82','#a8f8ed','#ff98ac'][i%3]);
   }
   for(const [x,y,size] of [[69,1310,140],[156,1320,83],[922,1320,116],[1037,1310,174]]){
    for(let k=0;k<3;k++){
     const tip=y-size+k*.24*size,w=size*(.22+k*.075),foot=tip+.53*size;
     for(const side of [-1,1]){
      ctx.fillStyle=side<0?'#3faaa7':'#22677e';ctx.beginPath();ctx.moveTo(x,tip);ctx.lineTo(x+side*w,foot);ctx.lineTo(x,foot-.07*size);ctx.fill();
     }
    }
    glint(x,y-size,size*.105,'#ffe098');
   }
  }else{
   firework(116,1165,100,'#fdbc77');firework(969,1152,83,'#99f0ef');
   firework(584,60,58,'#f4a3ff');firework(1021,77,91,'#ffda88');
  }
  for(const [x,y,r] of [[654,192,19],[1036,342,10],[168,958,13],[915,965,18],[227,1234,11],[845,1274,9]])glint(x,y,r,'#ffdb84');
 }
 function seasonalPanel(ctx,winter){
  const rim=ctx.createLinearGradient(64,430,1016,910);
  rim.addColorStop(0,'#ffe6a1');rim.addColorStop(.5,'#8666c4');rim.addColorStop(1,winter?'#8bebe1':'#ffba80');
  ctx.fillStyle=rim;rounded(ctx,61,427,958,486,45);
  const panel=ctx.createLinearGradient(64,430,1016,910);
  panel.addColorStop(0,winter?'#234974':'#4c236e');panel.addColorStop(.52,'#201c48');panel.addColorStop(1,'#2c225e');
  ctx.fillStyle=panel;rounded(ctx,64,430,952,480,42);
  // Keep the score clear even when displaying 1,000 questions or a five-digit milestone.
  for(const x of [133,947]){
   ctx.beginPath();ctx.lineWidth=4;ctx.strokeStyle=winter?'#b5eeffbb':'#ffdf92cc';
   for(let i=0;i<6;i++){
    const angle=i*Math.PI/3,dx=Math.sin(angle),dy=Math.cos(angle);
    const ray=(length,across=0)=>[x+dx*length-dy*across,497+dy*length+dx*across];
    ctx.moveTo(...ray(winter?0:12));ctx.lineTo(...ray(35));
    if(winter){
     ctx.moveTo(...ray(26,-10));ctx.lineTo(...ray(16));ctx.lineTo(...ray(26,10));
    }else{ctx.moveTo(...ray(41));ctx.lineTo(...ray(45));}
   }
   ctx.stroke();
  }
 }
 async function render(value,language=locale()){
  const words=wordsFor(language);
  const model=normalise(value),canvas=root.document.createElement('canvas');canvas.width=1080;canvas.height=1350;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas_unavailable');
  const season=root.VQSeasonFor?root.VQSeasonFor():root.document.documentElement?.dataset?.vqSeason;
  const winter=season==='christmas',festive=winter||season==='newyear';
  const bg=ctx.createLinearGradient(0,0,1080,1350);
  if(festive){
   bg.addColorStop(0,'#111333');bg.addColorStop(.55,winter?'#332768':'#482075');bg.addColorStop(1,winter?'#123352':'#20164e');
  }else{bg.addColorStop(0,'#111c33');bg.addColorStop(1,'#281b4e');}
  ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1350);
  if(festive)seasonalSky(ctx,winter);
  else{
   ctx.strokeStyle='rgba(181,143,255,.15)';ctx.lineWidth=2;for(let y=70;y<1350;y+=85){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(1080,y-210);ctx.stroke();}
  }
  const champion=model.days||model.score===model.total;
  const portrait=festive?(winter?'art-fox-gift.webp':'art-fox-party.webp'):(champion?'art-fox-trophy.webp':'art-fox-cheer.webp');
  const [logo,fox]=await Promise.all([artwork('brand-mark-192.png'),artwork(portrait)]);
  if(fox){
   // Reserve the corner above the score. Preserve the paper silhouette at any aspect ratio.
   const scale=358/Math.max(fox.naturalWidth,fox.naturalHeight);
   const w=fox.naturalWidth*scale,h=fox.naturalHeight*scale;
   ctx.fillStyle='rgba(158,108,255,.15)';ctx.beginPath();ctx.arc(853,218,189,0,Math.PI*2);ctx.fill();
   ctx.fillStyle='rgba(158,108,255,.12)';ctx.beginPath();ctx.arc(853,218,153,0,Math.PI*2);ctx.fill();
   ctx.drawImage(fox,853-w/2,218-h/2,w,h);
  }else{
   ctx.fillStyle='rgba(158,108,255,.12)';ctx.beginPath();ctx.arc(990,330,310,0,Math.PI*2);ctx.fill();
  }
  if(logo)ctx.drawImage(logo,72,66,112,112);
  const name=root.VQLocale?.appName?.()||'ViralQuiz',nameX=logo?205:72;
  ctx.fillStyle='#fff';fit(ctx,name,(fox?640:1000)-nameX,44);ctx.fillText(name,nameX,140);
  ctx.fillStyle='#c9ff8b';ctx.font='700 28px system-ui, sans-serif';ctx.fillText(words[model.days?9:4],78,252);
  const titleWidth=fox?562:920;
  ctx.fillStyle='#f5f6ff';fit(ctx,model.title,2*titleWidth,52,32);
  titleRows(ctx,model.title,titleWidth).forEach((line,index)=>ctx.fillText(line,78,330+index*60));
  if(festive)seasonalPanel(ctx,winter);
  else{ctx.fillStyle='rgba(255,255,255,.055)';rounded(ctx,64,430,952,480,42);}
  ctx.textAlign='center';ctx.fillStyle='#cbff8d';
  if(model.days){fit(ctx,String(model.days),850,220,110);ctx.fillText(String(model.days),540,680);ctx.font='700 50px system-ui, sans-serif';ctx.fillStyle='#fff';ctx.fillText(words[8],540,775);}
  else{const result=model.score+' / '+model.total;fit(ctx,result,850,200,100);ctx.fillText(result,540,680);ctx.font='600 38px system-ui, sans-serif';ctx.fillStyle='#cbd1e8';ctx.fillText(words[6],540,755);if(model.streak){ctx.font='600 31px system-ui, sans-serif';ctx.fillStyle='#bfa2ff';ctx.fillText(words[7]+' · '+model.streak,540,840);}}
  ctx.fillStyle='#fff';ctx.font='700 48px system-ui, sans-serif';const invitation=words[5];fit(ctx,invitation,910,48,30);ctx.fillText(invitation,540,1040);
  ctx.fillStyle='#c9ff8b';rounded(ctx,250,1122,580,82,41);ctx.fillStyle='#122034';ctx.font='800 34px system-ui, sans-serif';ctx.fillText('playviralquiz.com',540,1176);
  ctx.fillStyle=festive?'#ffe4a1':'#c3b4de';ctx.font='500 23px system-ui, sans-serif';ctx.fillText(fox?(language.startsWith('zh')?'ViralQuiz   ·   奇奇 (Quizzy)':'ViralQuiz   ·   Quizzy'):(root.VQLocale?.appName?.()||'ViralQuiz'),540,1282,920);ctx.textAlign='left';
  return {canvas,model,language};
 }
 function plugin(){try{return root.Capacitor?.isNativePlatform?.()&&root.Capacitor.getPlatform?.()==='android'?(root.Capacitor.registerPlugin?.('ViralQuizShare')||root.Capacitor.Plugins?.ViralQuizShare):null;}catch{return null;}}
 let opened=null,pending=null,generation=0;
 function identity(){try{return root.VQPlayer?.identityScope??root.VQNativeSession?.identityScope??null;}catch{return null;}}
 function href(){try{return root.location?.href||null;}catch{return null;}}
 function current(request){return request.generation===generation&&request.identity===identity()&&request.href===href()&&root.document?.visibilityState!=='hidden'&&request.anchor?.isConnected!==false;}
 function cancelPending(){if(pending){generation++;pending=null;}}
 function cancel(){generation++;pending=null;opened?.finish();}
 function nativeBack(event){if(!pending&&!opened)return;event.preventDefault();event.stopImmediatePropagation?.();cancel();}
 root.addEventListener?.('vq:native-back',nativeBack,true);
 root.addEventListener?.('vq:game-state',event=>{if(event.detail?.type==='start')cancel();});
 for(const event of ['vq:home','vq:native-session-changed','pagehide'])root.addEventListener?.(event,cancel);
 root.document?.addEventListener?.('visibilitychange',()=>{if(root.document.visibilityState==='hidden')cancelPending();});
 root.document?.addEventListener?.('keydown',event=>{if(pending&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation?.();cancelPending();}},true);
 async function open(value){
  if(opened||pending||!root.document?.body||root.document.visibilityState==='hidden')return;
  const request={generation:++generation,identity:identity(),href:href(),anchor:root.document.activeElement,language:locale()};
  pending=request;
  let result;
  try{root.dispatchEvent?.(new root.CustomEvent('vq:share-open'));result=await render(value,request.language);}
  catch(error){if(pending===request)pending=null;throw error;}
  if(pending!==request||!current(request)){if(pending===request)pending=null;return;}
  pending=null;
  const {canvas,model}=result,words=wordsFor(request.language),text=i=>words[i];
  const dialog=root.document.createElement('dialog');dialog.className='vq-achievement-dialog';dialog.setAttribute('aria-label',t(0));
  dialog.lang=request.language;dialog.setAttribute('aria-label',text(0));
  const heading=root.document.createElement('h2');heading.textContent=text(0);
  const close=root.document.createElement('button');close.type='button';close.className='vq-achievement-close';close.textContent='×';close.setAttribute('aria-label',text(3));
  const preview=root.document.createElement('div');preview.className='vq-achievement-preview';preview.append(canvas);canvas.setAttribute('role','img');canvas.setAttribute('aria-label',model.title+' '+(model.days?model.days+' '+text(8):model.score+'/'+model.total));
  const actions=root.document.createElement('div');actions.className='vq-achievement-actions';
  const share=root.document.createElement('button');share.type='button';share.textContent=text(1);
  const save=root.document.createElement('button');save.type='button';save.className='secondary';save.textContent=text(2);share.disabled=save.disabled=true;
  const status=root.document.createElement('p');status.className='vq-achievement-status';status.setAttribute('role','status');
  actions.append(share,save);dialog.append(close,heading,preview,actions,status);root.document.body.append(dialog);
  const previous=root.document.activeElement,overflow=root.document.body.style.overflow;root.document.body.style.overflow='hidden';
  const finish=()=>{if(opened?.dialog!==dialog)return;opened=null;root.document.body.style.overflow=overflow;if(dialog.open)dialog.close();dialog.remove();if(previous?.isConnected!==false)try{previous?.focus?.({preventScroll:true});}catch{}};
  opened={dialog,finish};const live=()=>opened?.dialog===dialog&&request.generation===generation&&request.identity===identity()&&request.href===href();
  close.onclick=finish;dialog.addEventListener('close',finish,{once:true});dialog.addEventListener('cancel',event=>{event.preventDefault();finish();});
  try{dialog.showModal();close.focus();}catch(error){finish();throw error;}
  const native=plugin();let data,blob;
  try{data=canvas.toDataURL('image/png');blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));}catch{}
  if(!live())return;
  if(!blob){status.textContent=text(12);return;}
  const filename='ViralQuiz-'+(model.days?'milestone-'+model.days:'result')+'.png';
  const payload={pngBase64:data,title:root.VQLocale?.appName?.()||'ViralQuiz',text:text(5)+' '+model.url};
  function download(){const url=root.URL.createObjectURL(blob),a=root.document.createElement('a');a.href=url;a.download=filename;root.document.body.append(a);a.click();a.remove();setTimeout(()=>root.URL.revokeObjectURL(url),30000);if(live())status.textContent=text(10);}
  status.textContent=text(10);share.disabled=save.disabled=false;
  share.onclick=async()=>{
   if(!live()||share.disabled)return;
   share.disabled=save.disabled=true;
   try{
    if(native)await native.shareImage(payload);
    else{
     const file=new root.File([blob],filename,{type:'image/png'});
     if(root.navigator?.canShare?.({files:[file]})&&root.navigator.share)await root.navigator.share({files:[file],title:root.VQLocale?.appName?.()||'ViralQuiz',text:text(5)+' '+model.url});
     else if(live())status.textContent=text(10);
    }
   }catch(error){if(live()&&error?.name!=='AbortError')status.textContent=text(12);}
   finally{if(live())share.disabled=save.disabled=false;}
  };
  save.onclick=async()=>{
   if(!live()||save.disabled)return;
   share.disabled=save.disabled=true;
   try{
    if(native){const result=await native.saveImage(payload);if(live())status.textContent=result?.saved===true?text(11):text(result?.cancelled===true?10:12);}
    else if(typeof root.showSaveFilePicker==='function'){
     const handle=await root.showSaveFilePicker({suggestedName:filename,types:[{description:'PNG',accept:{'image/png':['.png']}}]});
     const writer=await handle.createWritable();await writer.write(blob);await writer.close();if(live())status.textContent=text(11);
    }else download();
   }catch(error){if(live()&&error?.name!=='AbortError')status.textContent=text(12);}finally{if(live())share.disabled=save.disabled=false;}
  };
 }
 function mount(target,value){
  if(!target||!root.document)return null;
  target.querySelector?.('[data-achievement-share]')?.remove();
  const button=root.document.createElement('button');button.type='button';button.className='secondary vq-achievement-button';button.dataset.achievementShare='true';button.textContent=t(1);
  button.onclick=()=>{void open(typeof value==='function'?value():value).catch(()=>{});};target.append(button);return button;
 }
 const api=Object.freeze({normalise,render,open,mount,close:cancel});root.VQAchievementShare=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
