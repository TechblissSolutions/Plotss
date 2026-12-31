import "server-only";
import { cache } from "react";
import { formatINR, maskName, maskPhone } from "@/lib/format";
import { createPublicClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { MOCK_BROKERS } from "@/ui/data/mockData";
import { NCR_DEMO_LISTINGS } from "@/ui/data/demoNcr";
import { cityMatches } from "./cities";
import { getFeatures } from "@/lib/features";
import { askingLabel, type AskingTerms } from "@/lib/marketplace";
import { isWarehouseRental } from "@/lib/warehouse";
import { sampleContentAllowed } from "@/lib/sample-content";
import type { Features } from "@/lib/features-shared";
import type { BrokerProfile, CityInfo, Listing, ListingCategory, VerificationDocument, ZoneType } from "@/ui/types";

/**
 * Public read model. Owner contact details NEVER appear here: names/phones are masked and the real values
 * are only returned by `revealContact` (login + rate limit). See src/lib/db/contacts.ts.
 */
export const hasServiceKey = () => Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
const db = () => (hasServiceKey() ? createServiceClient() : createPublicClient());

const LISTING_TYPE = { sale: "Buy", lease: "Lease", rent: "Rent" } as const;
const AREA_UNIT = { acre: "Acres", sqft: "Sq.Ft", sqm: "Sq.Ft", sqyd: "Sq.Ft", hectare: "Sq.Ft", local: "Sq.Ft" } as const;
const demoListings = () => sampleContentAllowed() ? NCR_DEMO_LISTINGS : [];
const DOC_STATUS = new Set(["verified", "pending", "action_required"]);

const SELECT =
  "*, city:cities(name,slug,state), category:categories(name,slug), verification_documents(*), listing_contacts(name,phone,owner_type), enquiries(count)";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;

function rowToListing(r: Row, publicListing = false): Listing {
  const d = r.details ?? {};
  const industrial = r.category?.slug === "industrial";
  const industrialPlot = industrial && (publicListing ? d.industrialPlot === true : Boolean(d.land_spec));
  const factReviewScope = industrialPlot || isWarehouseRental(r.category?.slug ?? "", r.listing_type);
  const restricted = publicListing && (industrial || isWarehouseRental(r.category?.slug ?? "", r.listing_type));
  const coordinate = (value: unknown) => value == null ? undefined : restricted ? Math.round(Number(value) * 100) / 100 : Number(value);
  const contact = Array.isArray(r.listing_contacts) ? r.listing_contacts[0] : r.listing_contacts;
  const price = Number(r.price ?? 0);
  const area = r.area_unit === "local" ? Number(d.landAreaSqft ?? 0) : Number(r.area_value ?? 0) *
    (r.area_unit === "sqm" ? 1 / 0.09290304 : r.area_unit === "sqyd" ? 9 : r.area_unit === "hectare" ? 10000 / 0.09290304 : 1);
  const unit = AREA_UNIT[r.area_unit as keyof typeof AREA_UNIT] ?? "Acres";
  const perAcre = r.area_unit === "acre" && area > 0 ? formatINR(Math.round(price / area)) + " / Acre" : "";
  const terms: AskingTerms = {
    type: r.listing_type,
    amount: r.price == null ? null : price,
    basis: r.asking_basis ?? (r.listing_type === "sale" ? "total" : "unknown"),
    period: r.billing_period ?? null,
    chargeable_sqft: r.chargeable_area_sqft == null ? null : Number(r.chargeable_area_sqft),
    version: Number(r.terms_version ?? -1),
  };
  const docs: VerificationDocument[] = (publicListing && factReviewScope ? [] : r.verification_documents ?? []).map((v: Row) => ({
    id: v.id,
    name: v.doc_type ?? "Document",
    category: v.category ?? "Verification",
    status: DOC_STATUS.has(v.status) ? v.status : "pending",
    verifiedDate: v.verified_on ?? undefined,
    documentRef: publicListing ? undefined : v.doc_ref ?? undefined,
    description: publicListing ? "" : v.description ?? "",
  }));
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    tagline: r.tagline ?? "",
    category: (r.category?.name ?? "Industrial") as ListingCategory,
    listingType: LISTING_TYPE[r.listing_type as keyof typeof LISTING_TYPE] ?? "Buy",
    zoneType: (r.zone_type ?? "Industrial (Light/Engineering)") as ZoneType,
    price,
    priceDisplay: r.listing_type === "sale" && terms.basis === "total" && terms.amount !== null
      ? formatINR(price) : askingLabel(terms),
    pricePerUnit: !industrialPlot && r.listing_type === "sale" && terms.basis === "total" ? perAcre : "",
    askingTerms: terms,
    area,
    areaUnit: unit,
    ...(industrialPlot && { industrialPlot: true }),
    ...(r.area_unit === "local" && d.landAreaSqft == null && { areaNeedsConversion: true }),
    areaDisplay: d.areaDisplay ?? `${area.toLocaleString("en-IN")} ${unit}`,
    city: d.cityLabel ?? r.city?.name ?? "",
    cityId: r.city_id ?? undefined,
    cityName: r.city?.name,
    microMarket: r.micro_market ?? "",
    state: r.city?.state ?? "",
    roadWidth: d.roadWidth ?? (r.road_width_ft ? `${r.road_width_ft} ft road` : ""),
    frontage: d.frontage ?? "",
    powerSanction: d.powerSanction ?? "",
    waterAvailability: d.waterAvailability ?? "",
    farFsi: d.farFsi ?? "",
    aiMatchScore: d.aiMatchScore ?? 0,
    matchReasons: d.matchReasons ?? [],
    verified: !(publicListing && factReviewScope) && Boolean(r.is_verified),
    verificationDate: d.verificationDate ?? "",
    ownerMaskedName: contact && !(publicListing && industrial) ? maskName(contact.name) : "Owner",
    ownerMaskedPhone: contact && !(publicListing && industrial) ? maskPhone(contact.phone) : "+91 ** *****",
    ownerFullName: "", // never sent to the browser; see revealContact()
    ownerPhone: "",
    ownerType: (contact?.owner_type ?? "Direct Owner") as Listing["ownerType"],
    brokerId: r.broker_id ?? undefined,
    plotGeometryType: d.plotGeometryType ?? "rectangular",
    fairnessRating: d.fairnessRating ?? "Fair Market",
    fairnessDelta: d.fairnessDelta ?? "",
    connectivity: d.connectivity ?? { highway: "", expresswayDistance: "", portOrRailDistance: "", airportDistance: "" },
    nearbyClusters: d.nearbyClusters ?? [],
    documents: docs,
    rawDescription: restricted ? undefined : d.rawDescription,
    aiDescription: publicListing && industrialPlot ? "Review the reported parcel, access, asking terms and documents before visiting."
      : r.ai_description ?? r.description ?? "",
    priceHistory: d.priceHistory ?? [],
    status: r.status,
    viewsCount: r.views ?? 0,
    enquiriesCount: r.enquiries?.[0]?.count ?? 0,
    createdAt: r.created_at,
    realImageUrl: r.hero_image ?? undefined,
    galleryImages: r.gallery ?? [],
    aiScreened: d.ai_screen ? Number(d.ai_screen.risk) < 40 : false,
    lat: coordinate(r.lat),
    lng: coordinate(r.lng),
  };
}

