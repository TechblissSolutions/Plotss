import { describe, expect, it } from 'vitest';
import { compatibleLandCriteria, emptyLandCriteria, formatLandMoney, landAreaM2, landBaseRupees, landCosts, landFit, landQuestions,
  readIndustrialLand, type IndustrialLand } from '../src/lib/industrial-land';
import { normalizeSearch } from '../src/lib/search-query';

const sale: IndustrialLand = {
  offered: { value: '2400', unit: 'sqm' },
  price: { basis: 'per_unit', unit: 'sqm', amount: '20000' },
  layout: 'Single contiguous parcel', frontage: { value: '36', unit: 'm' },
  adjoining: { value: '12', unit: 'm' }, approach: { value: '7.5', unit: 'm' },
  power: { value: '200', unit: 'kW' }, powerStatus: 'Sanctioned, connection pending',
  currentUse: 'Industrial use reported', activity: 'Fabrication',
  upfront: { status: 'stated', amount: '600000', payer: 'buyer' },
};
const lease: IndustrialLand = {
  offered: { value: '1000', unit: 'sqyd' }, price: { basis: 'total', amount: '1200000', period: 'year' },
  recurring: { status: 'stated', amount: '10000', payer: 'buyer', period: 'month' },
  deposit: { status: 'stated', amount: '300000', payer: 'buyer' },
  premium: { status: 'stated', amount: '50000', payer: 'buyer' },
};

