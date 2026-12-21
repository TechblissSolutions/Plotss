"use server";

import { updateTag } from "next/cache";
import { screenAndStore } from "@/lib/ai/screen";
import { getFeatures } from "@/lib/features";
import { isDbReady } from "@/lib/db/listings";
import { canManageListing } from "@/lib/listing-access";
import { rateLimitDb } from "@/lib/rate-limit";
import { getSession } from "@/lib/session";
import { createServiceClient } from "@/lib/supabase/service";

export type EditPayload = {
  id: string; description: string; priceCr: string; area: string; microMarket: string;
  roadWidth: string; powerLoad: string; contactPhone: string; lat: number | null; lng: number | null;
  askingBasis?: "total" | "per_sqft"; billingPeriod?: "month" | "year" | ""; chargeableAreaSqft?: string;
};

const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

/** The owner edits a listing. Any edit sends it back to review so nothing unchecked goes live. */
export async function updateListingAction(p: EditPayload): Promise<{ error: string } | { ok: true }> {
  const s = await getSession();
  if (!s) return { error: "Sign in again to save your changes." };
  if (!/^[0-9a-f-]{36}$/i.test(p.id) || !(await isDbReady())) return { error: "Listing not found." };
  if (!(await rateLimitDb(`edit:${s.id}`, 30, 3600_000))) return { error: "Too many edits. Try again in a while." };

  const svc = createServiceClient();
  const { data: cur } = await svc.from("properties").select("id,owner_id,broker_id,status,listing_type").eq("id", p.id).maybeSingle();
  if (!cur || !canManageListing(s, cur)) return { error: "You can only edit your own listings." };
  if (cur.status === "sold") return { error: "A sold listing cannot be edited." };

  const area = Number(p.area), price = Number(p.priceCr) * (cur.listing_type === "sale" ? 1e7 : 1);
  if (!(area > 0 && area < 1e9)) return { error: "Enter a valid area." };
  if (!(price > 0 && price < 1e12)) return { error: "Enter a valid asking price." };
  const phone = "+91" + String(p.contactPhone ?? "").replace(/\D/g, "").slice(-10);
  if (phone.length !== 13) return { error: "Enter a valid 10-digit contact number." };
  const lat = Number(p.lat), lng = Number(p.lng);
  const hasPin = p.lat !== null && p.lng !== null && Number.isFinite(lat) && Number.isFinite(lng) && lat >= 6 && lat <= 38 && lng >= 68 && lng <= 98;
  const description = text(p.description, 4000);
  const micro = text(p.microMarket, 120);
  const terms = cur.listing_type !== "sale" && p.askingBasis && p.billingPeriod ? {
    asking_basis: p.askingBasis, billing_period: p.billingPeriod,
    chargeable_area_sqft: p.askingBasis === "per_sqft" ? Number(p.chargeableAreaSqft) : null,
  } : {};
  const { error } = await svc.rpc("marketplace_save_listing", {
    actor: s.id, listing: p.id, attempt: null, phone, data: {
      description, price, area_value: area, micro_market: micro, lat: hasPin ? lat : null, lng: hasPin ? lng : null,
      details: { roadWidth: text(p.roadWidth, 120), powerSanction: text(p.powerLoad, 120) }, ...terms,
    },
  });
  if (error) return { error: "Could not save your changes. Try again." };

  if ((await getFeatures()).aiScreening) { try { await screenAndStore(p.id); } catch { /* never block an edit */ } }
  updateTag("site-data");
  return { ok: true };
}
