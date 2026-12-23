import type { BillingPeriod, TransactionType } from "./marketplace";
import { warehouseVehicles } from "./warehouse";

export const landAreaUnits = { sqm: "m²", sqft: "sq ft", sqyd: "sq yd", acre: "acre", hectare: "hectare", local: "Local unit" } as const;
export type StandardAreaUnit = Exclude<keyof typeof landAreaUnits, "local">;
type StandardArea = { value: string; unit: StandardAreaUnit };
type OfferedArea = StandardArea | { value: string; unit: "local"; localLabel: string; equivalent?: StandardArea };
type Dimension = { value: string; unit: "m" | "ft" };
type Charge = { status: "none" | "included" } | {
  status: "stated"; amount: string; payer?: "buyer" | "lister" | "shared"; period?: BillingPeriod;
};

export const landChoices = {
  portion: ["Whole plot", "Portion of a plot"], layout: ["Single contiguous parcel", "Separate parcels"],
  shape: ["Rectangular", "Irregular", "Other"], corner: ["Corner plot", "Interior plot"],
  condition: ["Vacant", "Built up"], possession: ["Available", "Occupied", "Pending handover"],
  tenure: ["Freehold", "Leasehold", "Other"], offer: ["Purchase", "Transfer existing lease rights", "New lease", "Rent"],
  transfer: ["Reported allowed", "Pending confirmation", "Reported restricted", "Not applicable"],
  dues: ["Reported outstanding", "Reported settled", "Pending confirmation", "Not applicable"],
  powerStatus: ["Connected", "Sanctioned, connection pending", "Planned", "Reported unavailable"],
  drainage: ["Existing", "Planned", "Reported unavailable"],
  effluent: ["Existing", "Planned", "Reported unavailable", "Not applicable"],
  water: ["Existing connection", "On-site source", "Planned", "Reported unavailable"],
  accessSource: ["Lister measurement", "Site staff report", "Site plan"],
  useSource: ["Lister statement", "Record referenced by lister", "Site staff report"],
} as const;
export const landDocuments = ["Allotment record", "Title or lease instrument", "Site plan", "Land-use record",
  "Dues statement", "Transfer or activity correspondence"] as const;
export type LandDocument = (typeof landDocuments)[number];
type Statements = { [Key in keyof typeof landChoices]?: (typeof landChoices)[Key][number] };
export type IndustrialLand = Statements & {
  offered: OfferedArea;
  price: { amount: string; basis: "total" | "per_unit"; unit?: StandardAreaUnit; period?: BillingPeriod };
  district?: string; estate?: string; sector?: string; authority?: string;
  largest?: StandardArea; frontage?: Dimension; depth?: Dimension; approach?: Dimension;
  adjoining?: Dimension; plannedRoad?: Dimension; gate?: Dimension;
  surveyedOn?: string; accessDate?: string; useDate?: string; availableOn?: string; tenureExpiry?: string;
  vehicles?: (typeof warehouseVehicles)[number][];
  restrictions?: string; currentUse?: string; activity?: string; useRestrictions?: string; unresolvedCosts?: string;
  power?: { value: string; unit: "kW" | "kVA" };
  documents?: Partial<Record<LandDocument, "Reported available" | "Pending" | "Not applicable">>;
  upfront?: Charge; recurring?: Charge; brokerage?: Charge; deposit?: Charge; premium?: Charge;
};
export type LandDetail = { facts: IndustrialLand; reportedAt: string | null; availableUntil: string | null;
  documents: Partial<Record<LandDocument, "Evidence supplied" | "Reviewed by platform">> };

const decimalPattern = /^\d{1,9}(\.\d{1,6})?$/;
const amountPattern = /^\d{1,12}(\.\d{1,2})?$/;
const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const choice = (value: unknown, options: readonly string[]) => typeof value === "string" && options.includes(value);
const standard = Object.keys(landAreaUnits).filter((unit) => unit !== "local");
const fieldText = ["district", "estate", "sector", "authority", "restrictions", "currentUse", "activity", "useRestrictions", "unresolvedCosts"];
const dimensions = ["frontage", "depth", "approach", "adjoining", "plannedRoad", "gate"];
const dates = ["surveyedOn", "accessDate", "useDate", "availableOn", "tenureExpiry"];
const money = ["upfront", "recurring", "brokerage", "deposit", "premium"];
const validValue = (value: unknown, pattern: RegExp, zero = false): value is string =>
  typeof value === "string" && pattern.test(value) && (zero || Number(value) > 0);

