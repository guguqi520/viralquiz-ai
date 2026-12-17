'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const data=require('../mobile/native/web/native-public-data.js');
const root=path.resolve(__dirname,'..');
const source=JSON.parse(fs.readFileSync(path.join(root,'ai-questions.json'),'utf8'));
const bundled={...source,questions:source.questions.slice(0,5)};
const remote={...bundled,questions:bundled.questions.map(q=>[...q])};remote.questions[0][0]='A newly published question';
const dailyStatus=JSON.parse(fs.readFileSync(path.join(root,'daily-status.json'),'utf8'));
const dailyQuestions=JSON.parse(fs.readFileSync(path.join(root,'daily-questions.json'),'utf8'));
function response(value,status=200){return new Response(typeof value==='string'?value:JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});}
(async()=>{
 let cases=0,requests=[];
 let client=data.create({fetchImpl:async(url,options)=>{requests.push({url,options});return response(url.startsWith('https:')?remote:bundled);}});
 let actual=await (await client.fetch('ai-questions.json')).json();assert.equal(actual.questions[0][0],'A newly published question');assert.equal(requests.length,1);assert.equal(requests[0].url,'https://playviralquiz.com/ai-questions.json');assert.equal(requests[0].options.credentials,'omit');assert.equal(requests[0].options.redirect,'error');assert.equal(requests[0].options.headers.Authorization,undefined);cases++;
 requests=[];client=data.create({fetchImpl:async(url)=>{requests.push(url);return url.startsWith('https:')?response('{}',503):response(bundled);}});
 actual=await (await client.fetch('ai-questions.json')).json();assert.deepEqual(actual,bundled);assert.deepEqual(requests,['https://playviralquiz.com/ai-questions.json','ai-questions.json']);cases++;
 client=data.create({fetchImpl:async url=>response(url.startsWith('https:')?'<html>not question data</html>':bundled)});
 assert.deepEqual(await (await client.fetch('ai-questions.json')).json(),bundled);cases++;
 client=data.create({fetchImpl:async url=>response(url.startsWith('https:')?{...bundled,source:'unreviewed-draft'}:bundled)});
 assert.deepEqual(await (await client.fetch('ai-questions.json')).json(),bundled);cases++;
 client=data.create({fetchImpl:async url=>url.startsWith('https:')?new Response('x',{status:200,headers:{'content-length':'2000001'}}):response(bundled)});
 assert.deepEqual(await (await client.fetch('ai-questions.json')).json(),bundled);cases++;
 let aborted=false;client=data.create({timeoutMs:5,fetchImpl:async(url,{signal})=>url.startsWith('https:')?new Promise((_,reject)=>signal.addEventListener('abort',()=>{aborted=true;reject(Error('timeout'));},{once:true})):response(bundled)});
 assert.deepEqual(await (await client.fetch('ai-questions.json')).json(),bundled);assert.equal(aborted,true);cases++;
 requests=[];client=data.create({fetchImpl:async url=>{requests.push(url);throw Error('must not fetch');}});
 for(const route of ['https://evil.example/questions.json','../ai-questions.json','ai-questions.json?url=https://evil.example','i18n.js','free-catalog/../../index.html','free-catalog/logic-0001.js','//evil.example/a.json'])await assert.rejects(client.fetch(route),/not_allowed/);
 assert.equal(requests.length,0);cases++;
 const validate=(status,payload)=>status.publication_id===payload.publication_id&&status.date===payload.date?{publicationId:status.publication_id,general:payload.general}:null;
 requests=[];client=data.create({fetchImpl:async url=>{requests.push(url);const local=!url.startsWith('https:');if(url.endsWith('daily-status.json'))return response(local?dailyStatus:{...dailyStatus,publication_id:'unmatched-new'});return response(dailyQuestions);}});
 actual=await client.daily(validate);assert.equal(actual.publicationId,dailyStatus.publication_id);assert.equal(requests.filter(url=>!url.startsWith('https:')).length,2);cases++;
 requests=[];client=data.create({fetchImpl:async url=>{requests.push(url);if(url.startsWith('https:')&&url.endsWith('daily-questions.json'))throw Error('partial deployment');return response(url.endsWith('daily-status.json')?dailyStatus:dailyQuestions);}});
 assert.equal((await client.daily(validate)).publicationId,dailyStatus.publication_id);assert.ok(requests.includes('daily-status.json'));assert.ok(requests.includes('daily-questions.json'));cases++;
 client=data.create({fetchImpl:async()=>response({schema_version:99})});await assert.rejects(client.daily(validate),/unavailable/);cases++;
 // Caller retains its independent hash and answer validators after fetching.
 let cancelled=false;client=data.create({fetchImpl:async url=>url.startsWith('https:')?new Response(new ReadableStream({start(controller){controller.enqueue(new Uint8Array(2000001));},cancel(){cancelled=true;}})):response(bundled)});
 assert.deepEqual(await (await client.fetch('ai-questions.json')).json(),bundled);assert.equal(cancelled,true);cases++;
 const shard={schema_version:1,audience:'free',category:'logic',rows:bundled.questions.map((question,i)=>({free_only:true,id:'logic-'+i,question}))};
 const pointer={name:'logic-0000.json',count:5,sha256:require('node:crypto').createHash('sha256').update(JSON.stringify(shard)).digest('hex')};
 const manifest={schema_version:1,status:'PUBLIC_ONLY_CATALOG_STAGE_NOT_DEPLOYED',audience:'free',contains_premium:false,contains_adult:false,publication_authorized:false,question_count:5,categories:{logic:{question_count:5,shards:[pointer]}}};
 client=data.create({fetchImpl:async url=>response(url.endsWith('manifest.json')?manifest:shard)});
 assert.deepEqual(await (await client.fetch('free-catalog/manifest.json')).json(),manifest);assert.equal(require('node:crypto').createHash('sha256').update(Buffer.from(await (await client.fetch('free-catalog/logic-0000.json')).arrayBuffer())).digest('hex'),pointer.sha256);cases++;
 client=data.create({fetchImpl:async url=>response(url.startsWith('https:')?{...manifest,contains_premium:true}:manifest)});assert.deepEqual(await (await client.fetch('free-catalog/manifest.json')).json(),manifest);cases++;
 const localTrends={asOf:'2026-12-17',days:7,top:[]};
 const popular={...localTrends,top:['logic','visual']};
 assert(!data.allowed('play-trends.json?user=1'));
 for(const invalid of [{...popular,emails:[]},{...popular,top:['logic','logic']},{...popular,top:['premium']},{...popular,days:30}]){
  client=data.create({fetchImpl:async url=>response(url.startsWith('https:')?invalid:localTrends)});
  assert.deepEqual(await (await client.fetch('play-trends.json')).json(),localTrends);cases++;
 }
 client=data.create({fetchImpl:async(url,opts)=>{
  assert.equal(url,'https://playviralquiz.com/play-trends.json');assert.equal(opts.credentials,'omit');return response(popular);
 }});
 assert.deepEqual(await (await client.fetch('play-trends.json')).json(),popular);cases++;
 const player=fs.readFileSync(path.join(root,'free-library-player.js'),'utf8');assert.match(player,/await digest\(bytes\)!==pointer\.sha256/);assert.match(player,/!validQuestion\(item\.question\)/);cases++;
 console.log(JSON.stringify({nativePublicDataCases:cases,fixedOrigin:'https://playviralquiz.com',remoteExecutableFiles:0}));
})().catch(error=>{console.error(error);process.exitCode=1;});
