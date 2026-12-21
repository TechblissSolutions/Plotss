"use server";

import { logServerEvent } from "@/lib/analytics/ingest";
import { revealContact, submitMarketplaceEnquiry } from "@/lib/db/contacts";
import { isDbReady } from "@/lib/db/listings";
import { getSession } from "@/lib/session";
import { createServiceClient } from "@/lib/supabase/service";
import type { EnquiryInput, EnquiryResult } from "@/lib/marketplace";
import { revalidatePath } from "next/cache";

const UUID = /^[0-9a-f-]{36}$/i;
const okId = (id: unknown): id is string => typeof id === "string" && (UUID.test(id) || /^plot-\d+$/.test(id));

export async function revealContactAction(propertyId: string) {
  const s = await getSession();
  if (!s?.canBuy) return { ok: false as const, error: "Buyer access required" };
  if (!okId(propertyId)) return { ok: false as const, error: "Invalid listing" };
  const r = await revealContact(propertyId, s);
  if (r.ok) await logServerEvent("contact_unlock", s.id, propertyId);
  return r;
}

export async function submitEnquiryAction(propertyId: string, input: EnquiryInput): Promise<EnquiryResult> {
  const s = await getSession();
  if (!s?.canBuy) return { ok: false as const, error: "Buyer access required" };
  if (!okId(propertyId)) return { ok: false as const, error: "Invalid listing" };
  const iso = (value: unknown) => value === null || (typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value)));
  if (!input || typeof input.submission !== "string" || !UUID.test(input.submission)
    || (input.type !== "visit" && input.type !== "callback") || input.consent !== true
    || typeof input.note !== "string" || input.note.trim().length < 3 || input.note.length > 1000
    || !iso(input.starts) || !iso(input.ends)
    || (input.termsVersion !== null && (!Number.isSafeInteger(input.termsVersion) || input.termsVersion < 0))) {
    return { ok: false, error: "Check the request details and confirm contact sharing." };
  }
  const r = await submitMarketplaceEnquiry(propertyId, s, input);
  if (r.ok && !r.demo) revalidatePath("/dashboard/buyer");
  return r;
}

/** Fire-and-forget page-view counter (called once per session per listing from the browser, so crawlers don't inflate it). */
export async function trackViewAction(propertyId: string) {
  if (!okId(propertyId) || !(await isDbReady())) return;
  await createServiceClient().rpc("increment_views", { p_id: propertyId });
}
