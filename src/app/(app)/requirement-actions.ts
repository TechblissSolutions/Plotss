"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { buyerRequirement } from "@/lib/db/requirements";
import { createSessionClient } from "@/lib/supabase/server";
import { isDbReady } from "@/lib/db/listings";

export async function saveRequirement(form: FormData) {
  const s = await getSession();
  if (!s?.canBuy || !(await isDbReady())) return { ok: false, message: "Saving requirements is available for signed-in buyers on the live database." };
  const clear = form.get("operation") === "clear";
  const value = (name: string, limit: number) => clear ? "" : String(form.get(name) ?? "").trim().slice(0, limit);
  const number = (name: string) => {
    const raw = value(name, 24);
    return raw === "" ? null : /^\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : NaN;
  };
  const transaction = value("transaction", 8) || null;
  const period = transaction === "rent" || transaction === "lease" ? value("period", 8) || null : null;
  const budget = number("budget");
  const min = number("minArea");
  const max = number("maxArea");
  if ((transaction !== null && !["sale", "rent", "lease"].includes(transaction)) ||
    (period !== null && !["month", "year"].includes(period)) ||
    (budget !== null && (!transaction || budget <= 0 || (transaction !== "sale" && !period))) ||
    [budget, min, max].some((item) => item !== null && (!Number.isFinite(item) || item < 0 || item > 1e10)) ||
    (min !== null && max !== null && min > max)) {
    return { ok: false, message: "Check the area range and select the transaction and billing period for your budget." };
  }
  const row = {
    user_id: s.id, city: value("city", 60) || null, category: value("category", 30) || null,
    max_budget_cr: budget === null ? null : transaction === "sale" ? budget : budget / 1e7,
    min_area_sqft: min, max_area_sqft: max, transaction_type: transaction, budget_period: period,
  };
  const client = await createSessionClient();
  let { error } = await client.from("buyer_requirements").upsert(row, { onConflict: "user_id" });
  if (error?.code === "PGRST204" && (!transaction || transaction === "sale")) {
    const { transaction_type: _type, budget_period: _period, ...legacy } = row;
    void _type;
    void _period;
    ({ error } = await client.from("buyer_requirements").upsert(legacy, { onConflict: "user_id" }));
  }
  if (error) return { ok: false, message: "Could not save your requirement. Try again." };
  revalidatePath("/dashboard/buyer");
  return { ok: true, message: clear ? "Requirement cleared." : "Requirement saved." };
}

export async function loadRequirement() {
  const s = await getSession();
  if (!s?.canBuy || !(await isDbReady())) return null;
  return (await buyerRequirement(s.id)).requirement;
}
