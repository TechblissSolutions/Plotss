import "server-only";
import { createPublicClient, isSupabaseConfigured } from "@/lib/supabase/server";

export type CityRow = { slug: string; name: string; state: string; active: boolean; sort_order: number };

/** Launch cities, in rollout order. Used when the database is not available or not migrated yet. */
export const LAUNCH_CITIES: CityRow[] = [
  { slug: "ghaziabad", name: "Ghaziabad", state: "Uttar Pradesh", active: true, sort_order: 1 },
  { slug: "noida", name: "Noida", state: "Uttar Pradesh", active: true, sort_order: 2 },
  { slug: "new-delhi", name: "New Delhi", state: "Delhi", active: true, sort_order: 3 },
];

/** Cities the site offers (search, post form, city pages, sitemap). Pass includeInactive for the admin screen. */
export async function getCities(includeInactive = false): Promise<CityRow[]> {
  if (!isSupabaseConfigured) return LAUNCH_CITIES;
  const { data, error } = await createPublicClient().from("cities")
    .select("slug,name,state,active,sort_order").order("sort_order").order("name");
  if (error) throw new Error("Could not load marketplace cities.");
  return includeInactive ? data : data.filter((c) => c.active);
}

export const cityMatches = (listingCity: string, cityName: string) =>
  listingCity.toLowerCase().trim().startsWith(cityName.toLowerCase());
