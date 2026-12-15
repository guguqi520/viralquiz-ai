// Disposable PostgreSQL engine with synthetic receipts only. No provider call,
// deployment, real payment or production-data mutation is performed by this test.
import test, {after,before} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runSqlScript} from './ad-entitlements-sql-runner.mjs';
import {createHandler} from '../../supabase/functions/google-play-billing/handler.ts';
import {BASE} from '../../supabase/functions/google-play-billing/runtime.ts';
import {accountBinding,PRODUCTS,sha256} from '../../supabase/functions/google-play-billing/policy.ts';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const {PGlite}=await import(process.env.VQ_PGLITE_MODULE||new URL('./test-deps/node_modules/@electric-sql/pglite/dist/index.js',import.meta.url).href);
const {pgcrypto}=await import(process.env.VQ_PGLITE_PGCRYPTO_MODULE||new URL('./test-deps/node_modules/@electric-sql/pglite/dist/contrib/pgcrypto.js',import.meta.url).href);
const db=new PGlite({extensions:{pgcrypto}});
let originalBilling,originalWorker,policyBeforeMigration,policyAfterMigration;
const A='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',B='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const envelope={keyId:'fixture',nonce:'AAAAAAAAAAAAAAAA',ciphertext:'AAAAAAAAAAAAAAAAAAAAAAAA'};
const read=f=>readFileSync(resolve(root,f),'utf8');
function expand(file){return readFileSync(file,'utf8').split('\n').map(l=>l.startsWith('\\set ')?'':
 l.startsWith('\\ir ')?expand(resolve(dirname(file),l.slice(4))):l).join('\n');}
const q=async(sql,params=[])=>(await db.query(sql,params)).rows;
const state=async(user=A,testMode=false)=>(await q('SELECT public.vq_ad_entitlement_v1($1::uuid,$2) AS state',[user,testMode]))[0].state;
const rpc=async(action,user,token=null,product=null,lease=null,receipt=null,seal=null)=>(await q(
 'SELECT public.vq_google_play_billing_v1($1,$2::uuid,$3,$4,$5::uuid,$6::jsonb,$7) AS result',
 [action,user,token,product,lease,receipt,seal]))[0].result;
