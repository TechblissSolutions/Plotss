import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { readWarehouseFacts, type WarehouseDetails } from "@/lib/warehouse";
import type { AskingTerms } from "@/lib/marketplace";

export const unknownWarehouse: WarehouseDetails = { facts: {}, reportedAt: null, availableUntil: null };

export async function getWarehouseDetails(ids: string[]): Promise<Record<string, WarehouseDetails>> {
  if (!isSupabaseConfigured || ids.length < 1 || ids.length > 3) return {};
  const { data, error } = await createServiceClient().rpc("marketplace_warehouse_specs", { selected: ids });
  if (error?.code === "PGRST202") return {};
  if (error) throw new Error("Could not load warehouse specifications.");
  return Object.fromEntries((data ?? []).map((item: { id: string; facts: unknown; reported_at: string | null;
    available_until: string | null; asking_terms?: AskingTerms }) => [
    item.id, { facts: readWarehouseFacts(item.facts) ?? {}, reportedAt: item.reported_at, availableUntil: item.available_until, terms: item.asking_terms },
  ]));
}
