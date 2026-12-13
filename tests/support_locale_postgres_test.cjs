/* Real local PostgreSQL only; isolated synthetic support/deletion records. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const {Client}=require(process.env.VQ_HABIT_PG_MODULE||'pg'),bin=process.env.VQ_PG_BIN;
if(!bin)throw Error('VQ_PG_BIN required');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vq-locale-synthetic-')),root=path.resolve(__dirname,'..');
let db;
(async()=>{
 const server=require('node:net').createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 execFileSync(path.join(bin,'initdb'),['-D',path.join(dir,'data'),'-A','trust','-U','postgres','--no-locale','--encoding=UTF8'],{stdio:'pipe'});
 execFileSync(path.join(bin,'pg_ctl'),['-D',path.join(dir,'data'),'-l',path.join(dir,'server.log'),'-o',`-p ${port} -h 127.0.0.1 -c unix_socket_directories=''`,'-w','start'],{stdio:'pipe'});
 db=new Client({host:'127.0.0.1',port,user:'postgres',database:'postgres'});await db.connect();
 const bootstrap=fs.readFileSync(path.join(__dirname,'player_feedback_db_fixture.sql'),'utf8').split('\\ir')[0].replace(/^\\set .+$/gm,'');await db.query(bootstrap);await db.query('ALTER TABLE auth.users ADD email text');
 for(const file of ['supabase/design/account-deletion-request-v1.sql','supabase/migrations/20261213031546_player_feedback_inbox_v1.sql','supabase/migrations/20261213053651_support_locale_coverage_v1.sql'])await db.query(fs.readFileSync(path.join(root,file),'utf8'));
 let count=0;
 for(const locale of ['zh-TW','id','ko']){
  const user=require('node:crypto').randomUUID();await db.query("INSERT INTO auth.users(id,email,email_confirmed_at) VALUES($1,'synthetic@example.invalid',now())",[user]);
  const feedback={request_id:require('node:crypto').randomUUID(),topic:'translation_issue',question_id:'synthetic-question',locale,mode:'daily-journey',platform:'web',version:'3.6'};
  const a=(await db.query("SELECT public.vq_player_feedback_gateway_v1(null,'submit',$1::jsonb) AS v",[JSON.stringify(feedback)])).rows[0].v;assert.equal(a.ok,true,JSON.stringify(a));
  const b=(await db.query("SELECT public.vq_account_deletion_gateway_v1($1,'submit',$2::jsonb) AS v",[user,JSON.stringify({confirmed:true,confirmation_version:'2026-12-11',locale})])).rows[0].v;assert.equal(b.ok,true,JSON.stringify(b));
  count++;
 }
 const tables=(await db.query("SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('player_support','account_deletion') AND c.relkind='r' AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity)")).rows[0];assert.equal(tables.n,0);
 for(const role of ['anon','authenticated'])for(const fn of ['vq_player_feedback_gateway_v1(uuid,text,jsonb)','vq_account_deletion_gateway_v1(uuid,text,jsonb)'])assert.equal((await db.query('SELECT has_function_privilege($1,$2,$3) AS v',[role,'public.'+fn,'EXECUTE'])).rows[0].v,false);
 console.log(`PASS: ${count} new locales persist through both real gateways; private RLS and client privileges preserved.`);
})().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(async()=>{await db?.end();try{execFileSync(path.join(bin,'pg_ctl'),['-D',path.join(dir,'data'),'-m','immediate','-w','stop'],{stdio:'pipe'});}catch{}fs.rmSync(dir,{recursive:true,force:true});});
