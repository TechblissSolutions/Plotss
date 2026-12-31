// @ts-check

const options = Object.freeze({
  Warehousing: { label: 'Warehouse', fields: ['city', 'type', 'minUsable', 'docks'], public: true },
  Industrial: { label: 'Industrial land', fields: ['city', 'type', 'minPlotSqm', 'minApproach'], public: true },
  office: { label: 'Office', fields: ['city', 'type', 'carpetSqm', 'fitOut'], public: false },
  apartment: { label: 'Apartment', fields: ['city', 'type', 'bedrooms', 'furnishing'], public: false },
});

export const categories = Object.entries(options).filter(([, entry]) => entry.public);
export const cities = ['Noida', 'Ghaziabad', 'New Delhi'];
export const deals = Object.freeze({ sale: 'Buy', rent: 'Rent', lease: 'Lease' });

/** @param {string} name @param {boolean} [privateReview] */
export function capability(name, privateReview = false) {
  const entry = Object.entries(options).find(([key]) => key === name)?.[1];
  return entry && (entry.public || privateReview) ? entry : undefined;
}

/** @param {string} name @param {Record<string, unknown>} values @param {boolean} [privateReview] */
export function selectFields(name, values, privateReview = false) {
  return Object.fromEntries((capability(name, privateReview)?.fields ?? [])
    .filter((field) => Object.hasOwn(values, field))
    .map((field) => [field, values[field]]));
}

/** @param {{value: number, unit: string} | undefined} fact @param {string} unit */
export function compatibleValue(fact, unit) {
  return fact?.unit === unit ? fact.value : undefined;
}

/** @param {URLSearchParams} params */
export function readSearch(params) {
  const category = params.get('category') ?? '';
  const city = params.get('city') ?? '';
  const rawType = params.get('type') ?? '';
  const type = rawType === 'buy' ? 'sale' : rawType;
  const valid = (!category || Boolean(capability(category))) && (!city || cities.includes(city)) && (!type || Object.hasOwn(deals, type));
  return { category, city, type, valid };
}

// Scoped fixture uses public GET field names and Phase 6 review titles.
export const offers = [
  { slug: 'phase6-review-1', title: 'Synthetic loading court', category: 'Warehousing', city: 'Ghaziabad', type: 'rent', area: '20,000 sq ft', photo: true },
  { slug: 'phase6-review-2', title: 'Synthetic freight warehouse', category: 'Warehousing', city: 'Ghaziabad', type: 'rent', area: '20,000 sq ft', photo: false },
  { slug: 'phase6-review-3', title: 'Synthetic industrial plot', category: 'Industrial', city: 'Ghaziabad', type: 'sale', area: '2,400 m²', photo: false },
];

/** @param {ReturnType<typeof readSearch>} filters */
export function findOffers(filters) {
  return filters.valid ? offers.filter((offer) =>
    (!filters.category || offer.category === filters.category) &&
    (!filters.city || offer.city === filters.city) &&
    (!filters.type || offer.type === filters.type)) : [];
}
