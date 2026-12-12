'use strict';

// Offline proposal helper. It never requests prices, publishes a change, or
// supplies checkout text. Input points must come from the intended product's
// current App Store Connect catalog; this module cannot authenticate that source.
const policy = require('./storefront-pricing-policy.json');

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
freeze(policy);

function currencyMetadata(currency) {
  if (typeof currency !== 'string' || !Object.hasOwn(policy.currencies, currency)) {
    throw new RangeError('Unsupported currency; review a currency policy before selecting prices.');
  }
  return policy.currencies[currency];
}

function requirePositiveMinorUnits(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${label} must be a positive safe integer in currency minor units.`);
  }
}

// Parse Apple's decimal customerPrice string without floating-point rounding.
// JPY deliberately accepts whole-unit strings only; it has no fractional unit.
function parseMinorUnits(currency, customerPrice) {
  const { minorUnitDigits } = currencyMetadata(currency);
  const pattern = minorUnitDigits === 0
    ? /^(0|[1-9]\d*)$/
    : /^(0|[1-9]\d*)(?:\.(\d{1,2}))?$/;
  if (typeof customerPrice !== 'string' || !pattern.test(customerPrice)) {
    throw new TypeError('customerPrice must be an unformatted decimal string with supported precision.');
  }
  const [whole, fraction = ''] = customerPrice.split('.');
  const scale = 10n ** BigInt(minorUnitDigits);
  const amount = BigInt(whole) * scale + BigInt(fraction.padEnd(minorUnitDigits, '0') || '0');
  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('customerPrice exceeds safe integer minor units.');
  }
  return Number(amount);
}

function isCharmAmount(amount, metadata) {
  if (metadata.preferredMultipleMinorUnits) {
    return amount % metadata.preferredMultipleMinorUnits === 0;
  }
  return metadata.preferredMinorEndings.includes(amount % (10 ** metadata.minorUnitDigits));
}

function selectPricePoint(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('Price-point selection options are required.');
  }
  const { storefront, currency, targetMinorUnits, pricePoints, overridePricePointId } = options;
  const metadata = currencyMetadata(currency);
  if (typeof storefront !== 'string' || !/^[A-Z]{3}$/.test(storefront)) {
    throw new TypeError('storefront must be an App Store Connect three-letter territory code.');
  }
  requirePositiveMinorUnits(targetMinorUnits, 'targetMinorUnits');
  if (!Array.isArray(pricePoints) || pricePoints.length === 0) {
    throw new RangeError('A nonempty App Store Connect price-point catalog is required.');
  }
  const seenIds = new Set();
  const points = pricePoints.map(point => {
    if (!point || typeof point !== 'object' || Array.isArray(point)
        || typeof point.id !== 'string' || !point.id.trim()) {
      throw new TypeError('Each price point requires its actual App Store Connect ID.');
    }
    if (seenIds.has(point.id)) throw new TypeError('Duplicate price-point IDs are not allowed.');
    seenIds.add(point.id);
    if (point.storefront !== storefront || point.currency !== currency) {
      throw new TypeError('Every price point must match the requested storefront and currency.');
    }
    requirePositiveMinorUnits(point.amountMinorUnits, 'price-point amountMinorUnits');
    return { id: point.id, amountMinorUnits: point.amountMinorUnits };
  });

  let selected;
  let reason;
  if (overridePricePointId !== undefined) {
    if (typeof overridePricePointId !== 'string' || !overridePricePointId.trim()) {
      throw new TypeError('An override must be a price-point ID from the supplied catalog.');
    }
    selected = points.find(point => point.id === overridePricePointId);
    if (!selected) throw new RangeError('Override price-point ID is absent from the supplied catalog.');
    reason = 'explicit_approved_id';
  } else {
    const tolerance = BigInt(policy.selection.maxCharmAdjustmentBasisPoints);
    const nearbyCharmPoints = points.filter(point => isCharmAmount(point.amountMinorUnits, metadata)
      && BigInt(Math.abs(point.amountMinorUnits - targetMinorUnits)) * 10000n
        <= BigInt(targetMinorUnits) * tolerance);
    const candidates = nearbyCharmPoints.length ? nearbyCharmPoints : points;
    // No rounding or synthetic tiers: even a fallback must be a supplied point.
    selected = candidates.slice().sort((a, b) => {
      const distance = Math.abs(a.amountMinorUnits - targetMinorUnits)
        - Math.abs(b.amountMinorUnits - targetMinorUnits);
      return distance || a.amountMinorUnits - b.amountMinorUnits
        || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    })[0];
    reason = nearbyCharmPoints.length ? 'nearby_charm_point' : 'nearest_supplied_point';
  }

  return Object.freeze({
    status: policy.status,
    storefront,
    currency,
    minorUnitDigits: metadata.minorUnitDigits,
    pricePointId: selected.id,
    amountMinorUnits: selected.amountMinorUnits,
    targetMinorUnits,
    deltaMinorUnits: selected.amountMinorUnits - targetMinorUnits,
    reason
  });
}

module.exports = Object.freeze({ policy, currencyMetadata, parseMinorUnits, selectPricePoint });
