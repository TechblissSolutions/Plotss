"use server";

import { getAvailableListingOwner, isDbReady } from "@/lib/db/listings";
import { getSession } from "@/lib/session";
import { createServiceClient } from "@/lib/supabase/service";

const UUID = /^[0-9a-f-]{36}$/i;

/** Listings the signed-in user has saved (kept in their account, so they follow them across devices). */
export async function loadSavedIds(): Promise<string[]> {
  const s = await getSession();
  if (!s || !(await isDbReady())) return [];
  const { data } = await createServiceClient().from("saved_listings").select("property_id").eq("user_id", s.id);
  return (data ?? []).map((r) => r.property_id as string);
}

export async function setSaved(propertyId: string, saved: boolean) {
  const s = await getSession();
  if (!s || !UUID.test(propertyId) || !(await isDbReady())) return { ok: false as const };
  const svc = createServiceClient();
  if (saved) {
    if (!(await getAvailableListingOwner(propertyId))) return { ok: false as const };
    const { count, error } = await svc.from("saved_listings").select("property_id", { count: "exact", head: true }).eq("user_id", s.id);
    if (error || (count ?? 0) >= 200) return { ok: false as const };
  }
  const { error } = saved
    ? await svc.from("saved_listings").upsert({ user_id: s.id, property_id: propertyId })
    : await svc.from("saved_listings").delete().eq("user_id", s.id).eq("property_id", propertyId);
  return { ok: !error };
}

/** One-time merge of listings saved on this device before signing in. */
export async function mergeSaved(accountId: string, ids: string[]): Promise<string[] | null> {
  const s = await getSession();
  if (!s || s.id !== accountId || !(await isDbReady())) return null;
  const requested = [...new Set(ids.filter((i) => UUID.test(i)))].slice(0, 50);
  if (!requested.length) return [];
  const svc = createServiceClient();
  const { data, error } = await svc.rpc("marketplace_listings", {}, { get: true }).select("id").in("id", requested);
  if (error) return null;
  const rows = (Array.isArray(data) ? data : []).map(({ id }) => ({ user_id: s.id, property_id: id }));
  if (!rows.length) return [];
  const { error: saveError } = await svc.from("saved_listings").upsert(rows, { ignoreDuplicates: true });
  return saveError ? null : rows.map(({ property_id }) => property_id as string);
}