/** What the public may see depends on the launch switches: no fake "verified" when staff verification is off. */
const publicView = (l: Listing, f: Features): Listing => ({
  ...l,
  verified: f.humanReview && l.verified,
  aiScreened: f.aiScreening && Boolean(l.aiScreened),
  documents: f.collectDocuments ? l.documents : [],
});

/** Demo data with the real contact stripped, so even fallback mode cannot leak numbers to the client. */
const maskedDemo = (l: Listing): Listing => ({
  ...l,
  ownerFullName: "",
  ownerPhone: "",
  ownerMaskedName: l.ownerMaskedName || maskName(l.ownerFullName),
  ownerMaskedPhone: l.ownerMaskedPhone || maskPhone(l.ownerPhone),
});

async function fetchListings(build: (q: ReturnType<ReturnType<typeof db>["from"]>) => PromiseLike<{ data: Row[] | null; error: { message: string } | null }>) {
  const { data, error } = await build(db().from("properties") as never);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => rowToListing(row));
}

/** A configured project's errors must reach the caller. */
async function probeDb(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  const { error } = await createServiceClient().rpc("marketplace_listings", {}, { get: true }).select("id").limit(1);
  if (error) throw new Error("Supabase is unavailable or the Phase 0A migration is missing.");
  return true;
}
let readyCache: { at: number; ok: boolean } | null = null;
let pendingReady: Promise<boolean> | undefined;
export async function isDbReady(): Promise<boolean> {
  if (readyCache && Date.now() - readyCache.at < 30_000) return readyCache.ok;
  pendingReady ??= probeDb().then((ok) => {
    readyCache = { at: Date.now(), ok };
    return ok;
  }).finally(() => { pendingReady = undefined; });
  return pendingReady;
}