function measured(value: unknown, units: readonly string[]) {
  return object(value) && Object.keys(value).length === 2 && validValue(value.value, decimalPattern) && choice(value.unit, units);
}

function date(value: unknown, future: boolean) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const instant = new Date(value + "T00:00:00Z");
  return Number.isFinite(instant.valueOf()) && instant.toISOString().slice(0, 10) === value &&
    (future || value <= new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10));
}

function charge(value: unknown, recurring: boolean) {
  if (!object(value)) return false;
  if (value.status === "none" || value.status === "included") return Object.keys(value).length === 1;
  return value.status === "stated" && validValue(value.amount, amountPattern, true) &&
    (value.payer === undefined || choice(value.payer, ["buyer", "lister", "shared"])) &&
    (value.period === undefined || (recurring && choice(value.period, ["month", "year"]))) &&
    Object.keys(value).every((key) => ["status", "amount", "payer", "period"].includes(key));
}

export function readIndustrialLand(value: unknown, type: TransactionType): IndustrialLand | null {
  if (!object(value) || !object(value.offered) || !object(value.price)) return null;
  const { offered, price } = value;
  if (offered.unit === "local") {
    if (!validValue(offered.value, decimalPattern) || typeof offered.localLabel !== "string" || !/^[\p{L}][\p{L} .-]{0,23}$/u.test(offered.localLabel) ||
        (offered.equivalent !== undefined && !measured(offered.equivalent, standard)) ||
        Object.keys(offered).some((key) => !["value", "unit", "localLabel", "equivalent"].includes(key))) return null;
  } else if (!measured(offered, standard)) return null;
  if (!validValue(price.amount, amountPattern) || Object.keys(price).some((key) => !["amount", "basis", "unit", "period"].includes(key)) ||
      (type === "sale" ? price.period !== undefined : !choice(price.period, ["month", "year"])) ||
      (price.basis === "total" ? price.unit !== undefined : price.basis !== "per_unit" || !choice(price.unit, standard) ||
        price.unit !== (offered.unit === "local" && object(offered.equivalent) ? offered.equivalent.unit : offered.unit))) return null;

  for (const [key, item] of Object.entries(value)) {
    if (item === undefined || key === "offered" || key === "price") continue;
    if (Object.hasOwn(landChoices, key)) {
      if (!choice(item, landChoices[key as keyof typeof landChoices])) return null;
    } else if (fieldText.includes(key)) {
      if (typeof item !== "string" || item.trim().length === 0 || item.length > 240 || /[\r\n]|https?:\/\/|[\w.+-]+@[\w.-]+\.\w{2,}|(?:\+91[ -]?)?[6-9]\d{9}/i.test(item)) return null;
    } else if (dimensions.includes(key) || key === "largest" || key === "power") {
      if (!measured(item, key === "largest" ? standard : key === "power" ? ["kW", "kVA"] : ["m", "ft"])) return null;
    } else if (dates.includes(key)) {
      if (!date(item, key === "availableOn" || key === "tenureExpiry")) return null;
    } else if (money.includes(key)) {
      if (!charge(item, key === "recurring")) return null;
    } else if (key === "vehicles") {
      if (!Array.isArray(item) || item.length > warehouseVehicles.length || item.some((entry) => !choice(entry, warehouseVehicles))) return null;
    } else if (key === "documents") {
      if (!object(item) || Object.entries(item).some(([name, status]) =>
        !choice(name, landDocuments) || !choice(status, ["Reported available", "Pending", "Not applicable"]))) return null;
    } else return null;
  }
  const land = value as IndustrialLand;
  if (land.offer && !({ sale: ["Purchase", "Transfer existing lease rights"], lease: ["New lease", "Transfer existing lease rights"], rent: ["Rent"] })[type].includes(land.offer)) return null;
  if (land.largest && land.layout !== "Separate parcels") return null;
  if (land.largest && (areaValue(land.offered) ?? areaValue(land.largest)!) < areaValue(land.largest)!) return null;
  const base = landBase(land);
  return base > BigInt(0) && base < BigInt("100000000000000000000") ? land : null;
}

function scaled(value: string, precision: number) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(precision, "0"));
}

// Factors are exact in square metres, scaled by 10^10. The original measures
// retain up to six decimal places. Convert for comparison, round for display.
const areaFactors = { sqm: BigInt("10000000000"), sqft: BigInt("929030400"), sqyd: BigInt("8361273600"),
  acre: BigInt("40468564224000"), hectare: BigInt("100000000000000") };
