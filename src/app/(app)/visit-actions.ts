"use server";

import { revalidatePath } from "next/cache";
import { normalizeUuid } from "@/lib/identity/contract";
import { visitInstant } from "@/lib/marketplace";
import { getSession } from "@/lib/session";
import { createSessionClient } from "@/lib/supabase/server";

export async function changeVisit(_: { ok: boolean; message: string }, form: FormData) {
  const lead = normalizeUuid(form.get("lead"));
  const action = String(form.get("operation"));
  const readVersion = (field: string) => {
    const value = form.get(field);
    return typeof value === "string" && /^\d{1,9}$/.test(value) ? Number(value) : null;
  };
  const version = readVersion("version");
  if (!(await getSession()) || !lead || version === null || !["revise", "confirm", "decline", "cancel"].includes(action)) {
    return { ok: false, message: "This appointment action is unavailable." };
  }
  const date = String(form.get("date") ?? "");
  const starts = action === "revise" ? visitInstant(date, String(form.get("start") ?? "")) : null;
  const ends = action === "revise" ? visitInstant(date, String(form.get("end") ?? "")) : null;
  const client = await createSessionClient();
  const { data, error } = await client.rpc("marketplace_change_visit", {
    lead, action, version, assignment: readVersion("assignment"), starts, ends, reason: form.get("reason") || null,
  });
  for (const path of ["/dashboard/buyer", "/dashboard/seller", "/dashboard/broker"]) revalidatePath(path);
  if (error) return { ok: false, message: "This appointment action is unavailable." };
  if (data?.code === "ok") return { ok: true, message: "Visit updated." };
  if (data?.code === "conflict") return { ok: false, message: "This request changed. Review its current state before acting again." };
  if (data?.code === "time_invalid") return { ok: false, message: "Choose a future time window in India time." };
  return { ok: false, message: "Availability needs reconfirmation before this action can be completed." };
}
