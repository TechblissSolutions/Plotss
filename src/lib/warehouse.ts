import type { AskingTerms, BillingPeriod } from "./marketplace";

export const warehouseVehicles = ["Small goods vehicle", "Rigid truck", "20-ft container truck", "40-ft container trailer"] as const;
export const accessSources = ["Lister observation", "Site staff report", "Written access instructions"] as const;
type Measure<U extends string> = { value: string; unit: U };
type Expense = { status: "included" } | { status: "none" } | {
  status: "stated"; amount: string; basis?: "total" | "per_sqft"; period?: BillingPeriod;
};
type Upfront = { status: "none" } | { status: "stated"; amount: string };

export type WarehouseFacts = {
  usable?: Measure<"sqft" | "sqm">;
  height?: Measure<"ft" | "m">;
  docks?: number;
  ground?: boolean;
  power?: Measure<"kW" | "kVA">;
  approach?: Measure<"ft" | "m">;
  gate?: Measure<"ft" | "m">;
  vehicles?: (typeof warehouseVehicles)[number][];
  restrictions?: string;
  accessSource?: (typeof accessSources)[number];
  accessDate?: string;
  maintenance?: Expense;
  other?: Expense;
  deposit?: Upfront;
  brokerage?: Upfront;
};

export type WarehouseDetails = { facts: WarehouseFacts; reportedAt: string | null; availableUntil: string | null; terms?: AskingTerms };

export const isWarehouseRental = (category: string, type: string) =>
  category.toLowerCase() === "warehousing" && ["rent", "lease"].includes(type.toLowerCase());

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const measureFields = {
  usable: ["sqft", "sqm"], height: ["ft", "m"], power: ["kW", "kVA"], approach: ["ft", "m"], gate: ["ft", "m"],
} as const;

/** Decimal text travels unchanged from the form to PostgreSQL. */
function decimal(value: unknown, maximum: number, zero: boolean): value is string {
  return typeof value === "string" && /^\d{1,12}(\.\d{1,2})?$/.test(value) &&
    Number(value) < maximum && (zero || Number(value) > 0);
}

export const isWarehouseAmount = (value: unknown) => decimal(value, 1e12, false);
export const isBilledArea = (value: unknown) => decimal(value, 1e9, false);

/** Validate and accept only the fields suitable for this public listing record. */
export function readWarehouseFacts(value: unknown): WarehouseFacts | null {
  if (!isRecord(value)) return null;
  const cleaned: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(value)) {
    if (Object.hasOwn(measureFields, key)) {
      const units: readonly string[] = measureFields[key as keyof typeof measureFields];
      if (!isRecord(field) || !decimal(field.value, 1e9, false) || typeof field.unit !== "string" || !units.includes(field.unit)) return null;
      cleaned[key] = { value: field.value, unit: field.unit };
    } else if (key === "docks") {
      if (typeof field !== "number" || !Number.isInteger(field) || field < 0 || field > 1000) return null;
      cleaned.docks = field;
    } else if (key === "ground") {
      if (typeof field !== "boolean") return null;
      cleaned.ground = field;
    } else if (key === "vehicles") {
      if (!Array.isArray(field) || field.length > warehouseVehicles.length || field.some((v) => !warehouseVehicles.includes(v))) return null;
      if (field.length) cleaned.vehicles = [...new Set(field)];
    } else if (key === "restrictions") {
      if (typeof field !== "string" || field.length > 300) return null;
      if (field.trim()) cleaned.restrictions = field.trim();
    } else if (key === "accessSource") {
      if (!accessSources.some((source) => source === field)) return null;
      cleaned.accessSource = field;
    } else if (key === "accessDate") {
      if (typeof field !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(field)) return null;
      const date = new Date(`${field}T00:00:00Z`);
      if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== field || field > new Date().toISOString().slice(0, 10)) return null;
      cleaned.accessDate = field;
    } else if (key === "maintenance" || key === "other" || key === "deposit" || key === "brokerage") {
      if (!isRecord(field)) return null;
      const recurring = key === "maintenance" || key === "other";
      if (field.status === "none" || (recurring && field.status === "included")) {
        cleaned[key] = { status: field.status };
      } else if (field.status === "stated" && decimal(field.amount, 1e12, true)) {
        if (field.basis !== undefined && (!recurring || !["total", "per_sqft"].includes(String(field.basis)))) return null;
        if (field.period !== undefined && (!recurring || !["month", "year"].includes(String(field.period)))) return null;
        cleaned[key] = { status: "stated", amount: field.amount,
          ...(field.basis ? { basis: field.basis } : {}), ...(field.period ? { period: field.period } : {}) };
      } else return null;
    } else return null;
  }
  return cleaned as WarehouseFacts;
}

export function usableSqft(usable?: WarehouseFacts["usable"]): number | null {
  return usable ? Number(usable.value) / (usable.unit === "sqm" ? 0.09290304 : 1) : null;
}

