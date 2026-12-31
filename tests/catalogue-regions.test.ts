import { describe, expect, it } from 'vitest';
import { compareMoney, formatLocalDate, formatMoney, locales, measuredValue, regionFor } from '@/modules/catalogue/regions';
import { applicableCriteria, criterionResult, fieldContract, properties, propertyFor } from '@/modules/catalogue/taxonomy';

describe('regional and category contracts', () => {
  it('formats exact minor units, known zero and negative subunit amounts', () => {
    expect(formatMoney({ minor: BigInt('999999999999999999995'), currency: 'USD' }, 'en-US')).toContain('9,999,999,999,999,999,999.95');
    expect(formatMoney({ minor: BigInt(-1), currency: 'USD' }, 'en-US')).toContain('0.01');
    expect(formatMoney({ minor: BigInt(-1), currency: 'USD' }, 'en-US')).toContain('-');
    expect(formatMoney({ minor: BigInt(0), currency: 'AED' }, 'ar-AE')).toContain('٠٫٠٠');
    expect(compareMoney({ minor: BigInt(500), currency: 'AED' }, { minor: BigInt(500), currency: 'INR' })).toBeNull();
  });

  it('separates India and private UAE/US locales, time zones and bidirectional text', () => {
    const date = new Date('2026-12-26T20:00:00Z');
    expect(regionFor('IN')?.timeZone).toBe('Asia/Kolkata');
    expect(regionFor('AE')?.marketplace).toBe('preview');
    expect(regionFor('US')?.marketplace).toBe('preview');
    expect(regionFor('UK')).toBeUndefined();
    expect(locales['ar-AE'].dir).toBe('rtl');
    expect(formatLocalDate(date, 'US', 'en-US', 'America/Los_Angeles')).toContain('12:00');
    expect(formatLocalDate(date, 'AE', 'en-AE')).toMatch(/27/);
  });

  it('retains common fields, clears incompatible criteria and preserves legacy IDs', () => {
    const area = { value: 150, unit: 'sqm' };
    const input = { area, docks: { value: 4, unit: 'count' }, bedrooms: { value: 0, unit: 'count' }, furnishing: { value: 'partial' } };
    expect(applicableCriteria('apartment', input)).toEqual({ area, bedrooms: input.bedrooms, furnishing: input.furnishing });
    expect(applicableCriteria('warehouse', input)).toEqual({ area, docks: input.docks });
    expect(applicableCriteria('office', { carpetArea: area, fitOut: { value: 'fitted' }, docks: input.docks })).toEqual({ carpetArea: area, fitOut: { value: 'fitted' } });
    expect(applicableCriteria('unknown', input)).toEqual({});
    expect(properties['industrial-land'].legacySlug).toBe('industrial');
    expect(properties.warehouse.legacyCategory).toBe('Warehousing');
    expect(propertyFor('constructor')).toBeUndefined();
    expect(fieldContract('villa').map(row => row.field)).toContain('bedrooms');
  });

  it('distinguishes zero, absent and incomparable values', () => {
    expect(measuredValue({ value: 0, unit: 'count' }, ['count'])).toBe(0);
    expect(measuredValue(undefined, ['sqm'])).toBeUndefined();
    expect(criterionResult('area', { value: 100, unit: 'sqft' }, { value: 100, unit: 'sqm' })).toBe('unknown');
    expect(criterionResult('docks', { value: 0, unit: 'count' }, { value: 1, unit: 'count' })).toBe('outside');
    expect(applicableCriteria('warehouse', { docks: { value: 1.2, unit: 'count' } })).toEqual({});
  });
});
