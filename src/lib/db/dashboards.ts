import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import { createSessionClient } from "@/lib/supabase/server";
import type { Session } from "@/lib/types";
import { getFeatures } from "@/lib/features";
import { buyerEnquiries, scopedLeadInbox, unlockedContacts, unlockedPropertyIds, unlocksUsedToday } from "./contacts";
import { buyerRequirement, emptyRequirement } from "./requirements";
import { comparableAskingAmount } from "@/lib/marketplace";
import { getCities } from "./cities";
import { getLiveListings, getListingsByBroker, getListingsByOwner, isDbReady } from "./listings";
import { listingQuality, type Quality } from "@/lib/listing-quality";
import type { Listing } from "@/ui/types";
import { getListingVerification } from "./verification";

export type SellerListing = Listing & { statusRaw: string; reviewNote: string; unlocks: number; enquiries: number; saves: number; quality: Quality };

async function withStats(listings: Listing[], userId: string): Promise<SellerListing[]> {
  if (!listings.length || !(await isDbReady())) return listings.map((l) => ({ ...l, statusRaw: l.status, reviewNote: "", unlocks: 0, enquiries: 0, saves: 0, quality: listingQuality(l) }));
  const svc = createServiceClient();
  const ids = listings.map((l) => l.id);
  const [{ data: props }, { data: enq }, { data: saved }] = await Promise.all([
    svc.from("properties").select("id,status,details").eq("owner_id", userId),
    svc.from("enquiries").select("property_id,kind").in("property_id", ids),
    svc.from("saved_listings").select("property_id").in("property_id", ids),
  ]);
  const raw = new Map((props ?? []).map((p) => [p.id as string, p]));
  const count = (rows: { property_id: string; kind?: string }[] | null, id: string, kind?: string) => (rows ?? []).filter((r) => r.property_id === id && (!kind || r.kind === kind)).length;
  return listings.map((l) => {
    const p = raw.get(l.id);
    return {
      ...l,
      statusRaw: (p?.status as string) ?? l.status,
      reviewNote: String((p?.details as { review_note?: string } | null)?.review_note ?? ""),
      unlocks: count(enq, l.id, "unlock"), enquiries: count(enq, l.id, "enquiry"), saves: count(saved, l.id),
      quality: listingQuality(l),
    };
  });
}

