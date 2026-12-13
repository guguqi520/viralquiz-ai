/* Exercise the real webhook entrypoint with offline provider/RPC fixtures.
 * Signature construction is the mocked boundary; transport/SDK HMAC tests run
 * separately in Deno. No real credentials, provider calls, database writes, or
 * live-payment acceptance evidence are created by this test.
 * Run: node --experimental-vm-modules tests/general_live_paid_runtime_test.cjs
 */
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {resolve, dirname} = require('node:path');
const vm = require('node:vm');
const {stripTypeScriptTypes} = require('node:module');

const ROOT = resolve(__dirname, '../supabase/functions/general-live-webhook');
const USER = '11111111-1111-4111-8111-111111111111';
const PRICE = 'price_1Ukjbl6Y3OnFo1tHua6zVpMY';
const STAGE = 'vq_live_staging_gateway_v1';
const FULFILL = 'vq_live_public_fulfill_3day_v1';

async function scenario(change = {}, laterCharge = null, authorization = {}, promotion = null) {
  const trace = [];
  const metadata = {viralquiz_user_id: USER, viralquiz_plan_id: 'general_pass_3d',
    content_bank: 'general_content', adult_access: 'false', environment: 'live'};
  const fixtures = {
    session: {id: 'cs_live_Fixture', object: 'checkout.session', livemode: true,
      mode: 'payment', status: 'complete', payment_status: 'paid',
      customer: 'cus_Fixture', payment_intent: 'pi_Fixture', client_reference_id: USER,
      currency: 'aud', amount_total: 299, amount_subtotal: 299,
      total_details: {amount_tax: 27, amount_discount: 0, amount_shipping: 0},
      automatic_tax: {enabled: true, status: 'complete', liability: {type: 'self'}, disabled_reason: null},
      consent_collection: {terms_of_service: 'required'}, consent: {terms_of_service: 'accepted'}, metadata},
    line: {price: {id: PRICE, product: 'prod_VmIBZ66BrEcaJe'}, quantity: 1,
      currency: 'aud', amount_total: 299, amount_subtotal: 299, amount_discount: 0, amount_tax: 27},
    price: {id: PRICE, product: 'prod_VmIBZ66BrEcaJe', livemode: true, active: true,
      currency: 'aud', unit_amount: 299, tax_behavior: 'inclusive', type: 'one_time', metadata},
    intent: {id: 'pi_Fixture', object: 'payment_intent', livemode: true, status: 'succeeded',
      customer: 'cus_Fixture', currency: 'aud', amount: 299, amount_received: 299,
      latest_charge: 'ch_Fixture', metadata},
    charge: {id: 'ch_Fixture', object: 'charge', livemode: true, status: 'succeeded',
      customer: 'cus_Fixture', payment_intent: 'pi_Fixture', paid: true, captured: true,
      currency: 'aud', amount: 299, amount_captured: 299, refunded: false,
      disputed: false, amount_refunded: 0, created: 1796910000},
  };
  for (const [key, value] of Object.entries(change)) Object.assign(fixtures[key], value);
  const event = {id: 'evt_Fixture', livemode: true, type: 'checkout.session.completed',
    created: 1796910001, data: {object: structuredClone(fixtures.session)}};
  let chargeReads = 0;
  const provider = {
    webhooks: {constructEventAsync: async () => event},
    accounts: {retrieve: async () => ({id: 'acct_1Ujciy6Y3OnFo1tH'})},
    checkout: {sessions: {
      retrieve: async () => {trace.push('read_session'); return structuredClone(fixtures.session);},
      listLineItems: async () => ({has_more: false, data: [structuredClone(fixtures.line)]}),
    }},
    prices: {retrieve: async () => structuredClone(fixtures.price)},
    paymentIntents: {retrieve: async () => {trace.push('read_intent'); return structuredClone(fixtures.intent);}},
    charges: {retrieve: async () => {
      trace.push('read_charge');
      chargeReads++;
      return structuredClone({...fixtures.charge, ...(chargeReads > 1 && laterCharge || {})});
    }},
  };
  function FakeStripe() {return provider;}
  FakeStripe.createSubtleCryptoProvider = () => ({});
  const env = {GENERAL_STRIPE_LIVE_WEBHOOK_SECRET: 'whsec_offline_fixture',
    GENERAL_STRIPE_LIVE_SECRET_KEY: 'sk_live_offline_fixture',
    GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED: 'true',
    SUPABASE_SECRET_KEYS: '{"default":"sb_secret_offline_fixture"}'};
  let handler;
  const context = vm.createContext({
    console: {error() {}}, URL, Request, Response, Headers, TextDecoder, TextEncoder, Uint8Array, structuredClone,
    Deno: {env: {get: key => env[key]}, serve: fn => {handler = fn;}},
    fetch: async url => {
      const name = url.split('/').pop();
      assert.equal(url, 'https://trfnodkchvztuomvvtkm.supabase.co/rest/v1/rpc/' + name);
      trace.push(name);
      if (name === 'vq_live_public_launch_status_v1') return Response.json({ok: true, operator_launch_authorized: true, fulfillment_authorized: true, live_e2e_verified: false, ...authorization});
      if (name === 'vq_live_pending_order_lookup_v1') return Response.json({ok: true,
        adult_access: false, plan_id: 'general_pass_3d', price_id: PRICE, user_id: USER,
        checkout_id: fixtures.session.id});
      if(name==='vq_live_promotion_lookup_v1')return Response.json(promotion?{ok:true,user_id:USER,
       customer_id:'cus_Fixture',checkout_id:fixtures.session.id,plan_id:'general_pass_3d',price_id:PRICE,selection:promotion}:{ok:false});
      if (name === STAGE) return Response.json('period_staged_no_access');
      if (name === FULFILL) return Response.json({ok: true, fulfilled: true, adult_access: false});
      throw Error('Unexpected offline RPC: ' + name);
    },
  });
  const stripe = new vm.SyntheticModule(['default'], function () {
    this.setExport('default', FakeStripe);
  }, {context});
  const modules = new Map();
  async function load(file) {
    if (modules.has(file)) return modules.get(file);
    assert.ok((file.startsWith(ROOT + '/')||file===resolve(ROOT,'../general-live-checkout/promotion.ts')), 'Only local webhook modules may load');
    const source = stripTypeScriptTypes(readFileSync(file, 'utf8'), {mode: 'strip'});
    const mod = new vm.SourceTextModule(source, {context, identifier: file});
    modules.set(file, mod);
    await mod.link((spec, parent) => {
      if (spec === 'npm:stripe@22.0.0') return stripe;
      assert.ok((spec.startsWith('./')||spec==='../general-live-checkout/promotion.ts'), 'Unexpected module dependency: ' + spec);
      return load(resolve(dirname(parent.identifier), spec));
    });
    return mod;
  }
  const main = await load(resolve(ROOT, 'index.ts'));
  await main.evaluate();
  assert.equal(typeof handler, 'function');
  const response = await handler(new Request('https://offline.invalid', {method: 'POST',
    headers: {'stripe-signature': 'offline-fixture'}, body: 'offline signed fixture'}));
  return {status: response.status, message: await response.text(), trace};
}

