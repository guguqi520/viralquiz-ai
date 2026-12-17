/* Read approved public quiz data only. All executable code stays in the APK. */
(function(root){'use strict';
 const ORIGIN='https://playviralquiz.com/';
 const FIXED=new Set(['play-trends.json','ai-questions.json','daily-status.json','daily-questions.json','free-catalog/manifest.json']);
 const SHARD=/^free-catalog\/(logic|trivia|visual|featured|ai)-[0-9]{4}\.json$/;
 function allowed(path){return typeof path==='string'&&(FIXED.has(path)||SHARD.test(path));}
 function question(q){return Array.isArray(q)&&q.length===4&&typeof q[0]==='string'&&typeof q[1]==='string'&&q[0].length>0&&q[1].length>0&&q[0].length<=350&&q[1].length<=350&&Array.isArray(q[2])&&q[2].length>=2&&q[2].length<=16&&q[2].every(a=>typeof a==='string'&&a.length>0&&a.length<=350)&&Number.isInteger(q[3])&&q[3]>=0&&q[3]<q[2].length;}
 function shape(path,value){
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  if(path==='play-trends.json'){
   return Object.keys(value).sort().join(',')==='asOf,days,top'&&value.days===7&&typeof value.asOf==='string'&&
    /^\d{4}-\d{2}-\d{2}$/.test(value.asOf)&&Array.isArray(value.top)&&value.top.length<=6&&
    new Set(value.top).size===value.top.length&&value.top.every(k=>['logic','trivia','visual','featured','ai','mixed'].includes(k));
  }
  if(path==='ai-questions.json')return ['openai','mixed-reviewed-general'].includes(value.source)&&Array.isArray(value.questions)&&value.questions.length>=5&&value.questions.length<=10000&&value.questions.every(question);
  if(path==='daily-status.json')return value.schema_version===2&&value.status==='published'&&typeof value.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value.date)&&typeof value.publication_id==='string'&&value.counts?.general===5&&Array.isArray(value.general_ids)&&value.general_ids.length===5;
  if(path==='daily-questions.json')return value.schema_version===2&&typeof value.date==='string'&&typeof value.publication_id==='string'&&Array.isArray(value.general)&&value.general.length===5&&value.general.every(question);
  if(path==='free-catalog/manifest.json')return value.schema_version===1&&value.status==='PUBLIC_ONLY_CATALOG_STAGE_NOT_DEPLOYED'&&value.audience==='free'&&value.contains_premium===false&&value.contains_adult===false&&value.publication_authorized===false&&value.categories&&typeof value.categories==='object'&&!Array.isArray(value.categories)&&Number.isInteger(value.question_count)&&value.question_count>=5&&Object.entries(value.categories).every(([category,spec])=>
   /^(logic|trivia|visual|featured|ai)$/.test(category)&&Number.isInteger(spec?.question_count)&&spec.question_count>=5&&Array.isArray(spec.shards)&&spec.shards.length>0&&spec.shards.length<=1500&&
   spec.shards.every(shard=>SHARD.test('free-catalog/'+shard?.name)&&shard.name.startsWith(category+'-')&&/^[a-f0-9]{64}$/.test(shard.sha256||'')&&Number.isInteger(shard.count)&&shard.count>0&&shard.count<=250)&&spec.shards.reduce((total,shard)=>total+shard.count,0)===spec.question_count);
  const match=SHARD.exec(path);
  return !!match&&value.schema_version===1&&value.audience==='free'&&value.category===match[1]&&Array.isArray(value.rows)&&value.rows.length>0&&value.rows.length<=250&&value.rows.every(row=>row?.free_only===true&&typeof row.id==='string'&&row.id.startsWith(match[1]+'-')&&question(row.question));
 }
 function limitFor(path){return path==='play-trends.json'?512:path==='ai-questions.json'?2000000:path==='free-catalog/manifest.json'?85000:SHARD.test(path)?180000:200000;}
 function create({fetchImpl=root.fetch.bind(root),timeoutMs=4000}={}){
  async function read(path,remote,options={}){
   if(!allowed(path))throw Error('native_public_path_not_allowed');
   const max=limitFor(path),control=new AbortController(),signal=options.signal;
   const abort=()=>control.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
   const timer=setTimeout(abort,timeoutMs);
   try{
    const response=await fetchImpl((remote?ORIGIN:'')+path,{method:'GET',credentials:'omit',redirect:'error',cache:remote?'no-cache':'force-cache',referrerPolicy:'no-referrer',headers:{Accept:'application/json'},signal:control.signal});
    if(!response?.ok)throw Error('native_public_data_unavailable');
    const size=Number(response.headers?.get('content-length'));
    if(Number.isFinite(size)&&size>max)throw Error('native_public_data_oversized');
    let bytes;
    if(response.body?.getReader){
     const reader=response.body.getReader(),chunks=[];let length=0;
     while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>max){await reader.cancel();throw Error('native_public_data_oversized');}chunks.push(value);}
     bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    }else{bytes=new Uint8Array(await response.arrayBuffer());if(bytes.byteLength>max)throw Error('native_public_data_oversized');}
    const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    if(!shape(path,value))throw Error('native_public_data_invalid');
    return {bytes,value};
   }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  }
  async function fetchData(path,options={}){
   if(!allowed(path))throw Error('native_public_path_not_allowed');
   let result;
   try{result=await read(path,true,options);}catch{result=await read(path,false,options);}
   return new Response(result.bytes,{status:200,headers:{'Content-Type':'application/json'}});
  }
  async function daily(validate){
   if(typeof validate!=='function')throw Error('daily_validator_required');
   // A daily status and its questions always come from one source. Never mix a
   // new remote status with an old bundled batch during a partial deployment.
   for(const remote of [true,false]){
    try{
     const [status,payload]=await Promise.all([read('daily-status.json',remote),read('daily-questions.json',remote)]);
     const valid=validate(status.value,payload.value);if(valid)return valid;
    }catch{/* Try the complete reviewed bundled pair, then fail closed. */}
   }
   throw Error('native_daily_batch_unavailable');
  }
  return Object.freeze({fetch:fetchData,daily});
 }
 const api=Object.freeze({allowed,shape,create});root.VQNativePublicData=api;
 if(root.fetch)root.VQNativeData=create();
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
