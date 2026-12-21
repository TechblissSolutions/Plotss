import "server-only";
import { createSessionClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { BillingPeriod, TransactionType } from "@/lib/marketplace";

export type BuyerRequirement = {
  city: string;
  category: string;
  transaction: TransactionType | "";
  period: BillingPeriod | null;
  maxBudgetCr: number | null;
  minAreaSqft: number | null;
  maxAreaSqft: number | null;
};

export const emptyRequirement: BuyerRequirement = {
  city: "", category: "", transaction: "", period: null, maxBudgetCr: null, minAreaSqft: null, maxAreaSqft: null,
};

export async function buyerRequirement(id: string) {
  const client = await createSessionClient();
  const { data, error } = await client.from("buyer_requirements").select("*").eq("user_id", id).maybeSingle();
  if (error) throw new Error("Could not load your buyer requirement.");
  if (data) {
    return { requirement: {
      city: data.city ?? "", category: data.category ?? "", transaction: data.transaction_type ?? "",
      period: data.budget_period ?? null, maxBudgetCr: data.max_budget_cr == null ? null : Number(data.max_budget_cr),
      minAreaSqft: data.min_area_sqft == null ? null : Number(data.min_area_sqft),
      maxAreaSqft: data.max_area_sqft == null ? null : Number(data.max_area_sqft),
    } as BuyerRequirement, prior: null };
  }
  // A legacy preference is an optional draft. An absent row can also mean a
  // previous deletion, so it never participates in matching on its own.
  const auth = await createServiceClient().auth.admin.getUserById(id);
  const old = auth.data.user?.user_metadata?.requirement as Partial<BuyerRequirement> | undefined;
  const prior = old && typeof old === "object" ? {
    ...emptyRequirement, city: typeof old.city === "string" ? old.city.slice(0, 60) : "",
    category: typeof old.category === "string" ? old.category.slice(0, 30) : "",
    maxBudgetCr: typeof old.maxBudgetCr === "number" && old.maxBudgetCr > 0 ? old.maxBudgetCr : null,
    transaction: "sale" as const,
  } : null;
  return { requirement: emptyRequirement, prior };
}
