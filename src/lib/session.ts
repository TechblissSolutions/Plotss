import { cookies } from "next/headers";
import { cache } from "react";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createSessionClient, isSupabaseConfigured } from "./supabase/server";
import type { Role, Session } from "./types";
import { normalizeUuid } from "./identity/contract";
import { clerkRuntime } from "./identity/runtime";
import { currentClerkSession } from "./identity/clerk-session";

export const DEV_COOKIE = "plotss_dev_session";

/** Current signed-in user, or null. Without Supabase, a dev cookie stands in for a real session. */
export const getSession = cache(async (): Promise<Session | null> => {
  const clerkMode = Boolean(clerkRuntime());
  if (!isSupabaseConfigured) {
    if (process.env.NODE_ENV !== "development") return null;
    const raw = (await cookies()).get(DEV_COOKIE)?.value;
    if (!raw) return null;
    try {
      const parsed = JSON.parse(decodeURIComponent(raw)) as Partial<Session>;
      // Back-fill capability fields if not present in cookie (dev mode)
      const role = (parsed.role ?? "buyer") as Role;
      return {
        id: parsed.id ?? "",
        name: parsed.name ?? "Member",
        phone: parsed.phone,
        role,
        brokerId: parsed.brokerId,
        canBuy: parsed.canBuy ?? true,
        canSell: parsed.canSell ?? (role === "seller" || role === "broker" || role === "admin"),
        isBrokerStaff: parsed.isBrokerStaff ?? (role === "broker"),
        isAdmin: parsed.isAdmin ?? (role === "admin"),
        isOnboarded: parsed.isOnboarded ?? true, // dev mode: skip onboarding
      };
    } catch {
      return null;
    }
  }
  const supabase = await createSessionClient();
  let accountId: string | null;
  let email: string | undefined;
  if (clerkMode) {
    if (!(await currentClerkSession())) return null;
    const { data, error } = await supabase.rpc("current_plotss_account");
    if (error) throw new Error("Could not verify your Plotss account.");
    accountId = normalizeUuid(data);
  } else {
    let { data: { user }, error } = await supabase.auth.getUser();
    if (isAuthRetryableFetchError(error)) ({ data: { user }, error } = await supabase.auth.getUser());
    if (isAuthRetryableFetchError(error)) throw new Error("Could not verify your session. Try again.");
    accountId = user?.id ?? null;
    email = user?.email;
  }
  if (!accountId) return null;
  const { data: p, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, phone, role, deleted_at, suspended_at, onboarded_at")
    .eq("id", accountId)
    .single();
  if (profileError || !p) throw new Error("Could not load your account profile.");

  // DPDP soft-delete: sign out deleted accounts and redirect to login
  if (p?.deleted_at) {
    if (clerkMode) return null;
    await supabase.auth.signOut();
    redirect("/login?error=account_deleted");
  }

  // Suspension: sign out suspended accounts
  if (p?.suspended_at) {
    if (clerkMode) return null;
    await supabase.auth.signOut();
    redirect("/login?error=account_suspended");
  }

  const { data: cap, error: capabilityError } = await supabase
    .from("account_capabilities")
    .select("*")
    .eq("user_id", accountId)
    .maybeSingle();
  if (capabilityError || !cap) throw new Error("Could not load your account access.");

  const isAdmin = p.role === "admin";
  const agencyPermissions = typeof cap.agency_status === "string";
  let brokerId: string | undefined;
  if (!isAdmin && cap.is_broker_staff && cap.broker_id && (!cap.agency_status || cap.agency_status === "active")) {
    if (agencyPermissions && !cap.agency_inventory) {
      // An assigned-only teammate can enter the agency workspace without inventory access.
      const { data, error } = await supabase.rpc("agency_workspace");
      if (error) throw new Error("Could not load your agency access.");
      if (data?.membership?.id === cap.broker_id && data.membership.status === "active") brokerId = cap.broker_id;
    } else {
      const { data: agency, error } = await supabase.from("broker_profiles")
        .select("id").eq("id", cap.broker_id).eq("status", "active").maybeSingle();
      if (error) throw new Error("Could not load your agency access.");
      brokerId = agency?.id;
    }
  }
  const role: Role = isAdmin ? "admin" : brokerId ? "broker" : cap.can_sell ? "seller" : "buyer";

  return {
    id: accountId,
    name: p?.full_name ?? email ?? "Member",
    phone: p?.phone ?? undefined,
    role,
    brokerId,
    agencyPermissions,
    agencyOwner: Boolean(brokerId && cap.agency_role === "owner"),
    agencyInventory: Boolean(brokerId && (cap.agency_inventory ?? true)),
    canBuy: isAdmin || cap.can_buy,
    canSell: isAdmin || cap.can_sell,
    isBrokerStaff: Boolean(brokerId),
    isAdmin,
    isOnboarded: p?.onboarded_at !== null && p?.onboarded_at !== undefined,
  };
});

export const dashboardPath = (role: Role) => (role === "admin" ? "/admin/listings" : `/dashboard/${role}`);

export type Capability = "can_buy" | "can_sell" | "is_broker_staff";

/** Page guard: signed-in user with a specific capability (admins bypass all capability checks). */
export async function requireCapability(capability: Capability): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/?login=1");
  if (s.isAdmin) return s; // admins bypass all capability checks
  let has = false;
  if (capability === "can_buy") has = s.canBuy;
  else if (capability === "can_sell") has = s.canSell;
  else if (capability === "is_broker_staff") has = s.isBrokerStaff;
  if (!has) redirect(s.canBuy || s.canSell || s.isBrokerStaff ? dashboardPath(s.role) : "/search");
  return s;
}

/**
 * Page guard: signed-in user with one of the roles.
 * @deprecated Prefer requireCapability(). Kept as compatibility shim.
 */
export async function requireRole(...roles: Role[]): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/?login=1");
  if (s.isAdmin) return s; // admins bypass all role checks
  // Map role to capability check
  const hasAny = roles.some((r) => {
    if (r === "admin") return s.isAdmin;
    if (r === "buyer") return s.canBuy;
    if (r === "seller") return s.canSell;
    if (r === "broker") return s.isBrokerStaff;
    return false;
  });
  if (!hasAny) redirect(s.canBuy || s.canSell || s.isBrokerStaff ? dashboardPath(s.role) : "/search");
  return s;
}
