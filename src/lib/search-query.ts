import type { Listing } from "@/ui/types";

export type SearchPageResult = { listings: Listing[]; total: number; page: number; pageSize: number };
export type SearchPoint = { count: number; lat: number; lng: number; slug: string | null; title: string | null };
export type SearchMapResult = { total: number; points: SearchPoint[] };
export type SearchViewport = { south: number; west: number; north: number; east: number };

const sorts = new Set(["match", "price_asc", "price_desc", "area_desc", "newest", "nearest"]);
const transactions = new Set(["sale", "rent", "lease"]);
const positive = (value: unknown, max: number) => {
  const n = typeof value === "string" || typeof value === "number" ? Number(value) : 0;
  return Number.isFinite(n) && n > 0 && n <= max ? n : undefined;
};
const coordinate = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : undefined;
const label = (value: unknown) => typeof value === "string" && value !== "All" ? value.trim().slice(0, 100) || undefined : undefined;

export function normalizeSearch(input: Record<string, unknown>) {
  const lat = coordinate(input.lat, -90, 90), lng = coordinate(input.lng, -180, 180);
  const category = label(input.category);
  const landFilters = !category || category === "Industrial";
  return {
    city: label(input.city), category, zone: label(input.zone),
    type: typeof input.type === "string" && transactions.has(input.type) ? input.type : undefined,
    period: input.period === "month" || input.period === "year" ? input.period : undefined,
    budgetCr: positive(input.budgetCr, 1e5), rentBudget: positive(input.rentBudget, 1e12),
    minAcres: positive(input.minAcres, 1e8), minUsable: positive(input.minUsable, 1e10),
    ...(landFilters ? {
      minPlotSqm: positive(input.minPlotSqm, 1e10), minFrontage: positive(input.minFrontage, 1e5),
      minApproach: positive(input.minApproach, 1e5),
      landTenure: input.landTenure === "Freehold" || input.landTenure === "Leasehold" || input.landTenure === "Other" ? input.landTenure : undefined,
      landOnly: input.landOnly === "1",
    } : {}),
    recent: input.recent === "1", verified: input.verified === "1", sort: typeof input.sort === "string" && sorts.has(input.sort) ? input.sort : "match",
    page: Math.floor(positive(input.page, 1e6) ?? 1) || 1,
    ...(lat !== undefined && lng !== undefined ? { lat, lng, radius: positive(input.radius, 500) } : {}),
  };
}

export function readViewport(value: unknown): SearchViewport | undefined {
  if (typeof value !== "object" || value === null) return;
  const v = value as Record<string, unknown>;
  const south = coordinate(v.south, -90, 90), north = coordinate(v.north, -90, 90);
  const west = coordinate(v.west, -180, 180), east = coordinate(v.east, -180, 180);
  if (south === undefined || north === undefined || west === undefined || east === undefined || south >= north || west >= east) return;
  return { south, west, north, east };
}