export async function getLiveListings(brokerId?: string, ids?: string[]): Promise<Listing[]> {
  if (ids?.length === 0) return [];
  const f = await getFeatures();
  if (!(await isDbReady())) return demoListings().filter((l) => !brokerId || l.brokerId === brokerId).map(maskedDemo).map((l) => publicView(l, f));
  const query = createServiceClient().rpc("marketplace_listings", {}, { get: true }).select(SELECT)
    .order("created_at", { ascending: false });
  if (brokerId) query.eq("broker_id", brokerId);
  if (ids) query.in("id", ids);
  const { data, error } = await query;
  if (error) throw new Error("Could not load marketplace listings.");
  const listings = (data ?? []).map((row: Row) => publicView(rowToListing(row, true), f));
  if (!ids) return listings;
  const byId = new Map<string, Listing>(listings.map((listing: Listing) => [listing.id, listing]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

export async function getHomeInventory(cities: string[], categories: string[], industrialFocus = false) {
  const limit = 3;
  const features = await getFeatures();
  const focus = ["Industrial", "Warehousing"];
  if (!isSupabaseConfigured) {
    if (!sampleContentAllowed()) return { listings: [], previewsAvailable: false, total: null, cityCounts: {}, categoryCounts: {} };
    const listings = await getLiveListings();
    return { listings: (industrialFocus ? listings.filter(listing => focus.includes(listing.category)) : listings).slice(0, limit), previewsAvailable: true, total: listings.length,
      cityCounts: Object.fromEntries(cities.map((city) => [city, listings.filter((listing) => cityMatches(listing.city, city)).length])),
      categoryCounts: Object.fromEntries(categories.map((category) => [category, listings.filter((listing) => listing.category === category).length])) };
  }

  const client = createServiceClient();
  const all = () => client.rpc('marketplace_listings', {}, { get: true });
  const counted = () => client.rpc('marketplace_listings', {}, { get: true, count: 'exact' }).select('id').limit(1);
  async function exact(query: PromiseLike<{ count: number | null; error: unknown }>) {
    const { count, error } = await query;
    return !error && count !== null && Number.isSafeInteger(count) && count >= 0 ? count : null;
  }
  async function scopedCounts(refs: { id: string; name: string }[] | null, column: 'city_id' | 'category_id') {
    const entries = await Promise.all((refs ?? []).map(async ({ id, name }) =>
      [name, await exact(counted().eq(column, id))] as const));
    return Object.fromEntries(entries.filter((entry): entry is readonly [string, number] => entry[1] !== null));
  }
  const categoryRefs = industrialFocus
    ? Promise.resolve(client.from('categories').select('id,name').in('slug', ['industrial', 'warehousing']))
    : categories.length ? Promise.resolve(client.from('categories').select('id,name').in('name', categories)) : null;
  async function loadPreviews() {
    const query = all().select('id,slug,title,price,area_unit,area_value,asking_basis,billing_period,chargeable_area_sqft,terms_version,listing_type,zone_type,hero_image,micro_market,created_at,city_id,city:cities(name,state),category:categories(name,slug),details,road_width_ft,is_verified');
    if (industrialFocus) {
      const refs = await categoryRefs;
      if (!refs?.data || refs.error) return null;
      if (!refs.data.length) return [];
      query.in('category_id', refs.data.map(({ id }) => id));
    }
    const { data, error } = await query.order('created_at', { ascending: false }).order('id').limit(limit);
    return !error && Array.isArray(data) ? data : null;
  }
  const [previewRows, total, cityRefs, categoryRows] = await Promise.all([
    loadPreviews(),
    exact(counted()),
    cities.length ? client.from('cities').select('id,name').in('name', cities) : null,
    categoryRefs,
  ]);
  const [cityCounts, categoryCounts] = await Promise.all([
    scopedCounts(cityRefs?.data ?? null, 'city_id'),
    scopedCounts(categories.length ? categoryRows?.data ?? null : null, 'category_id'),
  ]);
  const listings = (previewRows ?? []).map((row) => publicView(rowToListing(row, true), features));
  return { listings, previewsAvailable: previewRows !== null, total, cityCounts, categoryCounts };
}

export const getListingBySlug = cache(async (slug: string): Promise<Listing | null> => {
  const f = await getFeatures();
  if (!(await isDbReady())) {
    const listing = demoListings().find((l) => l.slug === slug);
    return listing ? publicView(maskedDemo(listing), f) : null;
  }
  const { data, error } = await createServiceClient().rpc("marketplace_listings", {}, { get: true }).select(SELECT)
    .eq("slug", slug).maybeSingle();
  if (error) throw new Error("Could not load the listing.");
  return data ? publicView(rowToListing(data, true), f) : null;
});

export async function getRelatedListings(listing: Listing): Promise<Listing[]> {
  const limit = 3;
  const features = await getFeatures();
  if (!(await isDbReady())) {
    const others = demoListings().filter((row) => row.id !== listing.id);
    const ordered = [...others.filter((row) => row.city === listing.city), ...others.filter((row) => row.city !== listing.city)];
    return ordered.slice(0, limit).map((row) => publicView(maskedDemo(row), features));
  }
  const read = () => createServiceClient().rpc("marketplace_listings", {}, { get: true }).select(SELECT)
    .neq("id", listing.id).order("created_at", { ascending: false });
  const near = listing.cityId ? await read().eq("city_id", listing.cityId).limit(limit) : null;
  if (near?.error) throw new Error("Could not load nearby marketplace listings.");
  const rows = near?.data ?? [];
  if (rows.length < limit) {
    const other = read().limit(limit - rows.length);
    if (listing.cityId) other.or(`city_id.neq.${listing.cityId},city_id.is.null`);
    const { data, error } = await other;
    if (error) throw new Error("Could not load related marketplace listings.");
    rows.push(...(data ?? []));
  }
  return rows.map((row: Row) => publicView(rowToListing(row, true), features));
}

export async function getAvailableListingOwner(propertyId: string) {
  const { data, error } = await createServiceClient().rpc("marketplace_listings", {}, { get: true })
    .select("title,owner_id,broker_id").eq("id", propertyId).maybeSingle();
  if (error) throw new Error("Could not check listing availability.");
  if (!data) return null;
  const owner: { title: string; owner_id: string | null; broker_id: string | null } = data;
  return owner;
}

export async function getListingsByOwner(userId: string): Promise<Listing[]> {
  if (!(await isDbReady())) return [];
  return fetchListings((q) => q.select(SELECT).eq("owner_id", userId).is("broker_id", null).order("created_at", { ascending: false }) as never);
}

/** Listings that belong to a client business (multi-staff agency account), regardless of which staff member added them. */
export async function getListingsByBroker(brokerId: string): Promise<Listing[]> {
  if (!(await isDbReady())) return [];
  return fetchListings((q) => q.select(SELECT).eq("broker_id", brokerId).order("created_at", { ascending: false }) as never);
}

export const getBrokers = cache(async (): Promise<BrokerProfile[]> => {
  const demo = sampleContentAllowed() ? MOCK_BROKERS.map((b) => ({ ...b, phone: "", email: "" })) : [];
  if (!(await isDbReady())) return demo;
  const { data, error } = await db().from("broker_profiles")
    .select("id,name,firm_name,rera_number,photo_url,years_active,verified,cities,bio,specializations")
    .eq("verified", true).eq("status", "active");
  if (error) throw new Error("Could not load broker profiles.");
  return (data ?? []).map((b: Row) => ({
    id: b.id,
    name: b.name,
    firmName: b.firm_name ?? "",
    reraNumber: b.rera_number ?? "",
    photoUrl: b.photo_url ?? undefined,
    yearsActive: b.years_active ?? 0,
    propertiesListed: 0,
    propertiesClosed: 0,
    verified: b.verified,
    rating: 0,
    reviewCount: 0,
    cities: b.cities ?? [],
    phone: "", // revealed only after login, like listing contacts
    email: "",
    bio: b.bio ?? "",
    specializations: b.specializations ?? [],
  }));
});

/** City cards: counts, average price and hubs are computed from live listings, not hard-coded marketing numbers. */
export function cityCards(listings: Listing[], cities: { name: string; state: string }[]): CityInfo[] {
  return cities.map((c) => {
    const inCity = listings.filter((l) => cityMatches(l.city, c.name));
    const acre = inCity.filter((l) => l.listingType === "Buy" && l.areaUnit === "Acres" && l.area > 0);
    const avg = acre.length ? acre.reduce((sum, l) => sum + l.price / l.area, 0) / acre.length : 0;
    const hubs = [...new Set(inCity.map((l) => l.microMarket).filter(Boolean))].slice(0, 4);
    return { name: c.name, state: c.state, plotCount: inCity.length, avgPricePerAcre: avg ? formatINR(Math.round(avg)) : "—", popularHubs: hubs };
  });
}