before(async()=>{
 await runSqlScript(db,expand(resolve(root,'supabase/tests/google_play_reviewer_access_fixture.sql')),'Google native and reviewer fixture');
 await runSqlScript(db,expand(resolve(root,'supabase/tests/google_play_closed_test_maintenance_fixture.sql')),'Google closed-test maintenance fixture');
 // Only the read columns used by the new bridge are modeled here. The existing
 // Stripe writer/attestation constraints have separate fixture suites.
 await db.exec(`
 CREATE TABLE general_billing.live_membership_periods(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,plan_id text,
  stripe_customer_id text,stripe_subscription_id text,stripe_invoice_id text,stripe_checkout_id text,period_start timestamptz,
  period_end timestamptz,payment_verified boolean,access_eligible boolean,adult_access boolean DEFAULT false);
 CREATE TABLE general_billing.live_customer_bindings(user_id uuid,stripe_customer_id text,stripe_account_id text,provider_verified boolean,
  UNIQUE(user_id,stripe_customer_id));
 CREATE TABLE general_billing.live_checkout_reservations(user_id uuid,stripe_customer_id text,stripe_subscription_id text,
  plan_id text,customer_charge_authorized boolean,adult_access boolean DEFAULT false);
 CREATE TABLE general_billing.live_webhook_receipts(stripe_event_id text PRIMARY KEY,event_type text,provider_object_id text,subject_user_id uuid,
  verified_livemode boolean,processing_state text,evidence_sha256 text,recorded_at timestamptz DEFAULT now());
 CREATE TABLE general_billing.live_fulfillment_attestations(stripe_event_id text,kind text,user_id uuid,stripe_customer_id text,
  stripe_invoice_id text,evidence_sha256 text);
 CREATE TABLE general_billing.live_membership_suppressions(user_id uuid,stripe_customer_id text,stripe_subscription_id text,
  stripe_invoice_id text,suppression_reason text,
  CHECK(num_nonnulls(stripe_subscription_id,stripe_invoice_id)=1));
 CREATE TABLE general_billing.test_customer_bindings(user_id uuid,stripe_customer_id text,stripe_account_id text,livemode boolean,verified_source text);
 CREATE TABLE general_billing.test_subscription_invoice_receipts(invoice_id text,event_id text,user_id uuid,plan_id text,
  stripe_account_id text,stripe_customer_id text,stripe_subscription_id text,stripe_charge_id text,amount_minor integer,
  livemode boolean,period_starts_at timestamptz,recorded_at timestamptz DEFAULT now());
 CREATE TABLE general_billing.test_membership_suppressions(user_id uuid,stripe_customer_id text,source_type text,source_object_id text,livemode boolean);
 UPDATE auth.users SET email_confirmed_at=now()-interval '1 day';
 `);
 // Optionally replay exact read-only dispatcher exports in this disposable DB.
 // No credentials, remote URL, live data or database connection are accepted.
 if(process.env.VQ_AD_BASELINE_SQL_DIR){
  for(const name of ['vq_google_play_billing_v1','vq_google_play_worker_v1']){
   const definition=readFileSync(resolve(process.env.VQ_AD_BASELINE_SQL_DIR,name+'.sql'),'utf8');
   assert.ok(definition.startsWith('CREATE OR REPLACE FUNCTION public.'+name+'('));
   await runSqlScript(db,definition,'Exported baseline '+name);
  }
 }
 originalBilling=(await q("SELECT pg_get_functiondef('public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text)'::regprocedure) AS definition"))[0].definition;
 originalWorker=(await q("SELECT pg_get_functiondef('public.vq_google_play_worker_v1(text,jsonb)'::regprocedure) AS definition"))[0].definition;
 policyBeforeMigration=(await q('SELECT to_jsonb(p) AS policy FROM google_play_billing.release_policy p'))[0].policy;
 await db.exec(read('supabase/migrations/20261213110000_ad_entitlements_v1.sql'));
 await db.exec(read('supabase/migrations/20261213110100_remove_ads_billing_v1.sql'));
 policyAfterMigration=(await q('SELECT to_jsonb(p) AS policy FROM google_play_billing.release_policy p'))[0].policy;
});
after(async()=>{await db.close();});
async function reset(){
 await db.exec(`TRUNCATE ad_entitlements.permanent_sources,ad_entitlements.google_revocations,
  ad_entitlements.remove_ads_purchases,ad_entitlements.remove_ads_history,
  google_play_billing.purchases,google_play_billing.orders,google_play_billing.receipt_history,
  google_play_billing.pass_consumptions,google_play_billing.order_fences,google_play_billing.token_fences,
  google_play_billing.account_bindings,google_play_billing.verification_rate,
  general_billing.live_membership_periods,general_billing.live_customer_bindings,general_billing.live_checkout_reservations,
  general_billing.live_webhook_receipts,general_billing.live_fulfillment_attestations,general_billing.live_membership_suppressions,
  general_billing.test_customer_bindings,general_billing.test_subscription_invoice_receipts,general_billing.test_membership_suppressions,
  google_play_billing.test_accounts,google_play_billing.test_access_accounts,general_billing.play_review_accounts CASCADE;
  UPDATE google_play_billing.test_access_policy SET enabled=false;
  UPDATE general_billing.play_review_access_policy SET enabled=false;
  UPDATE ad_entitlements.remove_ads_policy SET production_enabled=false,test_enabled=false,purchase_option_id=NULL,catalog_sha256=NULL,reviewed_at=NULL;
  UPDATE google_play_billing.release_policy SET enabled=false,test_enabled=false,worker_enabled=true,
   catalog='{"monthly":{"productId":"general_premium_monthly_google","basePlanId":"monthly"},"annual":{"productId":"general_premium_annual_google","basePlanId":"annual"},"three_day":{"productId":"general_pass_3d_google","purchaseOptionId":"three-day"}}';
  UPDATE google_play_billing.release_policy SET catalog_reviewed_at=now()-interval '2 days',
   catalog_sha256=encode(extensions.digest(convert_to(catalog::text,'UTF8'),'sha256'),'hex'),release_evidence_sha256=repeat('f',64),
   billing_tests_passed=true,device_tests_passed=true,reconciliation_ready=true,enabled=true;
  UPDATE google_play_billing.reconciliation_state SET blocked=false,last_completed_at=now(),cursor_until=now();
  UPDATE auth.users SET is_anonymous=false,banned_until=NULL,deleted_at=NULL,email_confirmed_at=now()-interval '1 day';
 `);
}
async function googleSource({user=A,token='a'.repeat(64),order='GPA.fixture-history',plan='monthly',environment='production',ack=true,expired=true,positive=true}={}){
 const product=plan==='three_day'?'general_pass_3d_google':`general_premium_${plan}_google`;
 await q('INSERT INTO google_play_billing.account_bindings(account_binding,owner_id) VALUES($1,$2::uuid) ON CONFLICT DO NOTHING',[token,user]);
 await q(`INSERT INTO google_play_billing.purchases(token_hash,owner_id,product_id,environment,account_binding,order_id,status,
  period_start,period_end,acknowledged,token_envelope,provider_checked_at,last_reason)
  VALUES($1,$2::uuid,$3,$4,$1,$5,$6,CASE WHEN $7 THEN now()-interval '72 hours 1 second' ELSE now()-interval '71 hours' END,
   CASE WHEN $7 THEN now()-interval '1 second' ELSE now()+interval '1 hour' END,
   $8,$9::jsonb,now(),CASE WHEN $7 THEN 'subscription_not_current' ELSE 'paid' END)`,
  [token,user,product,environment,order,expired?'revoked':'verified',expired,ack,envelope]);
 await q('INSERT INTO google_play_billing.orders(order_id,token_hash,owner_id,environment) VALUES($1,$2,$3::uuid,$4)',[order,token,user,environment]);
 await q(`INSERT INTO google_play_billing.receipt_history(token_hash,evidence) VALUES($1,jsonb_build_object(
  'decision',$2::text,'reason',$3::text,'productId',$4::text,'environment',$5::text,'accountBinding',$1::text,
  'orderId',$6::text,'acknowledged',false,'observedAt',now(),'periodStart',now()-interval '40 days','periodEnd',now()-interval '10 days'))`,
 [token,positive?'verified':'pending',positive?'paid':'payment_pending',product,environment,order]);
}
async function stripeSource({user=A,invoice='in_fixturePaid',plan='monthly',verified=true,attested=true}={}){
 const event='evt_'+invoice;
 await q(`INSERT INTO general_billing.live_customer_bindings VALUES($1::uuid,'cus_fixture','acct_1Ujciy6Y3OnFo1tH',true) ON CONFLICT DO NOTHING;
 `,[user]);
 await q(`INSERT INTO general_billing.live_checkout_reservations(user_id,stripe_customer_id,stripe_subscription_id,plan_id,customer_charge_authorized)
  VALUES($1::uuid,'cus_fixture','sub_fixture',$2,true)`,[user,'general_premium_'+plan]);
 await q(`INSERT INTO general_billing.live_membership_periods(user_id,plan_id,stripe_customer_id,stripe_subscription_id,
  stripe_invoice_id,period_start,period_end,payment_verified,access_eligible) VALUES($1::uuid,$2,'cus_fixture','sub_fixture',$3,
  now()-interval '60 days',now()-interval '30 days',$4,false)`,[user,'general_premium_'+plan,invoice,verified]);
 await q(`INSERT INTO general_billing.live_webhook_receipts VALUES($3,'invoice.paid',$1,$2::uuid,true,'verified',repeat('e',64),now())`,[invoice,user,event]);
 if(attested)await q(`INSERT INTO general_billing.live_fulfillment_attestations VALUES($3,'paid',$1::uuid,'cus_fixture',$2,repeat('e',64))`,[user,invoice,event]);
}
async function configureRemoveAds(){
 await db.exec(`UPDATE ad_entitlements.remove_ads_policy SET purchase_option_id='remove-ads-lifetime',reviewed_at=now(),production_enabled=false;
  UPDATE ad_entitlements.remove_ads_policy SET catalog_sha256=encode(extensions.digest(convert_to(
   jsonb_build_object('productId',product_id,'purchaseOptionId',purchase_option_id)::text,'UTF8'),'sha256'),'hex'),production_enabled=true;`);
}
async function approveTestContext(){
 await db.exec(`UPDATE google_play_billing.release_policy SET test_enabled=true;
  INSERT INTO google_play_billing.test_accounts VALUES('${A}',now()-interval '1 hour',now()+interval '1 hour');
  UPDATE google_play_billing.test_access_policy SET enabled=true,run_id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
   approved_at=now()-interval '1 hour',expires_at=now()+interval '1 hour',catalog_sha256=(SELECT catalog_sha256 FROM google_play_billing.release_policy),
   build_artifact_sha256=repeat('d',64),approval_evidence_sha256=repeat('f',64);
  INSERT INTO google_play_billing.test_access_accounts SELECT run_id,'${A}'::uuid,approved_at,expires_at,approval_evidence_sha256,NULL
   FROM google_play_billing.test_access_policy;`);
}
async function closedTestPassFixture(){
 await reset();await googleSource({plan:'three_day',environment:'test',expired:false});
 await db.exec(`UPDATE google_play_billing.release_policy SET enabled=false,test_enabled=false;
  UPDATE google_play_billing.purchases SET period_start=now()-interval '24 hours',period_end=now()+interval '48 hours';
  UPDATE google_play_billing.receipt_history h SET evidence=h.evidence||jsonb_build_object(
   'periodStart',p.period_start,'periodEnd',p.period_end,'observedAt',p.period_start+interval '1 minute')
  FROM google_play_billing.purchases p WHERE p.token_hash=h.token_hash;
  INSERT INTO google_play_billing.test_access_accounts
   SELECT 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'::uuid,owner_id,period_start-interval '10 minutes',
    period_start+interval '80 minutes',repeat('f',64),NULL FROM google_play_billing.purchases;
 `);
}

