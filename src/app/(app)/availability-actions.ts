"use server";

import { revalidatePath } from "next/cache";
import { normalizeUuid } from "@/lib/identity/contract";
import { getSession } from "@/lib/session";
import { getMyAvailabilityRequest } from "@/lib/db/verification";
import { createSessionClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type { EditableAreaEvidence } from "@/lib/verification";

function refreshAvailability() {
  revalidatePath("/dashboard/buyer");
  revalidatePath("/dashboard/seller");
  revalidatePath("/dashboard/broker");
  revalidatePath("/search");
}

export async function recordAvailability(input: {
  listing: string; revision: number; event: string | null; key: string; operation: "confirm" | "pause"; confirmPrice: boolean;
}) {
  if (!isSupabaseConfigured || !await getSession()) return "denied";
  const listing = normalizeUuid(input?.listing), requestKey = normalizeUuid(input?.key);
  const previous = input?.event === null ? null : normalizeUuid(input?.event);
  if (!listing || !requestKey || (input.event !== null && !previous) || !Number.isSafeInteger(input.revision) ||
    input.revision < 0 || !["confirm", "pause"].includes(input.operation) || typeof input.confirmPrice !== "boolean") return "invalid";
  const { data, error } = await (await createSessionClient()).rpc("marketplace_record_availability", {
    listing, expected_revision: input.revision, previous_event: previous, request_key: requestKey,
    operation: input.operation, confirm_price: input.confirmPrice,
  });
  if (error) return error.code === "42501" ? "denied" : "failed";
  refreshAvailability();
  return data as string;
}

export async function requestAvailability(input: { listing?: string; enquiry?: string }) {
  if (!isSupabaseConfigured || !await getSession()) return "draft";
  let lead = normalizeUuid(input?.enquiry);
  if (!lead) {
    const listing = normalizeUuid(input?.listing);
    if (!listing) return "invalid";
    lead = (await getMyAvailabilityRequest(listing))?.enquiry ?? null;
    if (!lead) return "draft";
  }
  const { data, error } = await (await createSessionClient()).rpc("marketplace_request_availability", { lead });
  if (error) return error.code === "42501" ? "denied" : "failed";
  if (data === "pending") refreshAvailability();
  return data as string;
}

export async function acceptAvailabilityQuote(enquiry: string, version: number) {
  const lead = normalizeUuid(enquiry);
  if (!lead || !Number.isSafeInteger(version) || version < 0 || !isSupabaseConfigured || !await getSession()) return "denied";
  const { data, error } = await (await createSessionClient()).rpc("marketplace_accept_updated_quote", { lead, seen_version: version });
  if (error) return error.code === "42501" ? "denied" : "failed";
  refreshAvailability();
  return data as string;
}

export async function changeAreaEvidence(listingId: string, prior: EditableAreaEvidence, path: string | null) {
  const listing = normalizeUuid(listingId);
  if (!listing || !isSupabaseConfigured || !await getSession()) return "denied";
  const { data, error } = await (await createSessionClient()).rpc("marketplace_change_area_evidence", {
    listing, kind: prior.kind, prior_document: prior.id, prior_version: prior.version, new_path: path,
  });
  if (error) return error.code === "42501" ? "denied" : "failed";
  if (data === "saved") {
    revalidatePath(`/dashboard/edit/${listing}`);
    revalidatePath(`/admin/verification`);
  }
  return data as string;
}