const precision = BigInt(1000000);
const displayScale = 1e16;
const formatNumber = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 8 });
const formatWhole = new Intl.NumberFormat("en-IN");
const hundred = BigInt(100);
const year = BigInt(12);
const paisaScale = precision * year;
const zero = BigInt(0);

function standardArea(area: OfferedArea): StandardArea | undefined {
  return area.unit === "local" ? area.equivalent : area;
}

function areaValue(area: OfferedArea): bigint | null {
  const matched = standardArea(area);
  return matched ? scaled(matched.value, 6) * areaFactors[matched.unit] : null;
}

export function landAreaM2(area: OfferedArea): number | null {
  const value = areaValue(area);
  return value === null ? null : Number(value) / displayScale;
}

export function landAreaLabel(area: OfferedArea) {
  return `${formatNumber.format(Number(area.value))} ${area.unit === "local" ? area.localLabel : landAreaUnits[area.unit]}`;
}

// Base is in millionths of a paisa. Period normalization uses a factor of 12
// with no division of the underlying decimal results before display.
function landBase(land: IndustrialLand): bigint {
  const area = land.price.basis === "total" ? precision : scaled(standardArea(land.offered)!.value, 6);
  return scaled(land.price.amount, 2) * area;
}

export function landBaseRupees(land: IndustrialLand): string {
  const v = landBase(land).toString().padStart(9, "0");
  return v.slice(0, -8) + "." + v.slice(-8);
}

export function formatLandMoney(value: bigint) {
  const rounded = (value + paisaScale / BigInt(2)) / paisaScale;
  const fraction = rounded % hundred;
  return `₹${formatWhole.format(rounded / hundred)}${fraction ? "." + String(fraction).padStart(2, "0") : ""}`;
}

export function landCosts(land: IndustrialLand, type: TransactionType) {
  const asking = landBase(land) * year;
  const base = type !== "sale" && land.price.period === "year" ? landBase(land) : asking;
  const charges = [
    ["One-time buyer charges", land.upfront, false], ["Recurring charges", land.recurring, true],
    ["Brokerage", land.brokerage, false], ["Lease premium", land.premium, false], ["Refundable deposit", land.deposit, false],
  ] as const;
  const lines = charges.filter(([name]) => type !== "sale" || name !== "Lease premium").map(([name, current, periodic]) => {
    let amount: bigint | null = null;
    if (current?.status === "none" || current?.status === "included") amount = zero;
    if (current?.status === "stated") {
      const explicitlyZero = Number(current.amount) === 0;
      if (explicitlyZero || current.payer === "lister") amount = zero;
      else if (current.payer === "buyer" && (!periodic || current.period)) {
        amount = scaled(current.amount, 2) * precision * (periodic && current.period === "year" ? BigInt(1) : year);
      }
    }
    return { name, current, periodic, amount };
  });
  const oneTime = lines.filter((line) => !line.periodic && line.name !== "Refundable deposit");
  const monthly = lines.filter((line) => line.periodic);
  const sum = (items: typeof lines) => items.reduce((total, line) => total + (line.amount ?? zero), zero);
  const unknown = (items: typeof lines) => items.filter((line) => line.amount === null).map((line) => line.name);
  return {
    asking, base, lines, knownUpfront: (type === "sale" ? base : zero) + sum(oneTime), knownMonthly: (type === "sale" ? zero : base) + sum(monthly),
    upfrontUnknown: unknown(oneTime), recurringUnknown: unknown(monthly),
  };
}

export type LandCriteria = { area: string; frontage: string; approach: string; power: string; powerUnit: "kVA" | "kW";
  budget: string; budgetBasis: "purchase" | "monthly" | "upfront" };
export const emptyLandCriteria: LandCriteria = { area: "", frontage: "", approach: "", power: "", powerUnit: "kVA", budget: "", budgetBasis: "purchase" };

export function compatibleLandCriteria(saved: {
  category: string; city: string; transaction: TransactionType | ""; period: BillingPeriod | null;
  minAreaSqft: number | null; maxBudgetCr: number | null;
}, type: TransactionType, city: string, criteria: LandCriteria): LandCriteria | null {
  if ((saved.category && saved.category.toLowerCase() !== "industrial") || (saved.city && saved.city.toLowerCase() !== city.toLowerCase()) ||
      (saved.transaction && saved.transaction !== type)) return null;
  const area = saved.minAreaSqft && saved.minAreaSqft > 0 ? (saved.minAreaSqft * 0.09290304).toFixed(6).replace(/\.?0+$/, "") : "";
  const budget = saved.maxBudgetCr && (type === "sale" || saved.period) && saved.transaction === type
    ? (saved.maxBudgetCr * 1e7 / (type !== "sale" && saved.period === "year" ? 12 : 1)).toFixed(2) : "";
  if (!area && !budget) return null;
  return { ...criteria, ...(area && { area }), ...(budget && { budget, budgetBasis: type === "sale" ? "purchase" : "monthly" }) };
}