// Auth and provider boundaries are synthetic. All account binding, receipt
// assessment, encryption, leases, SQL writes and entitlement reads below use
// the shipped implementations. No successful billing RPC response is mocked.
async function edgeSqlFixture(plan,{environment='production',purchasedAt=Date.now()-3600000}={}){
 const key='12'.repeat(32),token='fixture:edge-sql-'+plan,product=PRODUCTS[plan];
 const binding=await accountBinding(A,key),hash=await sha256(token),order='GPA.fixture-edge-sql-'+plan.replaceAll('_','-');
 const oneTime=plan==='three_day'||plan==='remove_ads',events=[];
 let owner=A,failAcknowledgement=false;
 const providerBody=oneTime?{
  purchaseStateContext:{purchaseState:'PURCHASED'},purchaseCompletionTime:new Date(purchasedAt).toISOString(),
  acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',orderId:order,obfuscatedExternalAccountId:binding,
  productLineItem:[{productId:product,productOfferDetails:{purchaseOptionId:plan==='three_day'?'three-day':'remove-ads-lifetime',
   quantity:1,refundableQuantity:1,consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}],
  ...(environment==='test'?{testPurchaseContext:{}}:{}),
 }:{
  kind:'androidpublisher#subscriptionPurchaseV2',subscriptionState:'SUBSCRIPTION_STATE_ACTIVE',
  startTime:new Date(purchasedAt).toISOString(),acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',
  externalAccountIdentifiers:{obfuscatedExternalAccountId:binding},
  lineItems:[{productId:product,offerDetails:{basePlanId:plan},autoRenewingPlan:{autoRenewEnabled:true},
   expiryTime:new Date(Date.now()+86400000).toISOString(),latestSuccessfulOrderId:order}],
  ...(environment==='test'?{testPurchase:{}}:{}),
 };
 const env={SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_offline_fixture'}),
  GOOGLE_PLAY_ACCOUNT_BINDING_SECRET:key,GOOGLE_PLAY_TOKEN_KEYRING_JSON:JSON.stringify({active:'fixture',keys:{fixture:'34'.repeat(32)}}),
  GOOGLE_PLAY_SERVICE_ACCOUNT_JSON:JSON.stringify({type:'service_account',client_email:'billing@fixture.iam.gserviceaccount.com',
   private_key:'-----BEGIN PRIVATE KEY-----\nnot-a-real-key\n-----END PRIVATE KEY-----'}),
  GOOGLE_PLAY_BILLING_ENABLED:'true',GOOGLE_PLAY_TEST_MODE:environment==='test'?'true':'false'};
 const handler=createHandler({env:name=>env[name],fetchImpl:async(url,init={})=>{
  if(url===BASE+'/auth/v1/user')return Response.json({id:owner,email_confirmed_at:new Date().toISOString()});
  const args=JSON.parse(init.body);
  if(url===BASE+'/rest/v1/rpc/vq_ad_entitlement_v1')return Response.json(await state(args.p_user_id,args.p_test_mode_enabled));
  assert.equal(url,BASE+'/rest/v1/rpc/vq_google_play_billing_v1','only the disposable SQL adapter may receive a billing request');
  events.push('sql_'+args.p_action);
  return Response.json(await rpc(args.p_action,args.p_user_id,args.p_token_hash,args.p_product_id,args.p_lease_id,args.p_receipt,args.p_catalog_hash));
 },providerFactory:()=>({
  read:async(id,value)=>{assert.equal(id,product);assert.equal(value,token);events.push('provider_read');return structuredClone(providerBody);},
  acknowledge:async(id,value)=>{
   assert.equal(id,product);assert.equal(value,token);events.push('provider_ack');
   const table=plan==='remove_ads'?'ad_entitlements.remove_ads_purchases':'google_play_billing.purchases';
   const rows=await q(`SELECT status,token_envelope IS NOT NULL AS durable FROM ${table} WHERE token_hash=$1`,[hash]);
   assert.deepEqual(rows,[{status:'verified',durable:true}],'acknowledgement must follow the real durable commit');
   if(failAcknowledgement)throw new Error('synthetic acknowledgement response lost');
   providerBody.acknowledgementState='ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED';
  },
  consume:async()=>{assert.fail('foreground verification must never consume a product');},
 })});
 const request=async(action='ad_entitlement')=>{
  const response=await handler(new Request('https://fixture.invalid/functions/v1/google-play-billing',{
   method:'POST',headers:{origin:'https://localhost','content-type':'application/json',
    Authorization:'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmaXh0dXJlIn0.fixture-signature'},
   body:JSON.stringify(action==='verify'?{action,productId:product,purchaseToken:token}:{action}),
  }));
  return {http:response.status,body:await response.json()};
 };
 return {request,providerBody,events,hash,order,env,
  setOwner:value=>{owner=value;},failAck:value=>{failAcknowledgement=value;}};
}

test('migrations preserve the installed dispatcher bodies, maintenance patches and every existing release-policy field',async()=>{
 assert.deepEqual(policyAfterMigration,policyBeforeMigration);
 const old="(p_payload->>'productId'='general_pass_3d_google')";
 const replacement="(p_payload->>'productId' IN ('general_pass_3d_google','general_remove_ads_google'))";
 assert.equal(originalWorker.split(old).length-1,1,'the single installed one-time quarantine check is identified exactly');
 const expectedBilling=originalBilling.replace('CREATE OR REPLACE FUNCTION public.vq_google_play_billing_v1(',
  'CREATE OR REPLACE FUNCTION ad_entitlements.membership_billing_delegate_v1(');
 const expectedWorker=originalWorker.replace(old,replacement).replace('CREATE OR REPLACE FUNCTION public.vq_google_play_worker_v1(',
  'CREATE OR REPLACE FUNCTION ad_entitlements.membership_worker_delegate_v1(');
 assert.equal((await q("SELECT pg_get_functiondef('ad_entitlements.membership_billing_delegate_v1(text,uuid,text,text,uuid,jsonb,text)'::regprocedure) AS definition"))[0].definition,expectedBilling);
 assert.equal((await q("SELECT pg_get_functiondef('ad_entitlements.membership_worker_delegate_v1(text,jsonb)'::regprocedure) AS definition"))[0].definition,expectedWorker);
 for(const signature of ['ad_entitlements.membership_billing_delegate_v1(text,uuid,text,text,uuid,jsonb,text)','ad_entitlements.membership_worker_delegate_v1(text,jsonb)']){
  assert.equal((await q("SELECT has_function_privilege('service_role',$1,'EXECUTE') AS exposed",[signature]))[0].exposed,false);
 }
});

test('new schema is private, policies are OFF and client cannot select an entitlement owner',async()=>{
 await reset();
 const rows=await q(`SELECT relrowsecurity,relforcerowsecurity,has_table_privilege('service_role',oid,'SELECT,INSERT,UPDATE,DELETE') AS exposed
  FROM pg_class WHERE relnamespace='ad_entitlements'::regnamespace AND relkind='r'`);
 assert.equal(rows.length,5);for(const r of rows){assert.equal(r.relrowsecurity,true);assert.equal(r.relforcerowsecurity,true);assert.equal(r.exposed,false);}
 const policy=(await q('SELECT * FROM ad_entitlements.remove_ads_policy'))[0];
 assert.equal(policy.production_enabled,false);assert.equal(policy.test_enabled,false);assert.equal(policy.purchase_option_id,null);
 const context=await rpc('context',A);assert.equal(context.removeAdsPurchasesEnabled,false);assert.equal(context.catalog.remove_ads,undefined);
 await q("SELECT set_config('request.jwt.claim.sub',$1,false)",[A]);assert.equal((await state(B)).ok,false);
 await db.exec("SELECT set_config('request.jwt.claim.sub','',false)");
 assert.equal((await state()).isAdFree,false);
});

test('historical verified paid Google month/year remains ad-free after expiry, cancel or hold; no paid evidence never qualifies',async()=>{
 await reset();await googleSource();
 let result=await state();assert.equal(result.reason,'permanent_monthly');assert.equal(result.activeMembership,false);assert.equal(result.expiresAt,null);
 await state();assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,1);
 await db.exec("UPDATE google_play_billing.purchases SET status='revoked',last_reason='subscription_not_current'");
 assert.equal((await state()).isAdFree,true);
 assert.equal((await state(B)).isAdFree,false);
 await reset();await googleSource({ack:false});assert.equal((await state()).isAdFree,false);
 await reset();await googleSource({positive:false});assert.equal((await state()).isAdFree,false);
});

