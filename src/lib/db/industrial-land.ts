import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { readIndustrialLand, type LandDetail } from "@/lib/industrial-land";
import type { AskingTerms } from "@/lib/marketplace";

export type IndustrialLandView = LandDetail & { terms: AskingTerms };

export async function getIndustrialLandDetails(ids: string[]): Promise<Record<string, IndustrialLandView>> {
  if (!isSupabaseConfigured || ids.length < 1 || ids.length > 3) return {};
  const { data, error } = await createServiceClient().rpc("marketplace_industrial_land_specs", { selected: ids });
  if (error?.code === "PGRST202") return {};
  if (error) throw new Error("Could not load the industrial parcel specifications.");
  const rows = (data ?? []) as { id: string; facts: unknown; asking_terms: AskingTerms; reported_at: string | null;
    available_until: string | null; document_states: LandDetail["documents"] }[];
  const selected: Record<string, IndustrialLandView> = {};
  for (const row of rows) {
    const facts = readIndustrialLand(row.facts, row.asking_terms.type);
    if (!facts) continue;
    selected[row.id] = { facts, terms: row.asking_terms, reportedAt: row.reported_at, availableUntil: row.available_until, documents: row.document_states };
  }
  return selected;
}
