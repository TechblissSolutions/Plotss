"use server";

import { getIndustrialLandDetails } from "@/lib/db/industrial-land";
import { getListingVerification } from "@/lib/db/verification";
import { getLiveListings } from "@/lib/db/listings";
import { normalizeUuid } from "@/lib/identity/contract";
import { bay04Presentation } from "@/lib/bay04-preview";

export async function readComparisonIndustrialLand(ids: string[]) {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 3 ||
      ids.some((id) => typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))) return {};
  return getIndustrialLandDetails([...new Set(ids)]);
}

export async function readComparisonAvailability(ids: string[]) {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 3 || ids.some((id) => !normalizeUuid(id))) return null;
  const selected = [...new Set(ids)];
  const [eligible, verification] = await Promise.all([getLiveListings(undefined, selected), getListingVerification(selected, true)]);
  return { eligible: eligible.map((l) => l.id), verification };
}

export async function restoreComparison(ids: string[]) {
  if (!bay04Presentation() || !Array.isArray(ids) || ids.length < 1 || ids.length > 3 || ids.some(id => !normalizeUuid(id))) return [];
  return getLiveListings(undefined, [...new Set(ids)]);
}
