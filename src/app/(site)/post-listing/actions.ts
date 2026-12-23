"use server";

import { isBilledArea, isWarehouseAmount, isWarehouseRental, readWarehouseFacts } from "@/lib/warehouse";
import { landBaseRupees, readIndustrialLand } from "@/lib/industrial-land";
import type { TransactionType } from "@/lib/marketplace";

import { screenAndStore } from "@/lib/ai/screen";
import { logServerEvent } from "@/lib/analytics/ingest";
import { getFeatures } from "@/lib/features";
import { isDbReady } from "@/lib/db/listings";
import { notify } from "@/lib/notify";
import { rateLimitDb } from "@/lib/rate-limit";
import { getSession } from "@/lib/session";
import { publicSupabaseConfig } from "@/lib/supabase/public-config";
import { createServiceClient } from "@/lib/supabase/service";
import { createSessionClient } from "@/lib/supabase/server";
import type { SubmitPayload } from "@/ui/screens/PostPropertyScreen";

export type Uploaded = { attempt?: string; photos: string[]; docs: { name: string; path: string }[] };

const LISTING_TYPE: Record<string, TransactionType> = { Buy: "sale", Lease: "lease", Rent: "rent" };
const CATEGORIES = ["industrial", "warehousing", "commercial", "residential"];
const slugify = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export async function abandonListingUpload(attempt: string): Promise<{ slug?: string }> {
  const s = await getSession();
  if (!s || !uuid.test(attempt) || !(await isDbReady())) return {};
  const svc = createServiceClient();
  const { data, error } = await svc.rpc("marketplace_abandon_listing_upload", { actor: s.id, attempt });
  if (error || !data) return {};
  if (typeof data.slug === "string") return { slug: data.slug };
  const objects = (data.objects ?? []) as { bucket: string; path: string }[];
  for (const bucket of ["listing-photos", "listing-docs"]) {
    const names = objects.filter((file) => file.bucket === bucket && file.path.startsWith(`${s.id}/listing-${attempt}/`)).map((file) => file.path);
    if (names.length) await svc.storage.from(bucket).remove(names);
  }
  return {};
}

