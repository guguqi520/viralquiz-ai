'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { policy, currencyMetadata, parseMinorUnits, selectPricePoint } = require('../mobile/storefront-pricing.cjs');

// All catalog entries below are synthetic unit-test fixtures, not Apple quotes.
const point = (id, amountMinorUnits, storefront = 'AUS', currency = 'AUD') =>
  ({ id, amountMinorUnits, storefront, currency });
const choose = (targetMinorUnits, pricePoints, extra = {}) =>
  selectPricePoint({ storefront: 'AUS', currency: 'AUD', targetMinorUnits, pricePoints, ...extra });

test('AUD proposals retain the pass/month/year meanings and stay pending', () => {
  assert.equal(policy.baseStorefront, 'AUS');
  assert.equal(policy.baseCurrency, 'AUD');
  assert.equal(policy.baseProducts.three_day.amountMinorUnits, 299);
  assert.equal(policy.baseProducts.three_day.type, 'NON_RENEWING_SUBSCRIPTION');
  assert.equal(policy.baseProducts.three_day.accessDurationHours, 72);
  assert.equal(policy.baseProducts.monthly.amountMinorUnits, 999);
  assert.equal(policy.baseProducts.annual.amountMinorUnits, 7999);
  assert.equal(policy.autoRenewableSubscriptionMaintenance.automaticFxTaxRetailAdjustments, false);
  assert.equal(policy.display.priceAuthority, 'StoreKit.Product.displayPrice');
  assert.equal(policy.status, 'PROPOSAL_PENDING_APPLE_ACCOUNT');
  assert.equal(Object.isFrozen(policy.currencies.AUD), true);
});

test('decimal price strings use exact minor units; JPY never means cents', () => {
  assert.equal(parseMinorUnits('AUD', '2.99'), 299);
  assert.equal(parseMinorUnits('EUR', '9.9'), 990);
  assert.equal(parseMinorUnits('CAD', '79'), 7900);
  assert.equal(parseMinorUnits('JPY', '800'), 800);
  assert.equal(currencyMetadata('JPY').minorUnitDigits, 0);
  for (const value of ['800.00', '800.5', '¥800', '8e2']) {
    assert.throws(() => parseMinorUnits('JPY', value), /decimal string/);
  }
  for (const value of ['9.999', '9,99', '$9.99', ' 9.99', 9.99]) {
    assert.throws(() => parseMinorUnits('AUD', value), /decimal string/);
  }
  assert.throws(() => parseMinorUnits('AUD', '900719925474099.99'), /safe integer/);
});

test('a nearby charm price comes from the catalog rather than rounded target text', () => {
  const catalog = [point('raw-target', 998), point('actual-999', 999), point('actual-1099', 1099)];
  const before = structuredClone(catalog);
  const result = choose(998, catalog);
  assert.equal(result.pricePointId, 'actual-999');
  assert.equal(result.amountMinorUnits, 999);
  assert.equal(result.deltaMinorUnits, 1);
  assert.equal(result.reason, 'nearby_charm_point');
  assert.deepEqual(catalog, before);
  assert.equal(Object.isFrozen(result), true);
});

test('equidistant charm brackets choose the lower price independent of input order', () => {
  const lower = point('lower', 999), upper = point('upper', 1099);
  assert.equal(choose(1049, [upper, lower]).pricePointId, 'lower');
  assert.equal(choose(1049, [lower, upper]).pricePointId, 'lower');
  assert.equal(choose(1050, [lower, upper]).pricePointId, 'upper');
});

test('nearest non-charm fallback also resolves equal brackets downward', () => {
  const result = choose(1000, [point('above', 1003), point('below', 997)]);
  assert.equal(result.pricePointId, 'below');
  assert.equal(result.reason, 'nearest_supplied_point');
});

test('charm tolerance is inclusive and never selects a far-away nice ending', () => {
  assert.equal(choose(1000, [point('raw', 1001), point('five-percent', 950)]).pricePointId, 'raw');
  assert.equal(choose(2000, [point('raw', 2001), point('at-boundary', 1900)]).pricePointId, 'at-boundary');
  const result = choose(2001, [point('raw', 2002), point('outside', 1900)]);
  assert.equal(result.pricePointId, 'raw');
  assert.equal(result.reason, 'nearest_supplied_point');
});

test('a catalog without the tempting rounded point cannot invent it', () => {
  const result = choose(999, [point('only-real-point', 997)]);
  assert.equal(result.pricePointId, 'only-real-point');
  assert.equal(result.amountMinorUnits, 997);
  assert.equal(result.status, 'PROPOSAL_PENDING_APPLE_ACCOUNT');
});

test('JPY chooses supplied whole-yen points and rejects fractional point amounts', () => {
  const result = selectPricePoint({ storefront: 'JPN', currency: 'JPY', targetMinorUnits: 790,
    pricePoints: [point('JPY-780', 780, 'JPN', 'JPY'), point('JPY-800', 800, 'JPN', 'JPY')] });
  assert.equal(result.amountMinorUnits, 800);
  assert.equal(result.minorUnitDigits, 0);
  assert.throws(() => selectPricePoint({ storefront: 'JPN', currency: 'JPY', targetMinorUnits: 790,
    pricePoints: [point('fraction', 790.5, 'JPN', 'JPY')] }), /positive safe integer/);
});

test('explicit override accepts an existing point ID, even outside charm tolerance', () => {
  const catalog = [point('normal', 999), point('reviewed-override', 1507)];
  assert.equal(choose(1000, catalog, { overridePricePointId: 'reviewed-override' }).amountMinorUnits, 1507);
  assert.throws(() => choose(1000, catalog, { overridePricePointId: 'invented' }), /absent/);
  assert.throws(() => choose(1000, catalog, { overridePricePointId: 1507 }), /price-point ID/);
});

test('empty, unsupported, mixed-territory, malformed, and duplicate catalogs fail', () => {
  assert.throws(() => choose(999, []), /nonempty/);
  assert.throws(() => choose(999, [point('x', 999)], { currency: 'CNY' }), /Unsupported currency/);
  assert.throws(() => choose(999, [point('wrong-currency', 999, 'AUS', 'USD')]), /storefront and currency/);
  assert.throws(() => choose(999, [point('wrong-storefront', 999, 'NZL')]), /storefront and currency/);
  assert.throws(() => choose(999, [point('same', 999), point('same', 1099)]), /Duplicate/);
  assert.throws(() => choose(999, [point('', 999)]), /actual App Store Connect ID/);
  for (const amount of [0, -1, 9.99, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => choose(amount, [point('x', 999)]), /positive safe integer/);
  }
});

test('duplicate amounts with distinct IDs have deterministic selection', () => {
  assert.equal(choose(999, [point('b', 999), point('a', 999)]).pricePointId, 'a');
});
