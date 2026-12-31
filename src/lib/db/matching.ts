import "server-only";
import { createSessionClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { normalizeUuid } from "@/lib/identity/contract";
import { readViewport } from "@/lib/search-query";
import type { MatchLocation, MatchMap, MatchQuery, MatchResults, SavedMatch } from "@/lib/matching";

function savedRequirementQuery(client: Awaited<ReturnType<typeof createSessionClient>>) {
  return client.from("buyer_match_requirements").select("id,name,spec,active,revision")
    .order("updated_at", { ascending: false }).order("id").limit(20);
}

export async function savedMatchRequirements(): Promise<SavedMatch[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await savedRequirementQuery(await createSessionClient());
  if (error) throw new Error("Could not load saved matching requirements.");
  return data as SavedMatch[];
}

export async function matchingWorkspace(canSave: boolean) {
  if (!isSupabaseConfigured) return { locations: [] as MatchLocation[], saved: [] as SavedMatch[], enabled: false };
  const client = await createSessionClient();
  const [locations, saved] = await Promise.all([
    client.rpc("marketplace_match_locations"),
    canSave ? savedRequirementQuery(client) : null,
  ]);
  if (locations.error?.code === "PGRST202") return { locations: [], saved: [], enabled: false };
  if (locations.error || saved?.error) throw new Error("Could not load matching requirements.");
  return { locations: locations.data as MatchLocation[], saved: (saved?.data ?? []) as SavedMatch[], enabled: true };
}

export async function matchingResults(query: MatchQuery): Promise<MatchResults | MatchMap | null> {
  if (!isSupabaseConfigured || !query || typeof query !== "object") return null;
  const requirement = normalizeUuid(query.requirement);
  const view = readViewport(query.viewport);
  if ((query.requirement && !requirement) || (query.viewport && !view) || (query.draft && JSON.stringify(query.draft).length > 8000) ||
    (query.selected && (!Array.isArray(query.selected) || query.selected.length > 3 || query.selected.some((id) => !normalizeUuid(id))))) return null;
  const { data, error } = await (await createSessionClient()).rpc("marketplace_property_matches", {
    requirement, draft: requirement ? null : query.draft ?? null, selected: query.selected ?? null,
    page: Number.isInteger(query.page) ? Math.min(Number(query.page), 100_000) : 1,
    bucket: query.group ?? "meets", ordering: query.ordering ?? "recommended", viewport: view ?? null,
  });
  if (error) return null;
  return data;
}