async function run() {
  const valid = {
    'AU inclusive gross subtotal': {},
    'AU inclusive net subtotal': {session: {amount_subtotal: 272}, line: {amount_subtotal: 272}},
    'foreign zero tax inside fixed gross': {
      session: {total_details: {amount_tax: 0, amount_discount: 0, amount_shipping: 0}}, line: {amount_tax: 0}},
  };
  const badPayment = {
    'fully refunded': {charge: {refunded: true, amount_refunded: 299}},
    'partly refunded': {charge: {refunded: false, amount_refunded: 1}},
    'disputed': {charge: {disputed: true}},
    'missing refunded flag': {charge: {refunded: undefined}},
    'missing disputed flag': {charge: {disputed: undefined}},
    'missing refund amount': {charge: {amount_refunded: undefined}},
    'wrong Charge customer': {charge: {customer: 'cus_Other'}},
    'wrong PaymentIntent customer': {intent: {customer: 'cus_Other'}},
    'wrong Charge PaymentIntent': {charge: {payment_intent: 'pi_Other'}},
    'uncaptured': {charge: {captured: false}},
    'unsuccessful intent': {intent: {status: 'processing'}},
    'fractional capture': {charge: {amount_captured: 299.5}},
    'negative received amount': {intent: {amount_received: -299}},
  };
  const badTax = {
    'legacy no automatic tax': {session: {automatic_tax: {enabled: false, status: null}}},
    'tax location incomplete': {session: {automatic_tax: {enabled: true, status: 'requires_location_inputs'}}},
    'gross inflated': {session: {amount_total: 326}},
    'exclusive catalog price': {price: {tax_behavior: 'exclusive'}},
    'discount': {session: {total_details: {amount_tax: 27, amount_discount: 1, amount_shipping: 0}}},
    'shipping': {session: {total_details: {amount_tax: 27, amount_discount: 0, amount_shipping: 1}}},
    'fractional tax': {session: {total_details: {amount_tax: 27.5, amount_discount: 0, amount_shipping: 0}}, line: {amount_tax: 27.5}},
    'negative tax': {session: {total_details: {amount_tax: -1, amount_discount: 0, amount_shipping: 0}}, line: {amount_tax: -1}},
  };
  let count = 0;
  for (const [name, change] of Object.entries(valid)) {
    const result = await scenario(change);
    assert.equal(result.status, 200, name + ': ' + JSON.stringify(result));
    assert.ok(result.trace.indexOf('read_charge') < result.trace.indexOf(STAGE), name);
    assert.ok(result.trace.lastIndexOf('read_charge') > result.trace.indexOf(STAGE), name);
    assert.ok(result.trace.lastIndexOf('read_charge') < result.trace.indexOf(FULFILL), name);
    assert.equal(result.trace.filter(x => x === FULFILL).length, 1, name);
    count++;
  }
  for (const [name, change] of Object.entries(badPayment)) {
    const result = await scenario(change);
    assert.equal(result.status, 503, name + ': ' + JSON.stringify(result));
    assert.ok(result.trace.includes('read_intent'), name);
    assert.ok(!result.trace.includes(STAGE) && !result.trace.includes(FULFILL), name);
    count++;
  }
  for (const [name, change] of Object.entries(badTax)) {
    const result = await scenario(change);
    assert.equal(result.status, 503, name + ': ' + JSON.stringify(result));
    assert.ok(!result.trace.some(x => x.startsWith('vq_')), name + ': no RPC before tax validation');
    count++;
  }
  for (const later of [{refunded: true, amount_refunded: 299}, {disputed: true}]) {
    const result = await scenario({}, later);
    assert.equal(result.status, 503, 'Provider reversal after staging: ' + JSON.stringify(result));
    assert.ok(result.trace.includes(STAGE) && !result.trace.includes(FULFILL));
    count++;
  }
  for (const authorization of [{operator_launch_authorized: false}, {fulfillment_authorized: false}]) {
    const result = await scenario({}, null, authorization);
    assert.equal(result.status, 503);
    assert.ok(!result.trace.includes(STAGE) && !result.trace.includes(FULFILL));
    count++;
  }
  const promotion={version:1,promotion_id:'promo_Fixture',coupon_id:'fixture_coupon',code_fingerprint:'a'.repeat(64),gross:299,kind:'amount',value:100,duration:'once',duration_months:null};
  const discounted={
   session:{amount_total:199,discounts:[{promotion_code:'promo_Fixture',coupon:null}],allow_promotion_codes:false,total_details:{amount_tax:18,amount_discount:100,amount_shipping:0}},
   line:{amount_total:199,amount_discount:100,amount_tax:18},
   intent:{amount:199,amount_received:199},charge:{amount:199,amount_captured:199}
  };
  const promoted=await scenario(discounted,null,{},promotion);
  assert.equal(promoted.status,200,JSON.stringify(promoted));assert.ok(promoted.trace.includes(FULFILL));count++;
  for(const [label,change,later,selection] of [
   ['unbound discount',discounted,null,null],
   ['wrong promotion',discounted,null,{...promotion,promotion_id:'promo_Other'}],
   ['wrong coupon amount',discounted,null,{...promotion,value:101}],
   ['unsettled discounted intent',{...discounted,intent:{amount:199,amount_received:198}},null,promotion],
   ['discounted partial refund',discounted,{amount_refunded:1},promotion],
   ['discounted dispute',discounted,{disputed:true},promotion],
   ['tax mismatch',{...discounted,line:{...discounted.line,amount_tax:17}},null,promotion],
  ]){
   const result=await scenario(change,later,{},selection);assert.equal(result.status,503,label+JSON.stringify(result));
   assert.ok(!result.trace.includes(FULFILL),label);count++;
  }
  console.log('PASS ' + count + ' actual webhook handler scenarios (offline provider/RPC fixtures only)');
}
run().catch(error => {console.error(error); process.exitCode = 1;});