describe('industrial land decision and validation', () => {
  it('matches the stated Ghaziabad figures and explains each shortfall', () => {
    expect(readIndustrialLand(sale, 'sale')).toEqual(sale);
    expect(Number(landBaseRupees(sale))).toBe(48000000);
    expect(formatLandMoney(landCosts(sale, 'sale').knownUpfront)).toBe('₹4,86,00,000');
    expect(landFit(sale, 'sale', { ...emptyLandCriteria, area: '2000', frontage: '40', approach: '9', power: '250', budget: '48500000' })).toEqual([
      'Contiguous area meets the threshold by 400 m² (2,400 m² reported)',
      'Frontage is 4 m short (36 m reported)', 'Narrowest approach is 1.5 m short (7.5 m reported)',
      'Power needs confirmation. Reported 200 kW, required 250 kVA. Units differ.',
      '₹1,00,000 over budget in known charges (₹4,86,00,000 known)',
    ]);
    expect(landQuestions(sale, 'sale')).toContain('Can you share the evidence relevant to my proposed activity and any restrictions?');
    expect(landFit(sale, 'sale', { ...emptyLandCriteria, budget: '50000000' })[0]).toContain('Budget needs confirmation');
  });

  it('keeps annual rent, monthly expenses, premium and refundable deposit separate', () => {
    expect(readIndustrialLand(lease, 'lease')).toEqual(lease);
    expect(landAreaM2(lease.offered)).toBe(836.12736);
    expect(landAreaM2({ value: '9000', unit: 'sqft' })).toBe(836.12736);
    expect(landAreaM2({ value: '1', unit: 'acre' })).toBe(4046.8564224);
    expect(landAreaM2({ value: '1', unit: 'hectare' })).toBe(10000);
    const costs = landCosts(lease, 'lease');
    expect(formatLandMoney(costs.asking)).toBe('₹12,00,000');
    expect(formatLandMoney(costs.base)).toBe('₹1,00,000');
    expect(formatLandMoney(costs.knownMonthly)).toBe('₹1,10,000');
    expect(formatLandMoney(costs.knownUpfront)).toBe('₹50,000');
    expect(formatLandMoney(costs.lines.find((line) => line.name === 'Refundable deposit')!.amount!)).toBe('₹3,00,000');
    expect(landFit(lease, 'lease', { ...emptyLandCriteria, budget: '48500000' })).toEqual(['Budget basis differs from this offer']);
  });

  it('does not aggregate separated parcels or assume a bigha equivalent', () => {
    const separate = { ...sale, shape: 'Irregular', layout: 'Separate parcels', largest: { value: '1600', unit: 'sqm' } } as const;
    expect(readIndustrialLand(separate, 'sale')).toEqual(separate);
    expect(landFit(separate, 'sale', { ...emptyLandCriteria, area: '2000' })).toEqual(['Contiguous area is 400 m² short (1,600 m² reported)']);
    expect(landFit({ ...separate, largest: undefined }, 'sale', { ...emptyLandCriteria, area: '2000' })).toEqual(['Contiguous area needs confirmation']);
    const offered = { value: '7.125', unit: 'local', localLabel: 'bigha' } as const;
    const local = { offered, price: { basis: 'total', amount: '25000000' } } as const;
    expect(readIndustrialLand(local, 'sale')).toEqual(local);
    expect(landAreaM2(offered)).toBeNull();
    expect(landFit(local, 'sale', { ...emptyLandCriteria, area: '2000' })).toEqual(['Contiguous area needs confirmation']);
    expect(readIndustrialLand({ ...sale, largest: { value: '1600', unit: 'sqm' } }, 'sale')).toBeNull();
    expect(readIndustrialLand({ ...local, price: sale.price }, 'sale')).toBeNull();
    expect(readIndustrialLand({ ...sale, frontage: { value: '0', unit: 'm' } }, 'sale')).toBeNull();
    expect(readIndustrialLand({ ...sale, preciseSurveyNumber: 'private reference' }, 'sale')).toBeNull();
  });

  it('distinguishes explicit zero, included, unknown payer and optional facts', () => {
    const minimal: IndustrialLand = { offered: { value: '9.123456', unit: 'acre' }, price: { basis: 'per_unit', unit: 'acre', amount: '1.23' } };
    expect(landBaseRupees(minimal)).toBe('11.22185088');
    expect(readIndustrialLand(minimal, 'sale')).toEqual(minimal);
    const costs = landCosts({ ...minimal, upfront: { status: 'stated', amount: '0' },
      brokerage: { status: 'included' }, deposit: { status: 'stated', amount: '300000', payer: 'shared' } }, 'sale');
    expect(costs.lines.map((line) => line.amount === null)).toEqual([false, true, false, true]);
    expect(landFit({ ...sale, powerStatus: 'Planned' }, 'sale', { ...emptyLandCriteria, power: '250', powerUnit: 'kW' })).toEqual(['Sanctioned power needs confirmation']);
  });

  it('normalizes shareable land filters and suppresses them for warehouses', () => {
    expect(normalizeSearch({ category: 'Industrial', landOnly: '1', minPlotSqm: '2400', minApproach: '7.5', minFrontage: '36', landTenure: 'Freehold', page: '2' })).toMatchObject({
      landOnly: true, minPlotSqm: 2400, minApproach: 7.5, minFrontage: 36, landTenure: 'Freehold', page: 2,
    });
    expect(normalizeSearch({ category: 'Warehousing', minApproach: '7.5' })).not.toHaveProperty('minApproach');
    expect(normalizeSearch({ minApproach: '-1', landTenure: 'verified' })).toMatchObject({ minApproach: undefined, landTenure: undefined });
  });

  it('reuses eligible saved inputs only on explicit request and converts their cadence', () => {
    const saved = { city: 'Ghaziabad', category: 'Industrial', transaction: 'lease', period: 'year',
      maxBudgetCr: 0.12, minAreaSqft: 9000 } as const;
    expect(compatibleLandCriteria(saved, 'lease', 'Ghaziabad', emptyLandCriteria)).toMatchObject({
      area: '836.12736', budget: '100000.00', budgetBasis: 'monthly',
    });
    expect(compatibleLandCriteria(saved, 'sale', 'Ghaziabad', emptyLandCriteria)).toBeNull();
    expect(compatibleLandCriteria(saved, 'lease', 'Noida', emptyLandCriteria)).toBeNull();
  });
});
