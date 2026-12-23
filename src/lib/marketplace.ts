import type { WarehouseFacts } from "./warehouse";
import type { IndustrialLand } from "./industrial-land";
import type { AvailabilityRequest, AvailabilitySummary } from "./verification";

export type TransactionType = "sale" | "rent" | "lease";
export type BillingPeriod = "month" | "year";
export type AskingTerms = {
  type: TransactionType;
  amount: number | null;
  basis: "total" | "per_sqft" | "unknown";
  period: BillingPeriod | null;
  chargeable_sqft: number | null;
  version: number;
  seen_at?: string;
  warehouse?: WarehouseFacts;
  land?: IndustrialLand;
};

export const transactionLabel = { sale: "Sale", rent: "Rent", lease: "Lease" } as const;
export const listingTransactionLabel = (type: string) => type === "Buy" ? transactionLabel.sale : type;
export const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

export function comparableAskingAmount(terms: AskingTerms, period: BillingPeriod | null): number | null {
  if (terms.amount === null || terms.basis === "unknown") return null;
  if (terms.type !== "sale" && (!terms.period || terms.period !== period)) return null;
  if (terms.basis === "total") return terms.amount;
  return terms.chargeable_sqft !== null ? terms.amount * terms.chargeable_sqft : null;
}

export function askingLabel(terms: AskingTerms): string {
  if (terms.amount === null) return "Asking amount unavailable";
  const price = inr.format(terms.amount);
  if (terms.basis === "unknown") return `${price} · basis and billing period unverified`;
  const basis = terms.basis === "per_sqft" ? " per sq ft" : "";
  if (terms.type === "sale") return price + basis;
  const period = terms.period ? ` per ${terms.period}` : " · billing period unverified";
  const base = terms.period && terms.basis === "per_sqft" ? comparableAskingAmount(terms, terms.period) : null;
  return price + basis + period + (base === null ? "" : ` · ${inr.format(base)} base per ${terms.period}`);
}

const indiaTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
});

export function formatIndiaTime(start: string, end?: string) {
  const from = new Date(start);
  const text = end ? indiaTime.formatRange(from, new Date(end)) : indiaTime.format(from);
  return text.replace(/\s+/g, " ");
}

export function visitInstant(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const local = new Date(`${date}T${time}:00Z`);
  if (Number.isNaN(local.getTime()) || local.toISOString().slice(0, 16) !== `${date}T${time}`) return null;
  return new Date(local.getTime() - 330 * 60_000).toISOString();
}

export function indiaVisitInput(instant: string) {
  const local = new Date(new Date(instant).getTime() + 330 * 60_000).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

export type EnquiryInput = {
  submission: string;
  type: "callback" | "visit";
  note: string;
  termsVersion: number | null;
  starts: string | null;
  ends: string | null;
  consent: boolean;
};

export type EnquiryResult =
  | { ok: true; id?: string; demo?: boolean; state?: VisitDetails['state'] }
  | { ok: false; error: string; terms?: AskingTerms };

export const visitLabels = {
  requested: "Requested · waiting for confirmation",
  confirmed: "Confirmed",
  declined: "Declined",
  cancelled: "Cancelled",
  reconfirmation: "Availability needs reconfirmation",
  legacy_time: "Historical preference · time needs confirmation",
} as const;

export type VisitDetails = {
  id: string;
  type: "visit" | "callback" | "legacy";
  legacyDate: string | null;
  state: keyof typeof visitLabels | null;
  start: string | null;
  end: string | null;
  available: boolean;
  availability: string;
  version: number;
  assignmentVersion: number;
  changedAt: string;
  confirmedAt: string | null;
  elapsed?: boolean;
  freshness?: AvailabilitySummary;
  availabilityRequest?: AvailabilityRequest | null;
  quoteUpdateRequired?: boolean;
  canRequestAvailability?: boolean;
};

export type BuyerEnquiry = VisitDetails & {
  title: string;
  slug: string;
  message: string | null;
  originalTerms: AskingTerms | null;
  currentTerms: AskingTerms | null;
  history: { version: number; state: keyof typeof visitLabels; reason: string | null; starts_at: string | null; ends_at: string | null; happened_at: string }[];
};