test('exact-order refund, revocation and chargeback revoke only their source; another paid source survives',async()=>{
 await reset();await googleSource();await googleSource({token:'b'.repeat(64),order:'GPA.fixture-annual',plan:'annual'});
 await state();
 await q("SELECT public.vq_google_play_fence_order_v1($1,$2,'chargeback')",['GPA.fixture-history','a'.repeat(64)]);
 assert.equal((await state()).reason,'permanent_annual');
 await q('SELECT public.vq_ad_google_revoke_v1($1,$2)',['GPA.fixture-annual','b'.repeat(64)]);
 assert.equal((await state()).isAdFree,false);
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,2);
 await state();assert.equal((await state()).isAdFree,false,'replay must not erase refund fences');
});
test('two renewal orders on one Google token remain independent after an old-order refund',async()=>{
 await reset();await googleSource();
 const token='a'.repeat(64),renewal='GPA.fixture-same-token-renewal';
 await q('INSERT INTO google_play_billing.orders(order_id,token_hash,owner_id,environment) VALUES($1,$2,$3::uuid,\'production\')',[renewal,token,A]);
 await q(`INSERT INTO google_play_billing.receipt_history(token_hash,evidence)
  SELECT token_hash,evidence||jsonb_build_object('orderId',$2::text) FROM google_play_billing.receipt_history
  WHERE token_hash=$1 ORDER BY id LIMIT 1`,[token,renewal]);
 await q('UPDATE google_play_billing.purchases SET order_id=$2 WHERE token_hash=$1',[token,renewal]);
 assert.equal((await state()).reason,'permanent_monthly');
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,2);
 await q("SELECT public.vq_google_play_fence_order_v1($1,$2,'provider_refund')",['GPA.fixture-history',token]);
 assert.equal((await state()).isAdFree,true);
 const sources=await q(`SELECT source_id,ad_entitlements.source_revoked_v1(s) AS revoked
  FROM ad_entitlements.permanent_sources s ORDER BY source_id`);
 assert.deepEqual(sources,[{source_id:'GPA.fixture-history',revoked:true},{source_id:renewal,revoked:false}]);
 await q('SELECT public.vq_ad_google_revoke_v1($1,$2)',[renewal,token]);
 assert.equal((await state()).isAdFree,false);
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,2);
});

test('fresh purchase context hides lifetime product for expired paid members and retains protection until every paid source is revoked',async()=>{
 await reset();await configureRemoveAds();
 let context=await rpc('context',A);assert.equal(context.removeAdsPurchasesEnabled,true);assert.ok(context.catalog.remove_ads);
 await googleSource();await googleSource({token:'b'.repeat(64),order:'GPA.fixture-second-source',plan:'annual'});
 context=await rpc('context',A);
 assert.equal(context.active,false,'membership expired');assert.equal(context.purchasesEnabled,true,'other membership products remain available');
 assert.equal(context.removeAdsPurchasesEnabled,false);assert.equal(context.catalog.remove_ads,undefined);
 assert.deepEqual(Object.keys(context.catalog).sort(),['annual','monthly','three_day']);
 assert.equal(context.removeAdsOwned,true);assert.equal(context.removeAdsRestoreCatalog.productId,'general_remove_ads_google');
 await q("SELECT public.vq_google_play_fence_order_v1($1,$2,'provider_refund')",['GPA.fixture-history','a'.repeat(64)]);
 context=await rpc('context',A);assert.equal(context.removeAdsPurchasesEnabled,false);assert.equal(context.catalog.remove_ads,undefined);
 await q("SELECT public.vq_google_play_fence_order_v1($1,$2,'provider_refund')",['GPA.fixture-second-source','b'.repeat(64)]);
 context=await rpc('context',A);assert.equal(context.removeAdsPurchasesEnabled,true);assert.ok(context.catalog.remove_ads);
});

test('benefit lookup failures close only the standalone purchase gate and preserve the three existing products',async()=>{
 await reset();await configureRemoveAds();
 const original=(await q("SELECT pg_get_functiondef('ad_entitlements.refresh_sources_v1(uuid,text)'::regprocedure) AS definition"))[0].definition;
 try{
  await db.exec(`CREATE OR REPLACE FUNCTION ad_entitlements.refresh_sources_v1(p_user_id uuid,p_environment text)
   RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$ BEGIN RAISE EXCEPTION 'synthetic lookup unavailable'; END $$;`);
  const context=await rpc('context',A);assert.equal(context.ok,true);assert.equal(context.purchasesEnabled,true);
  assert.equal(context.removeAdsPurchasesEnabled,false);assert.equal(context.catalog.remove_ads,undefined);
  assert.deepEqual(Object.keys(context.catalog).sort(),['annual','monthly','three_day']);
 }finally{await db.exec(original);}
});

