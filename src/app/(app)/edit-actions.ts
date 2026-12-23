"use server";

import { updateTag } from "next/cache";
import { screenAndStore } from "@/lib/ai/screen";
import { getFeatures } from "@/lib/features";
import { isDbReady } from "@/lib/db/listings";
import { canManageListing } from "@/lib/listing-access";
import { rateLimitDb } from "@/lib/rate-limit";
import { getSession } from "@/lib/session";
import { createServiceClient } from "@/lib/supabase/service";
import { isBilledArea, isWarehouseAmount, isWarehouseRental, readWarehouseFacts, type WarehouseFacts } from "@/lib/warehouse";
import { landBaseRupees, readIndustrialLand, type IndustrialLand } from "@/lib/industrial-land";
import type { TransactionType } from "@/lib/marketplace";

export type EditPayload = {
  id: string; description: string; priceCr: string; area: string; microMarket: string;
  roadWidth: string; powerLoad: string; contactPhone: string; lat: number | null; lng: number | null;
  askingBasis?: "total" | "per_sqft"; billingPeriod?: "month" | "year" | ""; chargeableAreaSqft?: string;
  warehouse?: WarehouseFacts; confirmWarehouseAvailability?: boolean;
  industrialLand?: IndustrialLand; confirmLandAvailability?: boolean;
  saveDraft?: boolean;
};

const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

/** The owner edits a listing. Any edit sends it back to review so nothing unchecked goes live. */
export async function updateListingAction(p: EditPayload): Promise<{ error: string } | { ok: true }> {
  const s = await getSession();
  if (!s) return { error: "Sign in again to save your changes." };
  if (!/^[0-9a-f-]{36}$/i.test(p.id) || !(await isDbReady())) return { error: "Listing not found." };
  if (!(await rateLimitDb(`edit:${s.id}`, 30, 3600_000))) return { error: "Too many edits. Try again in a while." };

  const svc = createServiceClient();
  const { data: cur } = await svc.from("properties").select("id,owner_id,broker_id,status,listing_type,price,chargeable_area_sqft,details,category:categories(slug)").eq("id", p.id).maybeSingle();
  if (!cur || !canManageListing(s, cur)) return { error: "You can only edit your own listings." };
  if (cur.status === "sold") return { error: "A sold listing cannot be edited." };
  const saveDraft = p.saveDraft === true;
  if (saveDraft && cur.status !== "draft") return { error: "This listing is no longer a draft. Reload to check its current status." };

  const category = Array.isArray(cur.category) ? cur.category[0] : cur.category;
  const land = p.industrialLand === undefined ? undefined : readIndustrialLand(p.industrialLand, cur.listing_type as TransactionType);
  if (land === null || Boolean(cur.details?.land_spec) !== Boolean(land) ||
      ((land || p.confirmLandAvailability) && category?.slug !== "industrial")) return { error: "Check the industrial plot terms and measurements." };
  const area = land ? Number(land.offered.value) : Number(p.area);
  const price = land ? Number(landBaseRupees(land)) : Number(p.priceCr) * (cur.listing_type === "sale" ? 1e7 : 1);
  if (!(area > 0 && area < 1e9)) return { error: "Enter a valid area." };
  if (!(price > 0 && price < 1e12)) return { error: "Enter a valid asking price." };
  const warehouse = isWarehouseRental(category?.slug ?? "", cur.listing_type);
  const facts = p.warehouse === undefined ? undefined : readWarehouseFacts(p.warehouse);
  const previousBilled = cur.chargeable_area_sqft == null ? null : Number(cur.chargeable_area_sqft);
  const billed = p.chargeableAreaSqft ? Number(p.chargeableAreaSqft) : null;
  const updateBilled = warehouse && p.chargeableAreaSqft !== undefined && billed !== previousBilled;
  if (facts === null || (!warehouse && (facts || p.confirmWarehouseAvailability)) || (warehouse &&
      ((price !== Number(cur.price) && !isWarehouseAmount(p.priceCr)) ||
        (updateBilled && billed !== null && !isBilledArea(p.chargeableAreaSqft))))) {
    return { error: "Check the warehouse measurements and charges." };
  }
  const phone = "+91" + String(p.contactPhone ?? "").replace(/\D/g, "").slice(-10);
  if (phone.length !== 13) return { error: "Enter a valid 10-digit contact number." };
  const lat = Number(p.lat), lng = Number(p.lng);
  const hasPin = p.lat !== null && p.lng !== null && Number.isFinite(lat) && Number.isFinite(lng) && lat >= 6 && lat <= 38 && lng >= 68 && lng <= 98;
  const description = text(p.description, 4000);
  const micro = land ? land.estate ?? "" : text(p.microMarket, 120);
  const terms = cur.listing_type !== "sale" && p.askingBasis && p.billingPeriod ? {
    asking_basis: p.askingBasis, billing_period: p.billingPeriod,
    ...(!warehouse && { chargeable_area_sqft: p.askingBasis === "per_sqft" ? Number(p.chargeableAreaSqft) : null }),
  } : {};
  const writer = saveDraft ? "marketplace_save_listing_draft" : land ? "marketplace_save_industrial_land" : "marketplace_save_listing";
  const { data: saved, error } = await svc.rpc(writer, {
    actor: s.id, listing: p.id, attempt: null, phone, data: {
      description, price, area_value: area, micro_market: micro, lat: hasPin ? lat : null, lng: hasPin ? lng : null,
      details: land ? { land_spec: land } : { roadWidth: text(p.roadWidth, 120),
        powerSanction: text(p.powerLoad, 120), ...(facts ? { warehouse_spec: facts } : {}) }, ...terms,
      ...(updateBilled && { chargeable_area_sqft: billed }),
      ...(!saveDraft && warehouse && p.confirmWarehouseAvailability === true ? { warehouse_confirm_availability: true } : {}),
      ...(!saveDraft && land && p.confirmLandAvailability === true ? { land_confirm_availability: true } : {}),
    },
  });
  if (error || (saveDraft && saved?.status !== "draft")) return { error: "Could not save your changes. Try again." };

  if (!saveDraft && (await getFeatures()).aiScreening) { try { await screenAndStore(p.id); } catch { /* never block an edit */ } }
  updateTag("site-data");
  return { ok: true };
}
