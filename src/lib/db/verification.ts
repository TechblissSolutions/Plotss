import "server-only";
import { createSessionClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { AvailabilityRequest, AvailabilityWorkspace, EditableAreaEvidence, FactReviewWorkspace, ListingVerification } from "@/lib/verification";

export async function getListingVerification(ids: string[], includeFact = false): Promise<Record<string, ListingVerification>> {
  if (!isSupabaseConfigured || ids.length === 0) return {};
  const client = createServiceClient();
  const args = { selected: ids, include_fact: includeFact };
  let { data, error } = await client.rpc("marketplace_verification_observations", args);
  if (error?.code === "PGRST202") ({ data, error } = await client.rpc("marketplace_verification_summaries", args));
  if (error?.code === "PGRST202") return {};
  if (error) throw new Error("Could not load property availability.");
  return Object.fromEntries((data as (ListingVerification & { check_at?: string | null })[]).map(({ check_at, ...row }) => [row.id, { ...row, checkAt: check_at }]));
}

export async function getAvailabilityWorkspace(): Promise<AvailabilityWorkspace[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await (await createSessionClient()).rpc("marketplace_availability_workspace");
  if (error?.code === "PGRST202") return [];
  if (error) throw new Error("Could not load availability management.");
  return data as AvailabilityWorkspace[];
}

export async function getMyAvailabilityRequest(listing: string): Promise<{ enquiry: string; request: AvailabilityRequest | null } | null> {
  const { data, error } = await (await createSessionClient()).rpc("marketplace_my_availability_request", { listing });
  if (error?.code === "PGRST202") return null;
  if (error) throw new Error("Could not read your availability request.");
  return data;
}

export async function getFactReviewWorkspace(listing: string): Promise<FactReviewWorkspace | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await (await createSessionClient()).rpc("marketplace_fact_review_workspace", { listing });
  if (error?.code === "PGRST202") return null;
  if (error) throw new Error("Could not load the fact review.");
  return data as FactReviewWorkspace | null;
}

export async function getEditableAreaEvidence(listing: string): Promise<EditableAreaEvidence[]> {
  const { data, error } = await (await createSessionClient()).rpc("marketplace_editable_area_evidence", { listing });
  if (error?.code === "PGRST202") return [];
  if (error) throw new Error("Could not load supporting area documents.");
  return data as EditableAreaEvidence[];
}

export async function getAvailabilityPolicy(): Promise<number | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await (await createSessionClient()).rpc("marketplace_availability_policy", {});
  if (error?.code === "PGRST202") return null;
  if (error) throw new Error("Could not load the availability policy.");
  return typeof data === "number" ? data : null;
}

export async function getListingNotice(slug: string): Promise<"paused" | "closed" | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await createServiceClient().rpc("marketplace_listing_notice", { listing_slug: slug });
  if (error?.code === "PGRST202") return null;
  if (error) throw new Error("Could not load the listing notice.");
  return data === "paused" || data === "closed" ? data : null;
}
