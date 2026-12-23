"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { createSessionClient } from "@/lib/supabase/server";
import { normalizeUuid } from "@/lib/identity/contract";
import { matchingResults, matchingWorkspace } from "@/lib/db/matching";
import { getLiveListings } from "@/lib/db/listings";
import { getListingVerification, getMyAvailabilityRequest } from "@/lib/db/verification";
import { getWarehouseDetails } from "@/lib/db/warehouse";
import { getIndustrialLandDetails } from "@/lib/db/industrial-land";
import { isWarehouseRental } from "@/lib/warehouse";
import type { MatchQuery, MatchSpec, SavedMatch } from "@/lib/matching";

export async function readPropertyMatches(query: MatchQuery) {
  return matchingResults(query);
}

export async function readMatchChoices() {
  if (!(await getSession())?.canBuy) return [];
  return (await matchingWorkspace(true)).saved.filter((item) => item.active).map(({ id, name }) => ({ id, name }));
}

export async function readListingObservation(listingId: string) {
  const id = normalizeUuid(listingId);
  if (!id) return null;
  return (await getListingVerification([id], true))[id] ?? null;
}

export async function writeMatchRequirement(input: {
  operation: "save" | "pause" | "resume" | "remove"; current?: Pick<SavedMatch, "id" | "revision">; name?: string; spec?: MatchSpec;
}) {
  const session = await getSession();
  if (!session?.canBuy || !input) return null;
  const id = normalizeUuid(input.current?.id);
  if ((input.current && (!id || !Number.isSafeInteger(input.current.revision))) ||
    (input.name && input.name.length > 80) || (input.spec && JSON.stringify(input.spec).length > 8000)) return null;
  const { data, error } = await (await createSessionClient()).rpc("marketplace_change_match_requirement", {
    target: id, expected: input.current?.revision ?? null, operation: input.operation,
    title: input.name ?? null, criteria: input.spec ?? null,
  });
  if (error || typeof data !== "string") return null;
  revalidatePath("/match");
  revalidatePath("/dashboard/buyer");
  return { id: data, ...(await matchingWorkspace(true)) };
}

export async function openMatchedEnquiry(listingId: string, expectedTerms: number) {
  const id = normalizeUuid(listingId);
  if (!id || !Number.isSafeInteger(expectedTerms) || !(await getSession())?.canBuy) return null;
  const [listing] = await getLiveListings(undefined, [id]);
  if (!listing) return null;
  const [own, warehouse, land] = await Promise.all([
    getMyAvailabilityRequest(id),
    isWarehouseRental(listing.category, listing.listingType) ? getWarehouseDetails([id]).then((data) => data[id]) : undefined,
    listing.industrialPlot ? getIndustrialLandDetails([id]).then((data) => data[id]) : undefined,
  ]);
  const askingTerms = land?.terms ?? warehouse?.terms ?? listing.askingTerms;
  if (!askingTerms || askingTerms.version !== expectedTerms) return null;
  return { offer: { id, title: listing.title, priceDisplay: listing.priceDisplay, askingTerms }, warehouse, own,
    recipient: listing.brokerId ? 'the agency teammate handling this request' : listing.ownerMaskedName || undefined };
}