export type BuyerContacted = Listing & { contact: { name: string; phone: string } | null };
export async function buyerData(s: Session) {
  const [ids, used, features, cities, enquiries, ready] = await Promise.all([
    unlockedPropertyIds(s.id), unlocksUsedToday(s.id), getFeatures(), getCities(), buyerEnquiries(), isDbReady(),
  ]);
  const seen = new Set(ids);

  let savedIds: string[] = [];
  let preferences: Awaited<ReturnType<typeof buyerRequirement>> = { requirement: emptyRequirement, prior: null };
  let unavailableSaved: { id: string; title: string }[] = [];
  let contacts = new Map<string, { name: string; phone: string }>();
  let suggestedIds: string[] | null = null;
  let live: Listing[] = [];
  if (ready) {
    const svc = createServiceClient();
    const [sv, u, recommended] = await Promise.all([
      svc.from("saved_listings").select("property_id").eq("user_id", s.id),
      buyerRequirement(s.id),
      createSessionClient().then((client) => client.rpc("marketplace_legacy_suggestions")),
    ]);
    if (recommended.error && recommended.error.code !== "PGRST202") throw new Error("Could not load your recommendations.");
    if (!recommended.error) suggestedIds = recommended.data as string[];
    savedIds = (sv.data ?? []).map((r) => r.property_id as string);
    preferences = u;
    // Older installations retain their original recommendation results until they apply Phase 2.
    if (suggestedIds === null) live = await getLiveListings();
    else {
      const selected = [...new Set([...ids, ...savedIds, ...suggestedIds])];
      live = (await Promise.all(Array.from({ length: Math.ceil(selected.length / 24) },
        (_, index) => getLiveListings(undefined, selected.slice(index * 24, index * 24 + 24))))).flat();
    }
    const hidden = savedIds.filter((id) => !live.some((l) => l.id === id));
    if (hidden.length) {
      const { data } = await svc.from("properties").select("id,title").in("id", hidden);
      unavailableSaved = data ?? [];
    }
    contacts = await unlockedContacts(live.filter((listing) => seen.has(listing.id)).map((listing) => listing.id));
  } else live = await getLiveListings();

  const { requirement, prior } = preferences;
  const hasRequirement = Boolean(requirement.city || requirement.category || requirement.transaction ||
    requirement.maxBudgetCr !== null || requirement.minAreaSqft !== null || requirement.maxAreaSqft !== null);
  const matches = suggestedIds ? suggestedIds.flatMap((id) => live.filter((listing) => listing.id === id)) : live.filter((l) => {
    if (!hasRequirement) return !seen.has(l.id);
    if (requirement.city && (l.cityName ?? l.city) !== requirement.city) return false;
    if (requirement.category && l.category !== requirement.category) return false;
    if (requirement.transaction && l.askingTerms?.type !== requirement.transaction) return false;
    const sqft = l.area * (l.areaUnit === "Acres" ? 43560 : l.areaUnit === "Guntas" ? 1089 : 1);
    if (l.areaNeedsConversion && (requirement.minAreaSqft !== null || requirement.maxAreaSqft !== null)) return false;
    if ((requirement.minAreaSqft !== null && sqft < requirement.minAreaSqft) ||
      (requirement.maxAreaSqft !== null && sqft > requirement.maxAreaSqft)) return false;
    if (requirement.maxBudgetCr === null) return true;
    const comparable = l.askingTerms && comparableAskingAmount(l.askingTerms, requirement.period);
    return comparable != null && comparable <= requirement.maxBudgetCr * 1e7;
  });

  const contacted = live.filter((l) => seen.has(l.id));
  const saved = live.filter((l) => savedIds.includes(l.id));
  const suggested = matches.slice(0, 6);
  const verificationIds = [...new Set([...contacted, ...saved, ...suggested].map((l) => l.id))];
  const verification = Object.assign({}, ...await Promise.all(Array.from({ length: Math.ceil(verificationIds.length / 24) },
    (_, i) => getListingVerification(verificationIds.slice(i * 24, i * 24 + 24)))));
  const withVerification = (l: Listing): Listing => verification[l.id] ? { ...l, verification: verification[l.id] } : l;
  return {
    contacted: contacted.map((l) => ({ ...withVerification(l), contact: contacts.get(l.id) ?? null })) as BuyerContacted[],
    saved: saved.map(withVerification),
    matches: suggested.map(withVerification),
    hasRequirement,
    requirement,
    prior,
    enquiries,
    unavailableSaved,
    cities: cities.map((c) => c.name),
    unlocksLeft: Math.max(0, features.unlockLimitPerDay - used),
    unlockLimit: features.unlockLimitPerDay,
  };
}

async function personalInbox(account: string) {
  return await isDbReady() ? scopedLeadInbox(null, account) : [];
}

export async function sellerData(s: Session) {
  const [base, leads] = await Promise.all([getListingsByOwner(s.id), personalInbox(s.id)]);
  return { listings: await withStats(base, s.id), leads };
}

/** A signed-in broker either manages a client business (assigned by admin, s.brokerId set) or is a self-registered
 * independent broker (own broker_profiles row keyed by user_id). Either way the dashboard also shows anything they
 * personally own directly (owner_id), so nothing they list themselves gets lost. */
export async function brokerData(s: Session) {
  const [ownListings, ownLeads] = await Promise.all([getListingsByOwner(s.id), personalInbox(s.id)]);
  let profile: { id: string; name: string; firm_name: string | null; rera_number: string | null; verified: boolean } | null = null;
  let listings = ownListings;
  let leads = ownLeads;
  if (await isDbReady()) {
    const svc = createServiceClient();
    if (s.brokerId) {
      const [{ data }, clientListings, clientLeads] = await Promise.all([
        svc.from("broker_profiles").select("id,name,firm_name,rera_number,verified").eq("id", s.brokerId).maybeSingle(),
        s.agencyInventory ? getListingsByBroker(s.brokerId) : Promise.resolve([]),
        s.agencyPermissions ? scopedLeadInbox(s.brokerId) : Promise.resolve([]),
      ]);
      profile = data;
      const seen = new Set(clientListings.map((l) => l.id));
      listings = [...clientListings, ...ownListings.filter((l) => !seen.has(l.id))];
      const seenLeads = new Set(clientLeads.map((l) => l.id));
      leads = [...clientLeads, ...ownLeads.filter((l) => !seenLeads.has(l.id))];
    } else {
      const { data } = await svc.from("broker_profiles").select("id,name,firm_name,rera_number,verified").eq("user_id", s.id).maybeSingle();
      profile = data;
    }
  }
  return { listings, leads, profile };
}