export async function submitListingAction(p: SubmitPayload, uploaded: Uploaded): Promise<{ error: string } | { slug: string }> {
  const s = await getSession();
  if (!s) return { error: "Sign in to submit your listing" };
  const saveDraft = p.saveDraft === true;
  const agencyListing = s.agencyPermissions
    ? p.listingScope === "agency" || (p.listingScope === undefined && !s.canSell && Boolean(s.agencyInventory))
    : s.isBrokerStaff;
  if (agencyListing ? !s.brokerId || s.agencyInventory === false : !s.canSell) {
    return { error: "Your account does not have permission to submit this listing." };
  }
  if (!(await rateLimitDb(`post:${s.id}`, 10, 24 * 3600_000))) return { error: "You have reached today's limit for new listings." };

  const transaction = LISTING_TYPE[p.listingType];
  if (!transaction) return { error: "Choose Sale, Rent or Lease." };
  const category = slugify(p.category);
  const land = p.industrialLand === undefined ? undefined : readIndustrialLand(p.industrialLand, transaction);
  if (land === null || ((land || p.confirmLandAvailability) && category !== "industrial")) return { error: "Check the industrial plot terms and measurements." };
  const area = land ? Number(land.offered.value) : Number(p.area);
  const areaUnit = land?.offered.unit ?? (p.areaUnit === "sqft" ? "sqft" : "acre");
  const price = land ? landBaseRupees(land) : transaction === "sale" ? Math.round(Number(p.price) * 1e7) : Number(p.price);
  const basis = !land && p.askingBasis === "per_sqft" && transaction !== "sale" ? "per_sqft" : "total";
  const period = transaction === "sale" ? null : land ? land.price.period : p.billingPeriod;
  const warehouse = isWarehouseRental(p.category, transaction);
  const facts = warehouse ? readWarehouseFacts(p.warehouse ?? {}) : undefined;
  if (warehouse && (!facts || !isWarehouseAmount(p.price) || (p.chargeableAreaSqft && !isBilledArea(p.chargeableAreaSqft)))) {
    return { error: "Check the warehouse measurements and charges." };
  }
  const chargeable = basis === "per_sqft" || (warehouse && p.chargeableAreaSqft) ? Number(p.chargeableAreaSqft) : null;
  if (!(area > 0 && area < 1e9)) return { error: "Enter a valid listing area." };
  if (!(Number(price) > 0 && Number(price) < 1e12) || (transaction !== "sale" && period !== "month" && period !== "year") ||
    (chargeable !== null && !(chargeable > 0 && chargeable < 1e9))) {
    return { error: "Check the asking price, billing period and chargeable area." };
  }
  if (!CATEGORIES.includes(category)) return { error: "Choose a category" };
  const city = text(p.city, 60), micro = land ? land.estate ?? "" : text(p.microMarket, 120);
  if (!city) return { error: "City is required" };
  const phone = "+91" + String(p.contactPhone ?? "").replace(/\D/g, "").slice(-10);
  if (phone.length !== 13) return { error: "Enter a valid 10-digit contact number" };
  const lat = Number(p.lat), lng = Number(p.lng);
  const hasPin = Number.isFinite(lat) && Number.isFinite(lng) && p.lat !== null && lat >= 6 && lat <= 38 && lng >= 68 && lng <= 98;

  if (!(await isDbReady().catch(() => false))) return { error: "Listing storage is unavailable. Keep this form open and try again shortly." };

  const svc = createServiceClient();

  // Only accept files that were uploaded into this user's own folders.
  const base = `${publicSupabaseConfig?.url}/storage/v1/object/public/listing-photos/${s.id}/`;
  const photos = (uploaded?.photos ?? []).filter((u) => typeof u === "string" && u.startsWith(base)).slice(0, 6);
  const docFiles = (uploaded?.docs ?? []).filter((d) => typeof d.path === "string" && d.path.startsWith(`${s.id}/`)).slice(0, 10);

  const [{ data: cityRow }, { data: catRow }] = await Promise.all([
    svc.from("cities").select("id,active,name").eq("slug", slugify(city.split("/")[0])).maybeSingle(),
    svc.from("categories").select("id").eq("slug", category).maybeSingle(),
  ]);
  const brokerId = agencyListing ? s.brokerId ?? null : null;
  if (brokerId && s.agencyPermissions) {
    const client = await createSessionClient();
    const { data } = await client.rpc("is_broker_staff_for", { target_broker: brokerId });
    if (data !== true) return { error: "Agency inventory access is unavailable." };
  }
  if (!cityRow || !catRow || cityRow.active === false) return { error: `Choose a supported city and property category.` };

  const title = land ? `Industrial plot in ${cityRow.name}`
    : `${area} ${areaUnit === "sqft" ? "sq ft" : "acre"} ${warehouse ? "warehouse" : `${p.category.toLowerCase()} land`} in ${micro || city.split("/")[0].trim()}`;
  const slug = `${slugify(title)}-${Date.now().toString(36)}`;
  const description = text(p.description, 4000);

  const listing = {
    title, slug, description, listing_type: transaction, category_id: catRow.id, city_id: cityRow.id,
    micro_market: micro, price, area_value: area, area_unit: areaUnit, zone_type: land ? "Needs confirmation" : text(p.zoneType, 80),
    broker_id: brokerId, lat: hasPin ? lat : null, lng: hasPin ? lng : null,
    details: { ...(land ? { land_spec: land } : {
      cityLabel: city,
      roadWidth: text(p.roadWidth, 120), powerSanction: text(p.powerLoad, 120), rawDescription: text(p.rawText, 2000),
      ...(facts ? { warehouse_spec: facts } : {}),
    }) },
  };
  const features = await getFeatures();
  const wanted = (features.collectDocuments ? p.docs ?? [] : []).slice(0, 10).map((d) => text(d.name, 120)).filter(Boolean);
  if (photos.length !== (uploaded.photos?.length ?? 0) || docFiles.length !== (uploaded.docs?.length ?? 0) ||
    docFiles.some((file) => !wanted.includes(file.name))) return { error: "Some listing files could not be verified." };
  const documents = wanted.map((name) => ({ name, path: docFiles.find((file) => file.name === name)?.path ?? null }));
  const writer = saveDraft ? "marketplace_save_listing_draft" : land ? "marketplace_save_industrial_land" : "marketplace_save_listing";
  const { data: prop, error } = await svc.rpc(writer, {
    actor: s.id, listing: null, attempt: uploaded.attempt, data: {
      ...listing, asking_basis: basis, billing_period: period, chargeable_area_sqft: chargeable,
      ...(!saveDraft && warehouse && p.confirmWarehouseAvailability === true ? { warehouse_confirm_availability: true } : {}),
      ...(!saveDraft && land && p.confirmLandAvailability === true ? { land_confirm_availability: true } : {}),
    }, phone, photos, documents,
  });
  if (error?.code === "PGRST202") return { error: "Listing submission needs the marketplace workflow migration." };
  if (error || !prop) return { error: "Could not save your listing and files. Try again." };
  if (saveDraft && prop.status !== "draft") return { error: "This listing is already submitted or could not be saved as a draft. Check your dashboard." };
  if (saveDraft || prop.replayed) return { slug: prop.slug };
  if (features.aiScreening) { try { await screenAndStore(prop.id); } catch { /* screening must never block a submission */ } }
  await logServerEvent("listing_submitted", s.id, slug);
  await notify({ userId: s.id, title: "Listing submitted for review", body: `"${title}" was received. We review new listings before they go live.`, link: "/dashboard/seller" });
  return { slug: prop.slug };
}
