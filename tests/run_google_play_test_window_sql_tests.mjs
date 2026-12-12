// Isolated PostgreSQL engine, synthetic users only. No Supabase connection.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const {PGlite}=await import(process.env.VQ_PGLITE_MODULE||'@electric-sql/pglite');
const {pgcrypto}=await import(process.env.VQ_PGLITE_PGCRYPTO_MODULE||'@electric-sql/pglite/contrib/pgcrypto');
const db=new PGlite({extensions:{pgcrypto}});
const operation=name=>readFileSync(resolve(root,'supabase/operations/google-play-test-window-'+name+'.sql'),'utf8');
const oldRun='11111111-1111-4111-8111-111111111111',newRun='22222222-2222-4222-8222-222222222222';
function expand(file){return readFileSync(file,'utf8').split('\n').map(line=>
 line.startsWith('\\set ')?'':line.startsWith('\\ir ')?expand(resolve(dirname(file),line.slice(4))):line).join('\n');}
const render=(action,...args)=>execFileSync(process.env.VQ_TEST_PYTHON||'python3',
 ['tools/google_play_test_window.py',action,...args],{cwd:root,encoding:'utf8'});
const preflight=async()=>(await db.query(operation('preflight'))).rows[0].preflight;
const opening=async()=>render('open','--run-id',newRun,'--state-sha256',(await preflight()).state_sha256,
 '--build-sha256','b'.repeat(64),'--approval-sha256','c'.repeat(64));
async function refuses(sql,reason){
 let caught;
 try{await db.exec(sql);}catch(error){caught=error;await db.exec('ROLLBACK');}
 assert.ok(caught,'Expected operation refusal');assert.match(caught.message,new RegExp(reason));
}
try{
 await db.exec(expand(resolve(root,'supabase/tests/google_play_reviewer_access_fixture.sql')));
 await db.exec(expand(resolve(root,'supabase/tests/google_play_closed_test_maintenance_fixture.sql')));
 await db.exec(`
  UPDATE auth.users SET email_confirmed_at=now()-interval '1 day' WHERE id='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
  UPDATE google_play_billing.release_policy SET worker_enabled=true,
   catalog='{"monthly":{"productId":"general_premium_monthly_google","basePlanId":"monthly"},"annual":{"productId":"general_premium_annual_google","basePlanId":"annual"},"three_day":{"productId":"general_pass_3d_google","purchaseOptionId":"three-day"}}';
  UPDATE google_play_billing.release_policy SET catalog_reviewed_at=now()-interval '1 day',
   catalog_sha256=encode(extensions.digest(convert_to(catalog::text,'UTF8'),'sha256'),'hex');
  UPDATE google_play_billing.reconciliation_state SET cursor_until=now(),last_completed_at=now();
  INSERT INTO google_play_billing.test_accounts VALUES('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',now()-interval '3 hours',now()-interval '2 hours');
  UPDATE google_play_billing.test_access_policy SET run_id='${oldRun}',approved_at=now()-interval '3 hours',expires_at=now()-interval '2 hours',
   catalog_sha256=(SELECT catalog_sha256 FROM google_play_billing.release_policy),build_artifact_sha256=repeat('a',64),approval_evidence_sha256=repeat('d',64);
  INSERT INTO google_play_billing.test_access_accounts SELECT run_id,'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'::uuid,approved_at,expires_at,approval_evidence_sha256,NULL FROM google_play_billing.test_access_policy;
 `);
 const before=await preflight();assert.equal(before.sole_account_eligible,true);assert.equal(before.shared_member_count,0);
 const preserved=(await db.query("SELECT to_jsonb(r)-'test_enabled' AS value FROM google_play_billing.release_policy r")).rows[0].value;
 const history=(await db.query('SELECT to_jsonb(a) AS value FROM google_play_billing.test_access_accounts a')).rows[0].value;
 const stale=await opening();
 await db.exec("UPDATE google_play_billing.test_access_policy SET build_artifact_sha256=repeat('e',64)");
 await refuses(stale,'test_window_preflight_changed');
 assert.equal((await preflight()).test_intake_enabled,false);
 await db.exec("UPDATE google_play_billing.test_access_policy SET build_artifact_sha256=repeat('a',64)");
 await db.exec("INSERT INTO google_play_billing.test_accounts VALUES('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',now()-interval '3 hours',now()-interval '2 hours')");
 await refuses(await opening(),'test_window_historical_account_ambiguous');
 await db.exec("DELETE FROM google_play_billing.test_accounts WHERE user_id='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'");
 const result=await db.exec(await opening());
 const opened=result.at(-1).rows[0].opened_window;
 assert.equal(opened.opened,true);assert.equal(Number(opened.duration_minutes),90);
 assert.equal(opened.production_enabled,false);assert.equal(opened.worker_enabled,true);
 assert.deepEqual((await db.query("SELECT to_jsonb(r)-'test_enabled' AS value FROM google_play_billing.release_policy r")).rows[0].value,preserved);
 assert.deepEqual((await db.query(`SELECT to_jsonb(a) AS value FROM google_play_billing.test_access_accounts a WHERE run_id='${oldRun}'`)).rows[0].value,history);
 let snapshot=(await db.query(operation('snapshot'))).rows[0].acceptance_snapshot;
 assert.equal(snapshot.window.approval_current,true);assert.equal(snapshot.window.purchase_ready,true);
 assert.equal(snapshot.test_membership,false);assert.equal(snapshot.shared_membership,false);
 assert.deepEqual(snapshot.pass_receipts,[]);assert.deepEqual(snapshot.existing_product_totals,[]);
 await refuses(render('close','--run-id',oldRun),'test_window_run_changed');
 assert.equal((await preflight()).test_access_enabled,true);
 // Synthetic deadline change exercises expiry denial; it is not a real elapsed-time test.
 await db.exec(`UPDATE google_play_billing.test_access_policy SET approved_at=now()-interval '91 minutes',expires_at=now()-interval '1 minute';
  UPDATE google_play_billing.test_accounts SET approved_at=now()-interval '91 minutes',expires_at=now()-interval '1 minute';
  UPDATE google_play_billing.test_access_accounts SET approved_at=now()-interval '91 minutes',expires_at=now()-interval '1 minute' WHERE run_id='${newRun}';`);
 snapshot=(await db.query(operation('snapshot'))).rows[0].acceptance_snapshot;
 assert.equal(snapshot.window.approval_current,false);assert.equal(snapshot.window.purchase_ready,false);
 const closing=render('close','--run-id',newRun);
 await db.exec(closing);await db.exec(closing);
 const final=await preflight();assert.equal(final.test_intake_enabled,false);assert.equal(final.test_access_enabled,false);
 assert.deepEqual((await db.query("SELECT to_jsonb(r)-'test_enabled' AS value FROM google_play_billing.release_policy r")).rows[0].value,preserved);
 assert.deepEqual((await db.query(`SELECT to_jsonb(a) AS value FROM google_play_billing.test_access_accounts a WHERE run_id='${oldRun}'`)).rows[0].value,history);
 assert.equal((await db.query('SELECT count(*)::int AS n FROM google_play_billing.purchases')).rows[0].n,0);
 console.log('PASS: exact 90-minute opening, historical identity/history preservation, drift and extra-account refusal, no synthetic purchase/grant, expiry denial, exact-run/idempotent closure and unchanged production/catalog/global approvals.');
}catch(error){console.error('FAIL test-window SQL:',error.message);process.exitCode=1;}
finally{await db.close();}
