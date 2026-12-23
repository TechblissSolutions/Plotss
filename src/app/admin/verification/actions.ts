"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { normalizeUuid } from "@/lib/identity/contract";
import { createSessionClient, isSupabaseConfigured } from "@/lib/supabase/server";

export async function decideListingFact(_previous: string, form: FormData): Promise<string> {
  await requireAdmin();
  if (!isSupabaseConfigured) return "A guarded database is required for fact review.";
  const listing = normalizeUuid(form.get("listing"));
  const decision = String(form.get("outcome") ?? "");
  const revision = Number(form.get("revision"));
  const previousDecision = normalizeUuid(form.get("previous"));
  const reason = String(form.get("reason") ?? "").trim();
  const expiry = String(form.get("expiry") ?? "");
  let selected: { id?: unknown; version?: unknown } | null;
  try {
    const value: unknown = JSON.parse(String(form.get("document") ?? "null"));
    selected = value && typeof value === "object" ? value : null;
  } catch { return "Select a supporting document."; }
  if (!listing || !Number.isSafeInteger(revision) || revision < 0 ||
    (decision !== "withdrawn" && !normalizeUuid(selected?.id)) ||
    !["matched", "clarify", "withdrawn"].includes(decision) || reason.length > 500 ||
    (decision !== "matched" && !reason) || (expiry && !/^\d{4}-\d\d-\d\d$/.test(expiry))) {
    return "Check the review decision, document, date and reason.";
  }
  const { data, error } = await (await createSessionClient()).rpc("marketplace_review_fact", {
    listing, revision, document: normalizeUuid(selected?.id), expected_evidence: selected?.version ?? null,
    previous_decision: previousDecision, outcome: decision, private_reason: reason,
    evidence_expires: expiry ? `${expiry}T23:59:59.999+05:30` : null,
  });
  if (error || data !== "ok") return data === "conflict"
    ? "The listing, evidence or latest decision changed. Reload before reviewing it again."
    : "The decision was not saved. Check permission, evidence and reason.";
  revalidatePath("/admin/verification");
  revalidatePath("/search");
  return "Fact review saved.";
}

export async function updateAvailabilityPolicy(_previous: string, form: FormData): Promise<string> {
  await requireAdmin();
  if (!isSupabaseConfigured) return "A guarded database is required for availability settings.";
  const days = Number(form.get("days"));
  if (!Number.isInteger(days) || days < 1 || days > 30) return "Enter between 1 and 30 elapsed days.";
  const { error } = await (await createSessionClient()).rpc("marketplace_availability_policy", { days });
  if (error) return "The availability setting could not be saved.";
  revalidatePath("/admin/settings");
  revalidatePath("/search");
  return "Availability period saved.";
}
