/* Actual PostgreSQL transactions; refuses remote targets. Synthetic accounts,
 * published-source fixtures and exact already-public catalog projection only.
 * VQ_HABIT_PG_MODULE: existing pg 8.16.3 module. --embedded needs VQ_PG_BIN. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomUUID,createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const {Client}=require(process.env.VQ_HABIT_PG_MODULE||'pg'),rules=require('../daily-habit-rules.js');
const root=path.resolve(__dirname,'..');
let config,embedded=null,db,checks=0;
async function connection(){const c=new Client(config);await c.connect();return c;}
async function value(sql,params=[]){return (await db.query(sql,params)).rows[0]?.v;}
async function test(name,fn){await fn();checks++;console.log('PASS '+name);}
async function setup(){
 if(process.argv.includes('--embedded')){
  const bin=process.env.VQ_PG_BIN;if(!bin)throw Error('VQ_PG_BIN required');
  const server=require('node:net').createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const port=server.address().port;await new Promise(r=>server.close(r));
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vq-habit-synthetic-'));
  execFileSync(path.join(bin,'initdb'),['-D',path.join(dir,'data'),'-A','trust','-U','postgres','--no-locale','--encoding=UTF8'],{stdio:'pipe',timeout:30000});
  execFileSync(path.join(bin,'pg_ctl'),['-D',path.join(dir,'data'),'-l',path.join(dir,'server.log'),'-o',"-p "+port+" -h 127.0.0.1 -c unix_socket_directories=''",'-w','start'],{stdio:'pipe',timeout:30000});
  embedded={bin,dir};config={host:'127.0.0.1',port,user:'postgres',database:'postgres',password:''};
  const c=await connection();await c.query('CREATE DATABASE vq_daily_habit_test');await c.end();config.database='vq_daily_habit_test';
 }else{
  const host=process.env.PGHOST||'127.0.0.1',database=process.env.PGDATABASE||'';
  if(!['localhost','127.0.0.1','::1'].includes(host)||!/^vq_daily_habit_test(?:_[a-z0-9_]+)?$/.test(database))throw Error('Only explicitly named localhost synthetic database allowed');
  config={host,port:Number(process.env.PGPORT||5432),user:process.env.PGUSER||'postgres',database,password:process.env.PGPASSWORD||''};
 }
 db=await connection();
 await db.query(fs.readFileSync(path.join(__dirname,'daily_habit_pg_bootstrap.sql'),'utf8'));
 const guard=fs.readFileSync(path.join(root,'supabase/migrations/20261210214201_daily_question_automation_candidate_guards_v1.sql'),'utf8');
 const from=guard.indexOf('CREATE FUNCTION general_content.daily_candidate_shape_valid_v1');
 await db.query(guard.slice(from,guard.indexOf('REVOKE ALL ON FUNCTION',from)));
 await db.query(fs.readFileSync(path.join(root,'supabase/migrations/20261213051739_daily_habit_service_v1.sql'),'utf8'));
 await db.query(fs.readFileSync(path.join(__dirname,'daily_habit_pg_seed.sql'),'utf8'));
}
async function user({zone='UTC',age=true}={}){
 const id=randomUUID(),sid=randomUUID();await db.query('INSERT INTO auth.users(id) VALUES($1)',[id]);
 await db.query("INSERT INTO auth.sessions(id,user_id,not_after) VALUES($1,$2,'2099-01-01')",[sid,id]);
 if(age)await db.query("INSERT INTO player_insights.profiles VALUES($1,'18_or_over','2020-01-01','2026-12-12')",[id]);
 const u={id,sid,zone};if(zone)assert.equal((await call(u,'enroll',{time_zone:zone})).ok,age);return u;
}
async function call(u,action,payload={},clock='2030-01-01T10:00:00Z',client=db){
 return (await client.query('SELECT daily_habit.action_at_v1($1,$2,$3,$4::jsonb,$5::timestamptz) AS v',[u.id,u.sid,action,JSON.stringify(payload),clock])).rows[0].v;
}
async function start(u,day,locale='en'){const r=await call(u,'start',{locale,request_id:randomUUID()},day);assert.equal(r.ok,true,JSON.stringify(r));return r;}
async function answerRound(u,s,day){
 let r=s;for(let pos=r.session.answered_count+1;pos<=5;pos++){
  const q=pos===s.question?.position?s.question:r.next_question;assert(q&&q.position===pos);
  r=await call(u,'answer',{session_id:s.session.id,position:pos,selected_index:0,request_id:randomUUID()},day);
  assert.equal(r.ok,true,JSON.stringify(r));
 }return r;
}
async function denied(c,sql){await assert.rejects(c.query(sql),e=>e.code==='42501');}
async function main(){
 await setup();console.log('PostgreSQL '+await value("SELECT current_setting('server_version') AS v"));
 await test('private FORCE RLS and no client/service-role table or import access',async()=>{
  assert.equal(await value("SELECT bool_and(c.relrowsecurity AND c.relforcerowsecurity) AS v FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='daily_habit' AND c.relkind='r'"),true);
  for(const role of ['anon','authenticated','service_role']){
   const c=await connection();try{await c.query('SET ROLE '+role);
    await denied(c,'SELECT * FROM daily_habit.accounts');
    await denied(c,"SELECT daily_habit.register_static_manifest_v1('{}','x','synthetic-review','IMPORT_REVIEWED_PUBLIC_FREE')");
    if(role!=='service_role')await denied(c,"SELECT public.vq_daily_habit_gateway_v1(NULL,NULL,'status','{}')");
   }finally{await c.end();}
  }
 });
 const u=await user({zone:null});
 await test('unenrolled status owns identity and reveals no answers',async()=>{
  const r=await call(u,'status',{locale:'en'});assert.equal(r.enrolled,false);assert.equal(r.account_id,u.id);assert.equal(r.time_zone,null);
  assert.equal(r.progress,null);assert.equal(r.availability.available_count,50);
  assert(!JSON.stringify(r).includes('correct_index'));assert(!JSON.stringify(r).includes('payload_canonical'));
 });
 await test('missing revoked and cross-account Auth sessions fail',async()=>{
  assert.equal((await call({...u,sid:randomUUID()},'status',{locale:'en'})).error,'session_expired');
  const other=await user({zone:null});assert.equal((await call({...u,sid:other.sid},'status',{locale:'en'})).error,'session_expired');
  await db.query("UPDATE auth.users SET is_anonymous=true WHERE id=$1",[other.id]);
  assert.equal((await call(other,'status',{locale:'en'})).error,'verified_email_required');await db.query('DELETE FROM auth.sessions WHERE id=$1',[other.sid]);
 });
 await test('age and timezone validation; repeated enrollment preserves calendar',async()=>{
  const teen=await user({zone:null,age:false});assert.equal((await call(teen,'enroll',{time_zone:'UTC'})).error,'age_confirmation_required');
  for(const zone of ['+08:00','Not/A_Zone'])assert.equal((await call(u,'enroll',{time_zone:zone})).error,'invalid_time_zone');
  assert.equal((await call(u,'enroll',{time_zone:'UTC'})).ok,true);
  assert.equal((await call(u,'enroll',{time_zone:'UTC'})).progress.lifetimeCompletedDays,0);
  assert.equal((await call(u,'enroll',{time_zone:'Asia/Tokyo'})).error,'time_zone_locked');
 });
 let s,first;
 await test('exact five assignment, repeated start and fixed locale',async()=>{
  s=await start(u,'2030-01-01T10:00:00Z');assert.equal(s.question.position,1);assert.equal(s.question.options.length,4);
  assert.deepEqual(Object.keys(s.question).sort(),['canonical_id','options','position','prompt']);
  const retry=await start(u,'2030-01-01T10:00:01Z');assert.equal(retry.session.id,s.session.id);assert.equal(retry.resumed,true);
  assert.equal(await value('SELECT count(*)::int AS v FROM daily_habit.canonical_exposures WHERE user_id=$1',[u.id]),5);
  assert.equal((await call(u,'start',{locale:'zh-CN',request_id:randomUUID()})).error,'session_locale_locked');
  const other=await user();assert.equal((await call(other,'resume',{session_id:s.session.id})).error,'session_not_found');
 });
 await test('unissued/out-of-order answers cannot complete',async()=>{
  assert.equal((await call(u,'answer',{session_id:s.session.id,position:2,selected_index:0,request_id:randomUUID()})).error,'question_order');
  assert.equal((await call(u,'answer',{session_id:s.session.id,position:1,selected_index:15,request_id:randomUUID()})).error,'invalid_request');
  assert.equal((await call(u,'answer',{session_id:s.session.id,position:1,selected_index:0,request_id:randomUUID(),completed:true})).error,'invalid_request');
  assert.equal(await value('SELECT count(*)::int AS v FROM daily_habit.completed_days WHERE user_id=$1',[u.id]),0);
 });
 await test('answer idempotence and original/display answer mapping',async()=>{
  const p={session_id:s.session.id,position:1,selected_index:0,request_id:randomUUID()};
  first=await call(u,'answer',p);assert.equal(first.session.answered_count,1);assert.equal(first.next_question.position,2);assert.equal(first.completion,null);
  const truth=await value("SELECT (l.payload_canonical::jsonb->'options'->>((l.payload_canonical::jsonb->>'correct_index')::int)) AS v FROM daily_habit.session_items i JOIN daily_habit.question_locales l USING(canonical_id,source_sha256,locale,locale_sha256) WHERE i.session_id=$1 AND i.position=1",[s.session.id]);
  assert.equal(s.question.options[first.answer.correct_index],truth);assert.equal(first.answer.is_correct,s.question.options[0]===truth);
  const retry=await call(u,'answer',p);assert.equal(retry.duplicate,true);assert.deepEqual(retry.answer,first.answer);assert.equal(retry.session.answered_count,1);
  assert.equal((await call(u,'answer',{...p,selected_index:1})).error,'answer_conflict');
  assert.equal((await call(u,'answer',{...p,position:2})).error,'request_conflict');
  assert.equal(await value('SELECT count(*)::int AS v FROM daily_habit.completed_days WHERE user_id=$1',[u.id]),0);
 });
 await test('five submissions credit once; same-day start consumes nothing',async()=>{
  for(let pos=2;pos<=5;pos++){first=await call(u,'answer',{session_id:s.session.id,position:pos,selected_index:0,request_id:randomUUID()},'2030-01-01T10:04:00Z');assert.equal(first.ok,true,JSON.stringify(first));}
  assert.equal(first.session.state,'complete');assert.equal(first.progress.current,1);assert.equal(first.next_question,null);assert.equal(first.completion.credited,true);
  const again=await start(u,'2030-01-01T15:00:00Z');assert.equal(again.already_completed,true);assert.equal(again.session.id,s.session.id);assert.equal(again.question,null);
  assert.equal(await value('SELECT count(*)::int AS v FROM daily_habit.canonical_exposures WHERE user_id=$1',[u.id]),5);
 });
 await test('cross-language allocation keeps account canonical history',async()=>{
  const next=await start(u,'2030-01-02T10:00:00Z','zh-CN');assert.equal(next.session.locale,'zh-CN');
  assert.equal(await value('SELECT count(DISTINCT canonical_id)::int AS v FROM daily_habit.session_items WHERE user_id=$1',[u.id]),10);
  await answerRound(u,next,'2030-01-02T10:04:00Z');
 });
 await test('missed one full day retains run; two reset current and preserve award',async()=>{
  assert.equal((await call(u,'status',{locale:'en'},'2030-01-04T10:00:00Z')).progress.current,2);
  const third=await answerRound(u,await start(u,'2030-01-04T10:00:00Z'),'2030-01-04T10:04:00Z');
  assert.equal(third.progress.current,3);assert.equal(third.completion.newlyEarned[0].id,'daily_habit_3');
  const gap=await call(u,'status',{locale:'en'},'2030-01-07T00:00:00Z');assert.equal(gap.progress.current,0);assert.equal(gap.progress.best,3);assert(gap.progress.achievements[0].claimed);
  const resumed=await answerRound(u,await start(u,'2030-01-07T10:00:00Z'),'2030-01-07T10:04:00Z');
  assert.equal(resumed.progress.current,1);assert.equal(resumed.progress.best,3);assert.equal(resumed.completion.newlyEarned.length,0);
 });
 await test('local midnight credit uses completion day',async()=>{
  const m=await user({zone:'Asia/Tokyo'}),begin='2030-02-01T14:59:00Z',end='2030-02-01T15:02:00Z';
  const round=await start(m,begin);assert.equal(round.session.started_day,'2030-02-01');
  const done=await answerRound(m,round,end);assert.equal(done.session.completed_day,'2030-02-02');assert.equal(done.today,'2030-02-02');
 });
 await test('SQL matches rules across DST and dateline zones',async()=>{
  for(const zone of ['America/New_York','Europe/Berlin','Pacific/Auckland','Pacific/Kiritimati','Etc/GMT+12']){
   const x=await user({zone}),at='2030-03-09T23:30:00Z';await answerRound(x,await start(x,at),at);
   let model=rules.createState({accountId:x.id,timeZone:zone,serverNow:'2030-01-01T10:00:00Z'});
   model=rules.applyCompletion(model,{accountId:x.id,roundId:randomUUID(),completedAt:at,canonicalQuestionIds:['a','b','c','d','e']},{serverNow:at}).state;
   for(const now of ['2030-03-10T07:30:00Z','2030-03-11T23:30:00Z','2030-03-13T01:30:00Z'])
    assert.deepEqual((await call(x,'status',{locale:'en'},now)).progress,rules.project(model,{serverNow:now}));
  }
 });
 await test('all four milestone rewards issue once and remain after reset',async()=>{
  const x=await user();for(let day=1;day<=31;day++){
   const at=new Date(Date.UTC(2030,3,day,10)).toISOString();const done=await answerRound(x,await start(x,at),at);assert.equal(done.progress.current,day);
  }
  assert.equal(await value('SELECT count(*)::int AS v FROM daily_habit.rewards WHERE user_id=$1',[x.id]),4);
  const later=await call(x,'status',{locale:'en'},'2030-05-05T10:00:00Z');assert.equal(later.progress.current,0);assert.equal(later.progress.best,31);
  assert(later.progress.achievements.every(a=>a.claimed));assert.equal(later.progress.nextMilestone,null);
 });
 await test('parallel starts and fifth-answer retries serialize',async()=>{
  const x=await user(),c1=await connection(),c2=await connection();try{
   await answerRound(x,await start(x,'2030-06-01T10:00:00Z'),'2030-06-01T10:01:00Z');
   await answerRound(x,await start(x,'2030-06-02T10:00:00Z'),'2030-06-02T10:01:00Z');
   const [one,two]=await Promise.all([call(x,'start',{locale:'en',request_id:randomUUID()},'2030-06-03T10:00:00Z',c1),call(x,'start',{locale:'en',request_id:randomUUID()},'2030-06-03T10:00:00Z',c2)]);
   assert.equal(one.ok,true,JSON.stringify(one));assert.equal(two.ok,true,JSON.stringify(two));assert.equal(one.session.id,two.session.id);
   assert.equal(await value('SELECT count(*)::int AS v FROM daily_habit.canonical_exposures WHERE user_id=$1',[x.id]),15);
   for(let pos=1;pos<5;pos++)assert.equal((await call(x,'answer',{session_id:one.session.id,position:pos,selected_index:0,request_id:randomUUID()},'2030-06-03T10:01:00Z')).ok,true);
   const payload={session_id:one.session.id,position:5,selected_index:0,request_id:randomUUID()};
   const done=await Promise.all([call(x,'answer',payload,'2030-06-03T10:02:00Z',c1),call(x,'answer',payload,'2030-06-03T10:02:00Z',c2)]);
   assert(done.every(r=>r.ok));assert.equal(done.filter(r=>r.duplicate).length,1);
   assert.equal(await value('SELECT count(*)::int AS v FROM daily_habit.completed_days WHERE user_id=$1',[x.id]),3);
   assert.equal(await value('SELECT count(*)::int AS v FROM daily_habit.rewards WHERE user_id=$1',[x.id]),1);
   assert(done.every(r=>r.progress.current===3&&r.completion.newlyEarned.length===1));
  }finally{await c1.end();await c2.end();}
 });
 await test('missing locale returns actual unavailability without allocating',async()=>{
  const x=await user(),status=await call(x,'status',{locale:'ko'});assert.equal(status.availability.available_count,0);assert.equal(status.availability.reason,'locale_unavailable');
  const r=await call(x,'start',{locale:'ko',request_id:randomUUID()});assert.equal(r.error,'content_unavailable');assert.equal(r.required,5);
  assert.equal(await value('SELECT count(*)::int AS v FROM daily_habit.sessions WHERE user_id=$1',[x.id]),0);
 });
 await test('immutable payload and withdrawn locale reject further play',async()=>{
  const x=await user(),round=await start(x,'2030-07-01T10:00:00Z');
  await assert.rejects(db.query("UPDATE daily_habit.question_locales SET payload_canonical='{}' WHERE canonical_id=$1",[round.question.canonical_id]),e=>e.code==='23514');
  await db.query("UPDATE daily_habit.question_locales SET enabled=false,revoked_at='2030-07-01' WHERE canonical_id=$1 AND locale='en'",[round.question.canonical_id]);
  const r=await call(x,'resume',{session_id:round.session.id},'2030-07-01T10:01:00Z');assert.equal(r.error,'content_changed');
  assert.equal(await value('SELECT count(*)::int AS v FROM daily_habit.completed_days WHERE user_id=$1',[x.id]),0);
 });
 await test('revoked Auth session fails and account deletion cascades habit records',async()=>{
  const x=await user();await answerRound(x,await start(x,'2030-08-01T10:00:00Z'),'2030-08-01T10:01:00Z');
  await db.query('DELETE FROM auth.sessions WHERE id=$1',[x.sid]);assert.equal((await call(x,'status',{locale:'en'})).error,'session_expired');
  await db.query('DELETE FROM auth.users WHERE id=$1',[x.id]);
  for(const table of ['accounts','sessions','session_items','canonical_exposures','completed_days','rewards','request_limits'])
   assert.equal(await value('SELECT count(*)::int AS v FROM daily_habit.'+table+' WHERE user_id=$1',[x.id]),0,table);
 });
 await test('the granted service wrapper uses its real server clock and owner while clients remain denied',async()=>{
  const x=await user({zone:null}),c=await connection();try{
   await c.query('SET ROLE service_role');
   const before=Date.now(),result=(await c.query("SELECT public.vq_daily_habit_gateway_v1($1,$2,'status','{\"locale\":\"en\"}') AS v",[x.id,x.sid])).rows[0].v;
   assert.equal(result.ok,true);assert.equal(result.account_id,x.id);assert.equal(result.enrolled,false);
   assert(Date.parse(result.server_now)>=before-1000&&Date.parse(result.server_now)<=Date.now()+1000);
   await denied(c,"SELECT daily_habit.action_at_v1(NULL,NULL,'status','{}','2030-01-01')");
  }finally{await c.end();}
 });
 await test('published-source hash changes withdraw an open assignment before grading',async()=>{
  const x=await user(),round=await start(x,'2031-01-01T10:00:00Z');
  await db.query('BEGIN');try{
   await db.query("UPDATE general_content.daily_accepted_questions_v1 SET payload_sha256=repeat('f',64) WHERE question_id=$1",[round.question.canonical_id]);
   const r=await call(x,'answer',{session_id:round.session.id,position:1,selected_index:0,request_id:randomUUID()},'2031-01-01T10:01:00Z');
   assert.equal(r.error,'content_changed');
   assert.equal(await value('SELECT count(*)::int AS v FROM daily_habit.completed_days WHERE user_id=$1',[x.id]),0);
  }finally{await db.query('ROLLBACK');}
 });
 await test('four fresh questions cannot allocate a partial round; scheduled and paused supply stay truthful',async()=>{
  const x=await user();await db.query('BEGIN');try{
   const keep=(await db.query("SELECT canonical_id FROM daily_habit.eligible('en','2032-01-01') LIMIT 4")).rows.map(r=>r.canonical_id);
   await db.query('UPDATE daily_habit.question_locales SET enabled=false WHERE NOT(canonical_id=ANY($1::text[]))',[keep]);
   const status=await call(x,'status',{locale:'en'},'2032-01-01T10:00:00Z');assert.equal(status.availability.available_count,4);assert.equal(status.availability.ready,false);
   const r=await call(x,'start',{locale:'en',request_id:randomUUID()},'2032-01-01T10:00:00Z');assert.equal(r.error,'content_unavailable');assert.equal(r.available_count,4);
   assert.equal(await value('SELECT count(*)::int AS v FROM daily_habit.canonical_exposures WHERE user_id=$1',[x.id]),0);
   await db.query('UPDATE daily_habit.question_locales SET enabled=false');
   await db.query("UPDATE general_content.daily_automation_policy_v1 SET starts_on='2032-02-01'");
   const scheduled=await call(x,'status',{locale:'en'},'2032-01-01T10:00:00Z');
   assert.equal(scheduled.availability.reason,'publication_not_started');assert.equal(scheduled.supply.next_content_at_kind,'earliest_generation_start');
   assert.equal(scheduled.supply.next_content_at,'2032-01-31T16:00:00.000Z');
   await db.query('UPDATE general_content.daily_automation_policy_v1 SET enabled=false');
   const paused=await call(x,'status',{locale:'en'},'2032-01-01T10:00:00Z');assert.equal(paused.supply.state,'paused');assert.equal(paused.supply.next_content_at,null);
  }finally{await db.query('ROLLBACK');}
 });
 await test('per-account rate limit is durable and resets only after the window',async()=>{
  const x=await user({zone:null});for(let i=0;i<120;i++)assert.equal((await call(x,'enroll',{time_zone:'UTC'})).ok,true);
  assert.equal((await call(x,'enroll',{time_zone:'UTC'})).error,'rate_limited');
  assert.equal((await call(x,'enroll',{time_zone:'UTC'},'2030-01-01T10:06:00Z')).ok,true);
 });
 let manifest,manifestText,manifestSha,projection;
 await test('exact committed public projection imports once; daily archive IDs stay on the existing pipeline',async()=>{
  projection=fs.mkdtempSync(path.join(os.tmpdir(),'vq-habit-public-import-'));
  const output=path.join(projection,'candidate');
  const summary=JSON.parse(execFileSync('python',['tools/build_daily_habit_pool.py','--root',root,'--output',output,'--review-reference','synthetic-local-import-review'],{cwd:root,encoding:'utf8',timeout:30000}));
  manifestText=fs.readFileSync(path.join(output,'manifest.json'),'utf8');manifest=JSON.parse(manifestText);manifestSha=createHash('sha256').update(manifestText).digest('hex');
  assert.equal(summary.manifest_sha256,manifestSha);assert.equal(manifest.audience,'free');
  assert.equal(manifest.generated_free_references.length,summary.generated_free_kept_on_existing_pipeline);
  assert(manifest.generated_free_references.length>=50);
  assert.equal(await value("SELECT (daily_habit.register_static_manifest_v1($1,$2,'synthetic-local-import-review','IMPORT_REVIEWED_PUBLIC_FREE')->>'ok')::boolean AS v",[manifestText,manifestSha]),true);
  const c1=await connection(),c2=await connection();
  try{
   const chunk=fs.readFileSync(path.join(output,'chunk-0000.json'),'utf8');
   const imported=await Promise.all([c1.query('SELECT daily_habit.import_static_chunk_v1($1,0,$2) AS v',[manifestSha,chunk]),c2.query('SELECT daily_habit.import_static_chunk_v1($1,0,$2) AS v',[manifestSha,chunk])]);
   assert.equal(imported.filter(r=>r.rows[0].v.duplicate).length,1);
   await assert.rejects(db.query('SELECT daily_habit.import_static_chunk_v1($1,0,$2)',[manifestSha,chunk+' ']),/Exact reviewed chunk/);
  }finally{await c1.end();await c2.end();}
  for(const info of manifest.chunks.slice(1)){
   const chunk=fs.readFileSync(path.join(output,'chunk-'+String(info.index).padStart(4,'0')+'.json'),'utf8');
   assert.equal(createHash('sha256').update(chunk).digest('hex'),info.sha256);
   await db.query('SELECT daily_habit.import_static_chunk_v1($1,$2,$3)',[manifestSha,info.index,chunk]);
  }
  assert.equal(await value("SELECT count(*)::int AS v FROM daily_habit.questions WHERE source_kind<>'published-free-daily-v1'"),manifest.question_count);
  for(const [locale,count] of Object.entries(manifest.locales))assert.equal(await value("SELECT count(*)::int AS v FROM daily_habit.question_locales l JOIN daily_habit.questions q USING(canonical_id) WHERE q.source_kind<>'published-free-daily-v1' AND l.locale=$1",[locale]),count);
  for(const ref of manifest.generated_free_references)
   assert.equal(await value("SELECT count(*)::int AS v FROM daily_habit.questions WHERE canonical_id=$1",['free-catalog-v1:'+ref.legacy_fingerprint]),0);
  assert.equal(await value("SELECT count(*)::int AS v FROM daily_habit.questions WHERE source_kind='public-localized-v1'"),require('../localized-questions.js').list('en').length);
 });
 await test('two/three-option legacy puzzles and sixteen-cell visual grids keep original answers private and accurate',async()=>{
  const selected=[];
  for(const count of [2,3,16])selected.push(await value("SELECT canonical_id AS v FROM daily_habit.question_locales WHERE locale='en' AND jsonb_array_length(payload_canonical::jsonb->'options')=$1 LIMIT 1",[count]));
  for(const r of (await db.query("SELECT canonical_id FROM daily_habit.question_locales WHERE locale='en' AND canonical_id LIKE 'free-local-v1:%' LIMIT 2")).rows)selected.push(r.canonical_id);
  assert.equal(new Set(selected).size,5);
  const x=await user();await db.query('BEGIN');try{
   await db.query('UPDATE daily_habit.question_locales SET enabled=false WHERE NOT(canonical_id=ANY($1::text[]))',[selected]);
   let round=await start(x,'2033-01-01T10:00:00Z'),question=round.question;const counts=new Set();
   for(let pos=1;pos<=5;pos++){
    counts.add(question.options.length);assert(!Object.hasOwn(question,'correct_index'));assert(!Object.hasOwn(question,'explanation'));
    const result=await call(x,'answer',{session_id:round.session.id,position:pos,selected_index:0,request_id:randomUUID()},'2033-01-01T10:01:00Z');
    assert.equal(result.ok,true,JSON.stringify(result));
    const correct=await value("SELECT payload_canonical::jsonb->'options'->>((payload_canonical::jsonb->>'correct_index')::int) AS v FROM daily_habit.question_locales WHERE canonical_id=$1 AND locale='en'",[question.canonical_id]);
    assert.equal(question.options[result.answer.correct_index],correct);assert.equal(result.answer.is_correct,question.options[0]===correct);
    assert.equal(question.options.filter(v=>v===correct).length,1);
    question=result.next_question;if(pos===5)assert.equal(result.completion.credited,true);
   }
   assert([2,3,16].every(n=>counts.has(n)));
  }finally{await db.query('ROLLBACK');}
 });
 console.log(JSON.stringify({status:'PASS',checks,scope:'isolated actual PostgreSQL; synthetic accounts and public catalog projection; no remote writes'}));
}
(async()=>{try{await main();}finally{
 if(db)await db.end();
 if(embedded)execFileSync(path.join(embedded.bin,'pg_ctl'),['-D',path.join(embedded.dir,'data'),'-m','fast','-w','stop'],{stdio:'pipe',timeout:30000});
}})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
