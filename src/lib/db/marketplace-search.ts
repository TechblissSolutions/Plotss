import "server-only";
import { getFeatures } from "@/lib/features";
import { getLiveListings } from "@/lib/db/listings";
import { createServiceClient } from "@/lib/supabase/service";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { normalizeSearch, type SearchMapResult, type SearchPageResult, type SearchViewport } from "@/lib/search-query";
import { getListingVerification } from "./verification";
import type { Point } from "@/lib/geo";

async function search(input: Record<string, unknown>, viewport?: SearchViewport) {
  if (!isSupabaseConfigured) return null;
  const filters = normalizeSearch(input);
  if (filters.verified && !(await getFeatures()).humanReview) {
    return viewport ? { total: 0, points: [] } : { total: 0, page: 1, pageSize: 24, ids: [] };
  }
  const { data, error } = await createServiceClient().rpc("marketplace_search", { filters, ...(viewport && { viewport }) });
  if (error?.code === "PGRST202") return null;
  if (error) throw new Error("Could not load marketplace search.");
  return data;
}

export async function getMarketplaceSearch(input: Record<string, unknown>): Promise<SearchPageResult | null> {
  const result = await search(input) as (Omit<SearchPageResult, "listings"> & { ids: string[] }) | null;
  if (!result) return null;
  const { ids, ...page } = result;
  const [listings, verification] = await Promise.all([getLiveListings(undefined, ids), getListingVerification(ids)]);
  return { ...page, listings: listings.map((l) => verification[l.id] ? { ...l, verification: verification[l.id] } : l) };
}

export async function getMarketplaceMap(input: Record<string, unknown>, viewport: SearchViewport): Promise<SearchMapResult | null> {
  return search(input, viewport);
}

export async function getCatalogueSelection(input: Record<string, unknown>, polygon: Point[] | null,
  radius: (Point & { km: number }) | null, viewport?: SearchViewport) {
  if (!isSupabaseConfigured) return null;
  const filters = normalizeSearch(input);
  if (filters.verified && !(await getFeatures()).humanReview) return {
    catalogueTotal: 0, locatedTotal: 0, total: 0, page: 1, pageSize: 24,
    ...(viewport ? { points: [], viewportTotal: 0 } : { ids: [], items: [] }),
  };
  const boundary = polygon ? `(${polygon.map(({ lng, lat }) => `(${lng},${lat})`).join(",")})` : null;
  const { data, error } = await createServiceClient().rpc("marketplace_geo_search", { filters, viewport, boundary, radial: radius });
  return error ? null : data;
}
