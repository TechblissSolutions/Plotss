import type { Deal } from './regions';

type Field = Readonly<{ label: string; units: readonly string[]; match: 'minimum' | 'same'; enquiry: string }>;
const fields = {
  area: { label: 'Offered area', units: ['sqft', 'sqm'], match: 'minimum', enquiry: 'What area is included in the asking price?' },
  usableArea: { label: 'Usable area', units: ['sqft', 'sqm'], match: 'minimum', enquiry: 'What is the clear working area?' },
  docks: { label: 'Loading docks', units: ['count'], match: 'minimum', enquiry: 'How many usable loading docks are available?' },
  approach: { label: 'Approach bottleneck', units: ['m', 'ft'], match: 'minimum', enquiry: 'What is the narrowest point on the approach?' },
  parcelArea: { label: 'Contiguous parcel area', units: ['sqm', 'sqft', 'acre', 'hectare', 'sqyd'], match: 'minimum', enquiry: 'How much contiguous land is available?' },
  carpetArea: { label: 'Carpet area', units: ['sqm', 'sqft'], match: 'minimum', enquiry: 'What is included in the carpet area?' },
  fitOut: { label: 'Fit-out', units: ['shell', 'fitted'], match: 'same', enquiry: 'What fit-out is included?' },
  bedrooms: { label: 'Bedrooms', units: ['count'], match: 'minimum', enquiry: 'How many bedrooms are included?' },
  furnishing: { label: 'Furnishing', units: ['unfurnished', 'partial', 'furnished'], match: 'same', enquiry: 'Which furnishings are included?' },
} as const satisfies Record<string, Field>;

export type Attribute = keyof typeof fields;
type PropertyDefinition = Readonly<{
  label: string;
  family: 'industrial' | 'commercial' | 'residential' | 'retail' | 'agricultural';
  legacyCategory?: 'Warehousing' | 'Industrial';
  legacySlug?: 'warehousing' | 'industrial';
  deals: readonly Deal[];
  fields: readonly Attribute[];
  publicMarket: boolean;
}>;
export const properties = {
  warehouse: { label: 'Warehouse', family: 'industrial', legacyCategory: 'Warehousing', legacySlug: 'warehousing', deals: ['rent', 'lease'], fields: ['area', 'usableArea', 'docks', 'approach'], publicMarket: true },
  'industrial-land': { label: 'Industrial land', family: 'industrial', legacyCategory: 'Industrial', legacySlug: 'industrial', deals: ['sale', 'lease'], fields: ['area', 'parcelArea', 'approach'], publicMarket: true },
  office: { label: 'Office', family: 'commercial', deals: ['sale', 'rent', 'lease'], fields: ['area', 'carpetArea', 'fitOut'], publicMarket: false },
  apartment: { label: 'Apartment', family: 'residential', deals: ['sale', 'rent'], fields: ['area', 'bedrooms', 'furnishing'], publicMarket: false },
  villa: { label: 'Villa', family: 'residential', deals: ['sale', 'rent'], fields: ['area', 'bedrooms', 'furnishing'], publicMarket: false },
  retail: { label: 'Retail', family: 'retail', deals: ['rent', 'lease'], fields: ['area', 'carpetArea', 'fitOut'], publicMarket: false },
  agricultural: { label: 'Agricultural land', family: 'agricultural', deals: ['sale', 'lease'], fields: ['area', 'parcelArea', 'approach'], publicMarket: false },
} as const satisfies Record<string, PropertyDefinition>;

export type Subtype = keyof typeof properties;
export type Criterion = { value: number | string; unit?: string };

export function propertyFor(value: string): PropertyDefinition | undefined {
  return Object.hasOwn(properties, value) ? properties[value as Subtype] : undefined;
}

export function fieldContract(subtype: string) {
  return (propertyFor(subtype)?.fields ?? []).map(field => ({ field, ...fields[field] }));
}

export function applicableCriteria(subtype: string, criteria: Partial<Record<Attribute, Criterion>>) {
  const selected: Partial<Record<Attribute, Criterion>> = {};
  for (const { field, units, match } of fieldContract(subtype)) {
    const item = criteria[field];
    if (!item) continue;
    if (match === 'same' && typeof item.value === 'string' && !item.unit && units.some(unit => unit === item.value)) selected[field] = item;
    if (match === 'minimum' && typeof item.value === 'number' && Number.isFinite(item.value) && item.value >= 0 &&
      units.some(unit => unit === item.unit) && (item.unit !== 'count' || Number.isSafeInteger(item.value))) selected[field] = item;
  }
  return selected;
}

export function criterionResult(field: Attribute, fact: Criterion | undefined, criterion: Criterion): 'meets' | 'outside' | 'unknown' {
  if (!fact || fact.unit !== criterion.unit) return 'unknown';
  if (fields[field].match === 'same') return fact.value === criterion.value ? 'meets' : 'outside';
  if (typeof fact.value !== 'number' || !Number.isFinite(fact.value) || typeof criterion.value !== 'number' || !Number.isFinite(criterion.value)) return 'unknown';
  return fact.value >= criterion.value ? 'meets' : 'outside';
}