export function landFit(land: IndustrialLand, type: TransactionType, criteria: LandCriteria) {
  const results: string[] = [];
  const parcel = land.layout === "Single contiguous parcel" ? land.offered : land.layout === "Separate parcels" ? land.largest : undefined;
  if (validValue(criteria.area, decimalPattern)) {
    const known = parcel ? areaValue(parcel) : null;
    const requested = scaled(criteria.area, 6) * areaFactors.sqm;
    results.push(known === null ? "Contiguous area needs confirmation" : comparison("Contiguous area", Number(known) / displayScale,
      Number(requested) / displayScale, "m²", Number(known - requested) / displayScale));
  }
  for (const [name, input, measure] of [["Frontage", criteria.frontage, land.frontage], ["Narrowest approach", criteria.approach, land.approach]] as const) {
    if (!validValue(input, decimalPattern)) continue;
    if (!measure) {
      results.push(`${name} needs confirmation`);
      continue;
    }
    const actual = scaled(measure.value, 6) * BigInt(measure.unit === "ft" ? 3048 : 10000);
    const minimum = scaled(input, 6) * BigInt(10000);
    results.push(comparison(name, Number(actual) / 1e10, Number(minimum) / 1e10, "m", Number(actual - minimum) / 1e10));
  }
  if (validValue(criteria.power, decimalPattern)) {
    results.push(!land.power || land.powerStatus === "Planned" || land.powerStatus === "Reported unavailable"
      ? "Sanctioned power needs confirmation"
      : land.power.unit !== criteria.powerUnit
        ? `Power needs confirmation. Reported ${land.power.value} ${land.power.unit}, required ${criteria.power} ${criteria.powerUnit}. Units differ.`
        : comparison("Sanctioned power", Number(land.power.value), Number(criteria.power), criteria.powerUnit));
  }
  if (validValue(criteria.budget, amountPattern, true)) {
    const costs = landCosts(land, type);
    const upfront = criteria.budgetBasis !== "monthly";
    const known = upfront ? costs.knownUpfront : costs.knownMonthly;
    const limit = scaled(criteria.budget, 2) * paisaScale;
    const comparable = type === "sale" ? criteria.budgetBasis === "purchase" : criteria.budgetBasis !== "purchase";
    const uncovered = (upfront ? costs.upfrontUnknown : costs.recurringUnknown).length || land.unresolvedCosts;
    results.push(!comparable ? "Budget basis differs from this offer"
      : known > limit ? `${formatLandMoney(known - limit)} over budget in known charges (${formatLandMoney(known)} known)`
      : uncovered ? `Budget needs confirmation. Known subtotal ${formatLandMoney(known)}.`
      : `${formatLandMoney(known)} in stated charges is within the selected budget`);
  }
  return results;
}

function comparison(name: string, actual: number, required: number, unit: string, difference = actual - required) {
  const value = `${formatNumber.format(actual)} ${unit} reported`;
  const delta = `${formatNumber.format(Math.abs(difference))} ${unit}`;
  return difference < 0 ? `${name} is ${delta} short (${value})`
    : difference > 0 ? `${name} meets the threshold by ${delta} (${value})` : `${name} meets the threshold (${value})`;
}

export function landQuestions(land: IndustrialLand, type: TransactionType, reportedAt?: string | null) {
  const costs = landCosts(land, type);
  return [
    !land.layout || (land.layout === "Separate parcels" && !land.largest) ? "How much is available in a single contiguous parcel?" : "",
    !land.frontage ? "Can you confirm the frontage of the offered parcel?" : "",
    !land.approach || !land.accessDate ? "Can you confirm the narrowest point on the approach road and any vehicle restrictions?" : "",
    !land.power || !land.powerStatus ? "What sanctioned power and connection status can you confirm?" : "",
    "Can you share the evidence relevant to my proposed activity and any restrictions?",
    !land.tenure || !land.transfer ? "Is any transfer, subletting, or outstanding-dues confirmation needed?" : "",
    costs.upfrontUnknown.length || costs.recurringUnknown.length || land.unresolvedCosts ? "Which additional charges would I be responsible for?" : "",
    !reportedAt ? "Can you confirm possession and current availability?" : "",
  ].filter(Boolean);
}