test('three-day card loses ad removal at expiry and reviewer access never creates a permanent source',async()=>{
 await reset();await googleSource({plan:'three_day',expired:false});
 assert.equal((await q('SELECT extract(epoch FROM period_end-period_start)::int AS seconds FROM google_play_billing.purchases'))[0].seconds,259200);
 let result=await state();assert.equal(result.reason,'three_day');assert.equal(result.activeMembership,true);assert.ok(result.expiresAt);
 const originalEnd=result.expiresAt;
 assert.equal((await state()).expiresAt,originalEnd,'reading the benefit never starts a new 72-hour interval');
 await db.exec("UPDATE google_play_billing.purchases SET provider_checked_at=now()-interval '6 minutes'");
 result=await state();assert.equal(result.ok,false);assert.equal(result.reason,'entitlement_unavailable');
 await db.exec("UPDATE google_play_billing.purchases SET period_start=now()-interval '72 hours 1 second',period_end=now()-interval '1 second',status='revoked',last_reason='period_expired'");
 result=await state();assert.equal(result.isAdFree,false);
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,0);
 await db.exec(`UPDATE general_billing.play_review_access_policy SET enabled=true,approved_at=now()-interval '1 hour',
  expires_at=now()+interval '1 hour',approval_evidence_sha256=repeat('f',64);
  INSERT INTO general_billing.play_review_accounts(user_id,approved_at,expires_at,approval_evidence_sha256)
   VALUES('${A}',now()-interval '1 hour',now()+interval '1 hour',repeat('f',64));`);
 result=await state();assert.equal(result.reason,'active_membership');assert.equal(result.activeMembership,true);
 await db.exec("UPDATE general_billing.play_review_access_policy SET enabled=false");
 assert.equal((await state()).isAdFree,false);
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,0);
});

test('Stripe permanent sources require paid verified invoice and independent attestation; renewal cancellation does not revoke',async()=>{
 await reset();await stripeSource();
 assert.equal((await state()).reason,'permanent_monthly');
 await q(`INSERT INTO general_billing.live_membership_suppressions VALUES($1::uuid,'cus_fixture','sub_fixture',NULL,'cancellation')`,[A]);
 await q(`INSERT INTO general_billing.live_membership_suppressions VALUES($1::uuid,'cus_fixture','sub_fixture',NULL,'failed_renewal')`,[A]);
 assert.equal((await state()).isAdFree,true);
 await q(`INSERT INTO general_billing.live_membership_suppressions VALUES($1::uuid,'cus_fixture',NULL,'in_fixturePaid','dispute')`,[A]);
 assert.equal((await state()).isAdFree,false);
 await reset();await stripeSource({verified:false});assert.equal((await state()).isAdFree,false);
 await reset();await stripeSource({attested:false});assert.equal((await state()).isAdFree,false);
});
test('two paid Stripe invoices on one subscription are separate sources and only the refunded invoice is revoked',async()=>{
 await reset();await configureRemoveAds();
 await stripeSource({invoice:'in_fixtureFirst'});await stripeSource({invoice:'in_fixtureSecond'});
 let result=await state();assert.equal(result.reason,'permanent_monthly');assert.equal(result.activeMembership,false);
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,2);
 // The real Stripe writer supplies an invoice scope and NULL subscription for
 // a charge refund. The underlying schema permits exactly one suppression scope.
 await q(`INSERT INTO general_billing.live_membership_suppressions VALUES($1::uuid,'cus_fixture',NULL,'in_fixtureFirst','refund')`,[A]);
 result=await state();assert.equal(result.isAdFree,true);assert.equal(result.expiresAt,null);
 assert.deepEqual(await q(`SELECT source_id,ad_entitlements.source_revoked_v1(s) AS revoked
  FROM ad_entitlements.permanent_sources s ORDER BY source_id`),[
  {source_id:'in_fixtureFirst',revoked:true},{source_id:'in_fixtureSecond',revoked:false},
 ]);
 let context=await rpc('context',A);assert.equal(context.removeAdsPurchasesEnabled,false);assert.equal(context.catalog.remove_ads,undefined);
 await state();assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,2);
 await q(`INSERT INTO general_billing.live_membership_suppressions VALUES($1::uuid,'cus_fixture',NULL,'in_fixtureSecond','dispute')`,[A]);
 assert.equal((await state()).isAdFree,false);
 context=await rpc('context',A);assert.equal(context.removeAdsPurchasesEnabled,true);assert.ok(context.catalog.remove_ads);
 // A later independently paid renewal survives both older invoice suppressions.
 await stripeSource({invoice:'in_fixtureThird'});assert.equal((await state()).isAdFree,true);
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,3);
 await assert.rejects(q(`INSERT INTO general_billing.live_membership_suppressions VALUES($1::uuid,'cus_fixture','sub_fixture','in_fixtureThird','refund')`,[A]),error=>error.code==='23514');
});

