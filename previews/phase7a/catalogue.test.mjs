import test from 'node:test';
import assert from 'node:assert/strict';
import { capability, categories, compatibleValue, findOffers, readSearch, selectFields } from './catalogue.mjs';

const query = (text) => readSearch(new URLSearchParams(text));

test('public warehouse rent search uses canonical fields and live-review seed slugs', () => {
  const rows = findOffers(query('category=Warehousing&city=Ghaziabad&type=rent'));
  assert.deepEqual(rows.map(({ slug }) => slug), ['phase6-review-1', 'phase6-review-2']);
  assert.equal(rows[1].photo, false);
});

test('empty result is distinct from unsupported criteria', () => {
  assert.equal(query('category=Warehousing&city=Noida&type=lease').valid, true);
  assert.deepEqual(findOffers(query('category=Warehousing&city=Noida&type=lease')), []);
  for (const value of ['office', 'apartment', 'Commercial', 'Residential', 'unknown']) {
    const filter = query(`category=${value}`);
    assert.equal(filter.valid, false);
    assert.deepEqual(findOffers(filter), []);
  }
});

test('private office and apartment have different applicable fields', () => {
  const values = { city: 'Noida', type: 'lease', minUsable: 2100, docks: 2, carpetSqm: 150, fitOut: 'shell', bedrooms: 0, furnishing: 'unfurnished' };
  assert.deepEqual(selectFields('office', values, true), { city: 'Noida', type: 'lease', carpetSqm: 150, fitOut: 'shell' });
  assert.deepEqual(selectFields('apartment', values, true), { city: 'Noida', type: 'lease', bedrooms: 0, furnishing: 'unfurnished' });
  assert.deepEqual(selectFields('Industrial', values), { city: 'Noida', type: 'lease' });
  assert.deepEqual(selectFields('Warehousing', values), { city: 'Noida', type: 'lease', minUsable: 2100, docks: 2 });
  assert.deepEqual(selectFields('unknown', values, true), {});
  assert.equal(capability('office'), undefined);
  assert.deepEqual(categories.map(([key]) => key), ['Warehousing', 'Industrial']);
});

test('known zero, missing and incompatible units retain distinct meanings', () => {
  assert.equal(compatibleValue({ value: 0, unit: 'm' }, 'm'), 0);
  assert.equal(compatibleValue(undefined, 'm'), undefined);
  assert.equal(compatibleValue({ value: 9, unit: 'ft' }, 'm'), undefined);
});

test('sale alias is canonical and filters stay scoped to supported cities and deals', () => {
  assert.equal(query('type=buy').type, 'sale');
  assert.equal(findOffers(query('category=Industrial&type=sale'))[0].area, '2,400 m²');
  assert.equal(query('city=Dubai').valid, false);
  assert.equal(query('type=auction').valid, false);
});