function hundredths(value: string | number): bigint | null {
  const text = String(value);
  if (!decimal(text, 1e12, true)) return null;
  const [whole, fractional = ""] = text.split(".");
  return BigInt(whole) * hundred + BigInt(fractional.padEnd(2, "0"));
}

// Monetary values use 1/1200th of a paisa, so both annual billing and billed area
// with two decimal places remain exact. Only the displayed total is rounded.
const hundred = BigInt(100);
const zero = BigInt(0);
const monthlyScale = BigInt(1200);
const numberLabel = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

export function formatWarehouseMoney(amount: bigint): string {
  const paisa = (amount + monthlyScale / BigInt(2)) / monthlyScale;
  return `₹${numberLabel.format(paisa / hundred)}${paisa % hundred ? `.${String(paisa % hundred).padStart(2, "0")}` : ""}`;
}

function monthly(amount: string | number | null, basis: string | undefined, period: BillingPeriod | null | undefined,
  billed: number | null): bigint | null {
  const cents = amount === null ? null : hundredths(amount);
  if (cents === null || !period) return null;
  const size = basis === "total" ? hundred : basis === "per_sqft" && billed !== null ? hundredths(billed) : null;
  if (size === null || size === zero) return null;
  return cents * size * BigInt(period === "month" ? 12 : 1);
}

export function warehouseCosts(terms: AskingTerms, facts: WarehouseFacts = {}) {
  const expense = (charge?: Expense) => charge?.status === "stated"
    ? monthly(charge.amount, charge.basis, charge.period, terms.chargeable_sqft)
    : charge ? zero : null;
  const lines = [
    { name: "Base rent", amount: monthly(terms.amount, terms.basis, terms.period, terms.chargeable_sqft) },
    { name: "Maintenance", amount: expense(facts.maintenance), expense: facts.maintenance },
    { name: "Other recurring charges", amount: expense(facts.other), expense: facts.other },
  ];
  const exclusions = lines.filter(({ amount }) => amount === null).map(({ name }) => name);
  return { lines, exclusions, known: lines.reduce((sum, { amount }) => sum + (amount ?? zero), zero),
    hasKnown: lines.some(({ amount }) => amount !== null), complete: exclusions.length === 0 };
}

export function warehouseFit(terms: AskingTerms, facts: WarehouseFacts, minArea: string, maxMonthly: string) {
  const usable = usableSqft(facts.usable);
  const area = decimal(minArea, 1e9, false) ? Number(minArea) : null;
  const budget = hundredths(maxMonthly);
  const costs = warehouseCosts(terms, facts);
  return {
    area: area === null ? null : usable === null ? "Usable area needs confirmation" : usable < area
      ? `${numberLabel.format(area - usable)} sq ft short (${numberLabel.format(usable)} sq ft usable)`
      : `Meets ${numberLabel.format(area)} sq ft minimum (${numberLabel.format(usable)} sq ft usable)`,
    budget: budget === null ? null : costs.known > budget * monthlyScale
      ? `${formatWarehouseMoney(costs.known - budget * monthlyScale)} over budget in known monthly charges`
      : costs.complete
        ? `${formatWarehouseMoney(costs.known)} per month is within the stated budget`
        : "Needs confirmation. The known subtotal excludes unresolved charges.",
  };
}

export function warehouseQuestions(terms: AskingTerms, facts: WarehouseFacts, reportedAt?: string | null) {
  const questions = [];
  if (!facts.usable) questions.push("What is the usable covered area?");
  if (terms.chargeable_sqft === null) questions.push("How many square feet are billed?");
  if (!facts.height) questions.push("What is the clear height at the lowest obstruction?");
  if (!facts.vehicles?.length || !facts.gate || !facts.approach || !facts.accessDate || !facts.accessSource) {
    questions.push("Can my vehicle enter and turn? What are the narrowest approach and clear gate widths, and any access restrictions?");
  }
  const { exclusions } = warehouseCosts(terms, facts);
  if (exclusions.length) questions.push(`Please confirm the billing basis and amount for ${exclusions.join(", ").toLowerCase()}.`);
  if (!reportedAt) questions.push("Is the warehouse currently available for a visit?");
  return questions;
}

export function expenseLabel(expense?: Expense | Upfront, recurring = false) {
  if (!expense) return "Needs confirmation";
  if (expense.status === "included") return "Included in base rent";
  if (expense.status === "none") return "Not applicable";
  const cents = hundredths(expense.amount);
  if (cents === null) return "Needs confirmation";
  const amount = formatWarehouseMoney(cents * monthlyScale);
  if (recurring) {
    const { basis, period } = expense as Extract<Expense, { status: "stated" }>;
    return `${amount}${basis === "per_sqft" ? " per billed sq ft" : ""}${period ? ` per ${period}` : ""}${!basis || !period ? " · billing details needed" : ""}`;
  }
  return amount;
}