test('test receipts remain test-only and no status on a stale worker is permission to show ads',async()=>{
 await reset();await googleSource({environment:'test'});
 assert.equal((await state()).isAdFree,false);
 await approveTestContext();
 let result=await state(A,true);assert.equal(result.environment,'test');assert.equal(result.isAdFree,true);
 result=await state(A,false);assert.equal(result.environment,'production');assert.equal(result.isAdFree,false);
 await db.exec("UPDATE google_play_billing.test_access_policy SET enabled=false");
 result=await state(A,true);assert.equal(result.environment,'production');assert.equal(result.isAdFree,false);
 await db.exec("UPDATE google_play_billing.reconciliation_state SET last_completed_at=now()-interval '10 minutes'");
 result=await state();assert.equal(result.ok,false);assert.equal(result.verified,false);assert.equal(result.reason,'entitlement_unavailable');
});
test('closing new test purchases preserves unknown ad status for an admitted original 72-hour pass without extending membership',async()=>{
 await closedTestPassFixture();
 const policy=(await q('SELECT to_jsonb(p) AS value FROM google_play_billing.release_policy p'))[0].value;
 const predicates=(await q('SELECT google_play_billing.test_purchase_ready_v1($1::uuid) AS purchase,google_play_billing.test_entitlement_check_v1($1::uuid) AS membership',[A]))[0];
 assert.deepEqual(predicates,{purchase:false,membership:false});
 let result=await state(A,true);
 assert.equal(result.ok,false);assert.equal(result.verified,false);assert.equal(result.environment,'test');
 assert.equal(result.reason,'entitlement_unavailable');assert.equal(result.isAdFree,undefined);
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,0);
 assert.deepEqual((await q('SELECT to_jsonb(p) AS value FROM google_play_billing.release_policy p'))[0].value,policy);
 result=await state(A,false);assert.equal(result.environment,'production');assert.equal(result.isAdFree,false);
 result=await state(B,true);assert.equal(result.environment,'production');assert.equal(result.isAdFree,false);
 // Receipt staleness cannot reinterpret an unexpired, admitted payment as free.
 await db.exec("UPDATE google_play_billing.purchases SET provider_checked_at=now()-interval '6 minutes'");
 result=await state(A,true);assert.equal(result.environment,'test');assert.equal(result.ok,false);
 // A genuine production benefit keeps its confirmed status ahead of the guard.
 await googleSource({token:'b'.repeat(64),order:'GPA.fixture-production-monthly'});
 result=await state(A,true);assert.equal(result.environment,'production');assert.equal(result.reason,'permanent_monthly');
 assert.equal(result.isAdFree,true);assert.equal(result.activeMembership,false);
});
test('closed-test ad guard rejects missing or revoked admission, wrong owners, unpaid, expired and fenced evidence',async()=>{
 const mutations=[
  ['missing historical admission','DELETE FROM google_play_billing.test_access_accounts'],
  ['revoked historical admission','UPDATE google_play_billing.test_access_accounts SET revoked_at=now()'],
  ['another approved owner',`UPDATE google_play_billing.test_access_accounts SET user_id='${B}'`],
  ['approval outside original purchase','UPDATE google_play_billing.test_access_accounts SET approved_at=now()-interval \'30 minutes\',expires_at=now()+interval \'30 minutes\''],
  ['unacknowledged receipt','UPDATE google_play_billing.purchases SET acknowledged=false'],
  ['pending receipt',"UPDATE google_play_billing.purchases SET status='pending'"],
  ['wrong exact paid order',"UPDATE google_play_billing.receipt_history SET evidence=evidence||'{\"orderId\":\"GPA.fixture-another-order\"}'::jsonb"],
  ['not the original 72-hour duration',"UPDATE google_play_billing.purchases SET period_start=period_start-interval '1 second'"],
  ['expired original pass',"UPDATE google_play_billing.purchases SET period_start=now()-interval '72 hours 1 second',period_end=now()-interval '1 second'"],
  ['replaced token',"UPDATE google_play_billing.purchases SET replaced_by_token_hash=repeat('b',64)"],
  ['token fence',`INSERT INTO google_play_billing.token_fences(token_hash,replaced_by_token_hash,owner_id,environment)
   VALUES(repeat('a',64),repeat('b',64),'${A}','test')`],
  ['exact order refund',"SELECT public.vq_google_play_fence_order_v1('GPA.fixture-history',repeat('a',64),'provider_refund')"],
  ['explicit order revocation',"SELECT public.vq_ad_google_revoke_v1('GPA.fixture-history',repeat('a',64))"],
 ];
 for(const [name,sql] of mutations){
  await closedTestPassFixture();await db.exec(sql);
  const result=await state(A,true);
  assert.equal(result.environment,'production',name);assert.equal(result.isAdFree,false,name);assert.equal(result.reason,'none',name);
  assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,0,name);
 }
});
test('Stripe test invoices never create production ad rights and a charge dispute revokes only test evidence',async()=>{
 await reset();await approveTestContext();
 await q(`INSERT INTO general_billing.test_customer_bindings VALUES($1::uuid,'cus_fixtureTest','acct_fixture',false,'stripe_test_api_independent_lookup')`,[A]);
 await q(`INSERT INTO general_billing.test_subscription_invoice_receipts VALUES('in_fixtureTest','evt_fixtureTest',$1::uuid,
  'general_premium_monthly','acct_fixture','cus_fixtureTest','sub_fixtureTest','ch_fixtureTest',299,false,now()-interval '1 day',now())`,[A]);
 assert.equal((await state()).isAdFree,false);
 const result=await state(A,true);assert.equal(result.environment,'test');assert.equal(result.reason,'permanent_monthly');
 assert.equal(result.activeMembership,false);assert.equal((await state(B,true)).isAdFree,false);
 assert.deepEqual(await q('SELECT DISTINCT environment FROM ad_entitlements.permanent_sources'),[{environment:'test'}]);
 await q(`INSERT INTO general_billing.test_membership_suppressions VALUES($1::uuid,'cus_fixtureTest','charge_disputed','ch_fixtureTest',false)`,[A]);
 assert.equal((await state(A,true)).isAdFree,false);assert.equal((await state()).isAdFree,false);
});

test('actual Edge handler and actual SQL return the same authenticated free, permanent and refunded contract without provider access',async()=>{
 await reset();
 let serverTestMode=false;
 const calls=[],jwt='eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmaXh0dXJlIn0.fixture-signature';
 const handler=createHandler({
  env:name=>name==='SUPABASE_SECRET_KEYS'?JSON.stringify({default:'sb_secret_offline_fixture'}):
   name==='GOOGLE_PLAY_TEST_MODE'&&serverTestMode?'true':undefined,
  fetchImpl:async(url,init={})=>{
   calls.push(url);
   if(url===BASE+'/auth/v1/user')return Response.json({id:A,email_confirmed_at:new Date().toISOString()});
   assert.equal(url,BASE+'/rest/v1/rpc/vq_ad_entitlement_v1','no real Auth, database or Google call is allowed');
   const args=JSON.parse(init.body);assert.deepEqual(args,{p_user_id:A,p_test_mode_enabled:serverTestMode});
   return Response.json(await state(args.p_user_id,args.p_test_mode_enabled));
  },
  providerFactory:()=>{throw new Error('No provider is needed for ad status');},
 });
 const request=()=>handler(new Request('https://fixture.invalid/functions/v1/google-play-billing',{
  method:'POST',headers:{origin:'https://localhost',Authorization:'Bearer '+jwt,'content-type':'application/json'},
  body:JSON.stringify({action:'ad_entitlement'}),
 }));
 let response=await request();assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');
 let result=await response.json();assert.equal(result.reason,'none');assert.equal(result.isAdFree,false);
 await googleSource();result=await(await request()).json();
 assert.equal(result.reason,'permanent_monthly');assert.equal(result.isAdFree,true);assert.equal(result.activeMembership,false);
 assert.equal(result.expiresAt,null);assert.equal(result.environment,'production');
 assert.deepEqual(Object.keys(result).sort(),['activeMembership','checkedAt','environment','expiresAt','isAdFree','ok','reason','verified']);
 await q("SELECT public.vq_google_play_fence_order_v1($1,$2,'chargeback')",['GPA.fixture-history','a'.repeat(64)]);
 result=await(await request()).json();assert.equal(result.reason,'none');assert.equal(result.isAdFree,false);
 assert.equal(calls.length,6);
 await closedTestPassFixture();serverTestMode=true;
 response=await request();assert.equal(response.status,503);
 assert.deepEqual(await response.json(),{ok:false,verified:false,reason:'entitlement_unavailable'});
 assert.equal(calls.length,8);
});

