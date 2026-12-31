"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { isDbReady } from "@/lib/db/listings";
import { getSession } from "@/lib/session";
import { createServiceClient } from "@/lib/supabase/service";
import { createSessionClient } from "@/lib/supabase/server";
import { clerkRuntime } from "@/lib/identity/runtime";
import { adminHome } from "@/lib/bay04-preview";

export async function currentAccountDestination() {
  const session = await getSession();
  if (!session) return "/";
  if (session.isAdmin) return adminHome();
  if (!session.isOnboarded) return "/onboarding";
  return `/dashboard/${session.role}`;
}

type SelfCapability = "can_sell";

async function changeOwnAccount(operation: "delete" | "disable-seller") {
  const client = await createSessionClient();
  const { data, error } = await client.rpc("plotss_change_own_account", { operation });
  if (error) return "Could not update your account. Try again.";
  switch (data) {
    case "ok": return null;
    case "active-listings": return "Remove or archive all active listings first.";
    case "agency-owner": return "Transfer agency ownership before deleting your account.";
    case "mfa-required": return "Verify your authenticator in Account settings first.";
    default: return "This change is unavailable for your account.";
  }
}

/** The account summary uses verified session fields and contains no external account identifiers. */
export async function exportAccountSummary() {
  const session = await getSession();
  if (!session) return { ok: false, error: "Not authenticated." } as const;
  return { ok: true, account: { id: session.id, name: session.name, phone: session.phone ?? null,
    canBuy: session.canBuy, canSell: session.canSell, isOnboarded: session.isOnboarded } } as const;
}

/** Mark the signed-in user as having completed (or skipped) the onboarding flow. */
export async function markOnboardedAction(): Promise<void> {
  const s = await getSession();
  if (!s) return;
  if (!(await isDbReady())) return;
  const svc = createServiceClient();
  const { error } = await svc.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("id", s.id);
  if (error) throw new Error("Could not complete onboarding.");
}

/** Self-service: the signed-in user grants themselves a capability. */
export async function selfAddCapabilityAction(
  capability: SelfCapability
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (clerkRuntime()) return { ok: false, error: "Contact Plotss support to request seller access." };
  if (capability !== "can_sell") return { ok: false, error: "Unsupported capability." };
  const s = await getSession();
  if (!s) return { ok: false, error: "Not signed in." };
  if (!(await isDbReady())) return { ok: false, error: "Not available in demo mode." };

  const svc = createServiceClient();
  const { error } = await svc
    .from("account_capabilities")
    .update({ can_sell: true, can_sell_activated_at: new Date().toISOString() }).eq("user_id", s.id);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/settings");
  revalidatePath("/dashboard/seller");
  return { ok: true };
}

/**
 * DPDP right-to-erasure: soft-delete the signed-in user's account.
 * Blocked if the user has active listings (draft/pending/live).
 * Sets profiles.deleted_at; getSession() will sign them out on next request.
 * Hard-delete from auth.users is a separate manual/Edge-Function step.
 */
export async function deleteAccountAction(): Promise<{ error?: string }> {
  const s = await getSession();
  if (!s) return { error: "Not authenticated." };
  if (!(await isDbReady())) return { error: "Not available in demo mode." };

  const error = await changeOwnAccount("delete");
  if (error) return { error };
  updateTag("site-data");

  // Sign out (best-effort; getSession will also catch deleted_at on next request)
  if (!clerkRuntime()) {
    const client = await createSessionClient();
    await client.auth.signOut();
  }

  redirect("/");
}

/** Self-service: the signed-in user removes a capability from themselves. Blocked if they have active listings. */
export async function selfRemoveCapabilityAction(
  capability: SelfCapability
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (capability !== "can_sell") return { ok: false, error: "Unsupported capability." };
  const s = await getSession();
  if (!s) return { ok: false, error: "Not signed in." };
  if (!(await isDbReady())) return { ok: false, error: "Not available in demo mode." };

  const error = await changeOwnAccount("disable-seller");
  if (error) return { ok: false, error };
  revalidatePath("/settings");
  return { ok: true };
}
