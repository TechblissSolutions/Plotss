export const locales = {
  'en-IN': { dir: 'ltr', region: 'IN' },
  'hi-IN': { dir: 'ltr', region: 'IN' },
  'en-AE': { dir: 'ltr', region: 'AE' },
  'ar-AE': { dir: 'rtl', region: 'AE' },
  'en-US': { dir: 'ltr', region: 'US' },
} as const;

export type Locale = keyof typeof locales;
export type Currency = 'INR' | 'AED' | 'USD';
export type Region = 'IN' | 'AE' | 'US';
export type AreaUnit = 'sqft' | 'sqm' | 'acre' | 'hectare' | 'sqyd' | 'local';
export type Deal = 'sale' | 'rent' | 'lease';
export type PricePeriod = 'month' | 'year';

export const regions = {
  IN: { locale: 'en-IN', currency: 'INR', timeZone: 'Asia/Kolkata', areaUnit: 'sqft', marketplace: 'existing' },
  AE: { locale: 'en-AE', currency: 'AED', timeZone: 'Asia/Dubai', areaUnit: 'sqm', marketplace: 'preview' },
  US: { locale: 'en-US', currency: 'USD', timeZone: 'America/New_York', areaUnit: 'sqft', marketplace: 'preview' },
} as const satisfies Record<Region, { locale: Locale; currency: Currency; timeZone: string; areaUnit: AreaUnit; marketplace: 'existing' | 'preview' }>;

export type Money = Readonly<{ minor: bigint; currency: Currency }>;
export type AskingPrice = Readonly<{ amount: Money; period: PricePeriod | null; perArea: AreaUnit | null }>;

export function regionFor(value: string) {
  return Object.hasOwn(regions, value) ? regions[value as Region] : undefined;
}

export function compareMoney(first: Money, second: Money): number | null {
  if (first.currency !== second.currency) return null;
  return first.minor === second.minor ? 0 : first.minor < second.minor ? -1 : 1;
}

export function formatMoney({ minor, currency }: Money, locale: Locale): string {
  const scale = BigInt(100);
  const zero = BigInt(0);
  const units = minor / scale;
  const remainder = minor < zero ? -(minor % scale) : minor % scale;
  const integer = units === zero && minor < zero ? -0 : units;
  const numberLocale = locale === 'ar-AE' ? 'ar-AE-u-nu-arab' : locale;
  const fraction = new Intl.NumberFormat(numberLocale, { minimumIntegerDigits: 2, useGrouping: false }).format(remainder);
  return new Intl.NumberFormat(numberLocale, { style: 'currency', currency, currencyDisplay: 'code' })
    .formatToParts(integer).map(part => part.type === 'fraction' ? fraction : part.value).join('');
}

export function formatLocalDate(date: Date, region: Region, locale: Locale = regions[region].locale, timeZone: string = regions[region].timeZone) {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(date);
}

export function measuredValue<T extends string>(fact: { value: number; unit: T } | undefined, units: readonly T[]): number | undefined {
  return fact && units.includes(fact.unit) && Number.isFinite(fact.value) && fact.value >= 0 ? fact.value : undefined;
}