test('standalone product commits before acknowledgement, is non-expiring, restores idempotently, never grants Premium, and refunds cannot replay',async()=>{
 await reset();
 const token='e'.repeat(64),product='general_remove_ads_google';
 await rpc('bind',A,null,null,null,{accountBinding:token});
 let result=await rpc('claim',A,token,product,null,null,'e'.repeat(64));assert.equal(result.ok,false);
 await configureRemoveAds();
 const seal=(await q('SELECT catalog_sha256 FROM ad_entitlements.remove_ads_policy'))[0].catalog_sha256;
 const context=await rpc('context',A);assert.equal(context.removeAdsPurchasesEnabled,true);assert.equal(context.catalog.remove_ads.productId,product);
 const oldSeal=(await q('SELECT catalog_sha256 FROM google_play_billing.release_policy'))[0].catalog_sha256;
 assert.notEqual(seal,oldSeal);assert.equal(context.catalogHash,oldSeal);
 let lease=(await rpc('claim',A,token,product,null,null,seal)).leaseId;
 const times=(await q('SELECT clock_timestamp() AS observed,clock_timestamp()-interval \'3 years\' AS purchased'))[0];
 const receipt={decision:'verified',reason:'paid',productId:product,environment:'production',observedAt:times.observed,
  periodStart:times.purchased,orderId:'GPA.fixture-remove-ads',accountBinding:token,acknowledged:false,autoRenew:false,tokenEnvelope:envelope};
 result=await rpc('commit',A,token,product,lease,receipt,seal);assert.equal(result.durablyCommitted,true);
 assert.equal((await state()).isAdFree,false);
 result=await rpc('acknowledged',A,token,product,lease,null,seal);assert.equal(result.isAdFree,true);assert.equal(result.active,false);
 assert.equal((await state()).reason,'permanent_purchase');assert.equal((await state()).expiresAt,null);
 const ownedContext=await rpc('context',A);assert.equal(ownedContext.removeAdsPurchasesEnabled,false);assert.equal(ownedContext.catalog.remove_ads,undefined);
 result=await rpc('claim',B,token,product,null,null,seal);assert.equal(result.ok,false);
 lease=(await rpc('claim',A,token,product,null,null,seal)).leaseId;
 receipt.observedAt=(await q('SELECT clock_timestamp() AS t'))[0].t;receipt.acknowledged=true;
 assert.equal((await rpc('commit',A,token,product,lease,receipt,seal)).ok,true);
 assert.equal((await rpc('acknowledged',A,token,product,lease,null,seal)).isAdFree,true);
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,1);
 await q("SELECT public.vq_google_play_fence_order_v1($1,$2,'voided_order')",[receipt.orderId,token]);
 assert.equal((await state()).isAdFree,false);
 lease=(await rpc('claim',A,token,product,null,null,seal)).leaseId;
 receipt.observedAt=(await q('SELECT clock_timestamp() AS t'))[0].t;
 result=await rpc('commit',A,token,product,lease,receipt,seal);assert.equal(result.reason,'receipt_suppressed');
});

test('actual SQL uses the exact original 72-hour endpoint even before a worker changes verified status',async()=>{
 for(const delta of [1,0,-1]){
  await reset();await googleSource({plan:'three_day',expired:false});
  // One outer SQL statement gives the real predicates the same database time.
  // Only this synthetic receipt is placed 1 ms before/at/after its endpoint.
  await db.exec(`DO $boundary$
   DECLARE endpoint timestamptz:=statement_timestamp()+interval '${delta} millisecond'; result jsonb;
   BEGIN
    UPDATE google_play_billing.purchases SET period_start=endpoint-interval '72 hours',period_end=endpoint,
     provider_checked_at=statement_timestamp(),status='verified',last_reason='paid';
    result:=public.vq_ad_entitlement_v1('${A}'::uuid,false);
    IF result->>'ok' IS DISTINCT FROM 'true' OR result->>'verified' IS DISTINCT FROM 'true'
     OR result->>'environment' IS DISTINCT FROM 'production'
     OR result->>'isAdFree' IS DISTINCT FROM '${delta>0}'
     OR result->>'activeMembership' IS DISTINCT FROM '${delta>0}'
     OR result->>'reason' IS DISTINCT FROM '${delta>0?'three_day':'none'}'
    THEN RAISE EXCEPTION 'Incorrect 72-hour endpoint decision at delta ${delta} ms: %',result; END IF;
    IF ${delta>0} AND (result->>'expiresAt')::timestamptz IS DISTINCT FROM endpoint
    THEN RAISE EXCEPTION 'Original expiry was changed'; END IF;
    IF ${delta<=0} AND result->'expiresAt' IS DISTINCT FROM 'null'::jsonb
    THEN RAISE EXCEPTION 'Expired pass retained an expiry benefit'; END IF;
   END $boundary$;`);
  assert.deepEqual(await q(`SELECT status,extract(epoch FROM period_end-period_start)::int AS seconds
   FROM google_play_billing.purchases`),[{status:'verified',seconds:259200}]);
  assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,0);
 }
});

test('closed-test protection ends at the original endpoint without turning a test payment into production rights',async()=>{
 for(const delta of [1,0,-1]){
  await closedTestPassFixture();
  await db.exec(`DO $boundary$
   DECLARE endpoint timestamptz:=statement_timestamp()+interval '${delta} millisecond'; result jsonb;
   BEGIN
    UPDATE google_play_billing.purchases SET period_start=endpoint-interval '72 hours',period_end=endpoint,
     provider_checked_at=statement_timestamp();
    UPDATE google_play_billing.test_access_accounts SET approved_at=endpoint-interval '72 hours 10 minutes',
     expires_at=endpoint-interval '71 hours';
    result:=public.vq_ad_entitlement_v1('${A}'::uuid,true);
    IF result->>'ok' IS DISTINCT FROM '${delta<=0}'
     OR result->>'verified' IS DISTINCT FROM '${delta<=0}'
     OR result->>'environment' IS DISTINCT FROM '${delta>0?'test':'production'}'
     OR result->>'reason' IS DISTINCT FROM '${delta>0?'entitlement_unavailable':'none'}'
    THEN RAISE EXCEPTION 'Incorrect closed-test endpoint decision at delta ${delta} ms: %',result; END IF;
    IF result->>'isAdFree'='true' OR google_play_billing.test_entitlement_check_v1('${A}'::uuid)
     OR google_play_billing.test_purchase_ready_v1('${A}'::uuid)
    THEN RAISE EXCEPTION 'A closed test window was reopened'; END IF;
   END $boundary$;`);
  assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,0);
 }
});

