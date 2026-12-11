import test from 'node:test';
import assert from 'node:assert/strict';

let handler;
globalThis.Deno = {
  env: { get: name => name === 'SUPABASE_SECRET_KEYS' ? '{"default":"sb_secret_fixture_only"}' : undefined },
  serve: value => { handler = value; },
};
await import('../supabase/functions/general-premium-game/index.ts');
const USER = '11111111-1111-4111-8111-111111111111';
const token = 'fixturehead.fixturebody.fixturesignature';
const make = ({origin='https://localhost', method='POST', auth=true, body={action:'list',locale:'ja'}}={}) => new Request('https://fixture.invalid/premium', {
  method,
  headers: {Origin:origin,'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+token}:{})},
  ...(method==='POST'?{body:JSON.stringify(body)}:{}),
});

test('Android and iOS preflight accept exact bundled origins, with no anonymous membership',async()=>{
  let calls=0;
  globalThis.fetch=async()=>{calls++;throw Error('unexpected network');};
  for(const origin of ['https://localhost','capacitor://localhost']) {
    const preflight=await handler(make({origin,method:'OPTIONS',auth:false}));
    assert.equal(preflight.status,204);
    assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),origin);
    assert.equal((await handler(make({origin,auth:false}))).status,401);
  }
  for(const origin of ['http://localhost','https://localhost:444','https://localhost.attacker.invalid','capacitor://localhost:444','capacitor://localhost.attacker.invalid','capacitor://127.0.0.1','capacitor://localhost/','null']) {
    const response=await handler(make({origin}));
    assert.equal(response.status,403);
    assert.notEqual(response.headers.get('Access-Control-Allow-Origin'),origin);
  }
  assert.equal(calls,0);
});

test('native and web requests share verified ownership and identical private entitlement gate',async()=>{
  for(const origin of ['https://localhost','capacitor://localhost','https://playviralquiz.com']) {
    const calls=[];
    globalThis.fetch=async(url,options)=>{
      calls.push({url,options});
      if(url.endsWith('/auth/v1/user'))return Response.json({id:USER,email_confirmed_at:'2026-12-10T00:00:00Z'});
      return Response.json({ok:false,reason:'membership_not_available'});
    };
    const response=await handler(make({origin}));
    assert.equal(response.status,403);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),origin);
    assert.equal(calls.length,2);
    assert.ok(calls[0].url.endsWith('/auth/v1/user'));
    assert.equal(calls[0].options.headers.Authorization,'Bearer '+token);
    assert.ok(calls[1].url.endsWith('/rpc/vq_general_premium_localized_action_v1'));
    assert.deepEqual(JSON.parse(calls[1].options.body),{p_user_id:USER,p_locale:'ja',p_action:'list',p_limit:5});
    assert.deepEqual(await response.json(),{ok:false,reason:'membership_not_available'});
  }
});

test('native origin cannot inject identity, bypass failed authentication or manufacture a question result',async()=>{
 for(const origin of ['https://localhost','capacitor://localhost']) {
  let calls=0;
  globalThis.fetch=async()=>{calls++;return Response.json({error:'invalid_jwt'},{status:401});};
  assert.equal((await handler(make({origin,body:{action:'list',locale:'ja',p_user_id:USER}}))).status,400);
  assert.equal(calls,0);
  assert.equal((await handler(make({origin}))).status,401);
  assert.equal(calls,1);
  globalThis.fetch=async(url)=>url.endsWith('/auth/v1/user')?Response.json({id:USER}):Response.json({ok:true,questions:[],available_count:0});
  const response=await handler(make({origin}));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('Cache-Control'),'private, no-store');
  assert.deepEqual(await response.json(),{ok:true,questions:[],available_count:0});
 }
});