test('actual Edge-to-SQL pass restore preserves its original 72 hours and rejects a shifted completion time',async()=>{
 await reset();const h=await edgeSqlFixture('three_day');
 let result=await h.request('verify');assert.equal(result.http,200);assert.equal(result.body.status,'verified');assert.equal(result.body.active,true);
 result=await h.request();assert.equal(result.body.reason,'three_day');assert.equal(result.body.isAdFree,true);
 const original=(await q('SELECT period_start,period_end FROM google_play_billing.purchases WHERE token_hash=$1',[h.hash]))[0];
 assert.equal(new Date(original.period_end).getTime()-new Date(original.period_start).getTime(),259200000);
 assert.equal(Date.parse(result.body.expiresAt),new Date(original.period_end).getTime());
 const ackCount=h.events.filter(x=>x==='provider_ack').length;
 result=await h.request('verify');assert.equal(result.body.status,'verified');
 assert.equal(h.events.filter(x=>x==='provider_ack').length,ackCount,'already acknowledged restore does not acknowledge again');
 h.providerBody.purchaseCompletionTime=new Date(Date.parse(h.providerBody.purchaseCompletionTime)+60000).toISOString();
 result=await h.request('verify');assert.equal(result.http,403);assert.equal(result.body.reason,'pass_period_changed');
 assert.deepEqual((await q('SELECT period_start,period_end FROM google_play_billing.purchases WHERE token_hash=$1',[h.hash]))[0],original);
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,0);
});

test('actual Edge-to-SQL monthly and annual payments survive cancelled renewal and provider expiry until their exact order is refunded',async()=>{
 for(const plan of ['monthly','annual']){
  await reset();const h=await edgeSqlFixture(plan);
  let result=await h.request('verify');assert.equal(result.http,200);assert.equal(result.body.status,'verified');assert.equal(result.body.active,true);
  result=await h.request();assert.equal(result.body.reason,'permanent_'+plan);assert.equal(result.body.activeMembership,true);assert.equal(result.body.expiresAt,null);
  h.providerBody.subscriptionState='SUBSCRIPTION_STATE_CANCELED';
  h.providerBody.canceledStateContext={userInitiatedCancellation:{}};
  h.providerBody.lineItems[0].autoRenewingPlan={};
  result=await h.request('verify');assert.equal(result.body.status,'verified');assert.equal(result.body.active,true);
  h.providerBody.subscriptionState='SUBSCRIPTION_STATE_EXPIRED';
  h.providerBody.lineItems[0].expiryTime=new Date(Date.now()-1000).toISOString();
  result=await h.request('verify');assert.equal(result.body.status,'denied');assert.equal(result.body.active,false);
  result=await h.request();assert.equal(result.body.reason,'permanent_'+plan);assert.equal(result.body.activeMembership,false);assert.equal(result.body.isAdFree,true);
  assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,1);
  await q("SELECT public.vq_google_play_fence_order_v1($1,$2,'chargeback')",[h.order,h.hash]);
  result=await h.request();assert.equal(result.body.reason,'none');assert.equal(result.body.isAdFree,false);
  assert.equal(h.events.filter(x=>x==='provider_ack').length,1);
 }
});

test('actual Edge-to-SQL standalone lifecycle handles pending, lost acknowledgement, restore, owner isolation and mixed-source refunds',async()=>{
 await reset();await configureRemoveAds();
 const h=await edgeSqlFixture('remove_ads',{purchasedAt:Date.now()-3*365*86400000});
 h.providerBody.purchaseStateContext.purchaseState='PENDING';
 let result=await h.request('verify');assert.equal(result.http,200);assert.equal(result.body.status,'pending');assert.equal(result.body.isAdFree,undefined);
 assert.equal(h.events.includes('provider_ack'),false);
 assert.equal((await h.request()).body.isAdFree,false);
 h.providerBody.purchaseStateContext.purchaseState='PURCHASED';h.failAck(true);
 result=await h.request('verify');assert.equal(result.http,503);assert.equal(result.body.status,'pending');assert.notEqual(result.body.isAdFree,true);
 assert.deepEqual(await q('SELECT status,acknowledged FROM ad_entitlements.remove_ads_purchases'),[{status:'verified',acknowledged:false}]);
 assert.equal((await h.request()).body.isAdFree,false);
 h.failAck(false);result=await h.request('verify');
 assert.equal(result.http,200);assert.equal(result.body.isAdFree,true);assert.equal(result.body.active,false);
 result=await h.request();assert.equal(result.body.reason,'permanent_purchase');assert.equal(result.body.expiresAt,null);assert.equal(result.body.activeMembership,false);
 assert.equal((await q('SELECT general_billing.live_general_entitlement_check_v1($1::uuid) AS premium',[A]))[0].premium,false);
 let context=(await h.request('context')).body;assert.equal(context.removeAdsPurchasesEnabled,false);assert.equal(context.catalog.remove_ads,undefined);
 assert.equal(context.removeAdsRestoreCatalog,undefined,'private restore evidence does not enter the client response');
 const ackCount=h.events.filter(x=>x==='provider_ack').length;
 result=await h.request('verify');assert.equal(result.body.status,'verified');assert.equal(result.body.isAdFree,true);
 assert.equal(h.events.filter(x=>x==='provider_ack').length,ackCount);
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,1);
 h.setOwner(B);const reads=h.events.filter(x=>x==='provider_read').length;
 result=await h.request('verify');assert.equal(result.http,403);assert.equal(result.body.reason,'purchase_owner_mismatch');
 assert.equal(h.events.filter(x=>x==='provider_read').length,reads);h.setOwner(A);
 // A separate paid Stripe invoice must survive a refund of the Google item.
 await stripeSource({invoice:'in_fixtureIndependent',plan:'annual'});
 h.providerBody.productLineItem[0].productOfferDetails.refundableQuantity=0;
 result=await h.request('verify');assert.equal(result.body.status,'denied');assert.equal(result.body.reason,'purchase_refunded');
 result=await h.request();assert.equal(result.body.reason,'permanent_annual');assert.equal(result.body.isAdFree,true);
 context=(await h.request('context')).body;assert.equal(context.removeAdsPurchasesEnabled,false);assert.equal(context.catalog.remove_ads,undefined);
 await q(`INSERT INTO general_billing.live_membership_suppressions VALUES($1::uuid,'cus_fixture',NULL,'in_fixtureIndependent','dispute')`,[A]);
 result=await h.request();assert.equal(result.body.reason,'none');assert.equal(result.body.isAdFree,false);
 context=(await h.request('context')).body;assert.equal(context.removeAdsPurchasesEnabled,true);
 h.providerBody.productLineItem[0].productOfferDetails.refundableQuantity=1;
 result=await h.request('verify');assert.equal(result.http,403);assert.equal(result.body.reason,'receipt_suppressed');
 assert.equal((await h.request()).body.isAdFree,false,'old positive provider data cannot revive a refunded source');
 assert.equal(h.events.filter(x=>x==='provider_ack').length,ackCount);
});
