"use server";

import { redirect } from "next/navigation";
import { normalizeUuid } from "@/lib/identity/contract";
import { clerkRuntime } from "@/lib/identity/runtime";
import { getSession } from "@/lib/session";
import { createSessionClient, isSupabaseConfigured } from "@/lib/supabase/server";

export type SecurityFormState = { error?: string; enrollment?: { id: string; secret: string } };

export async function endPlotssSession(form: FormData) {
  const target = normalizeUuid(form.get("sessionId"));
  if (!isSupabaseConfigured || clerkRuntime() || !(await getSession())) redirect("/login");
  if (!target) redirect("/settings/security?session=unavailable");
  const client = await createSessionClient();
  const { data, error } = await client.rpc("plotss_revoke_own_session", { target });
  if (!error && data === "signed-out") {
    await client.auth.signOut({ scope: "local" });
    redirect("/login");
  }
  redirect(`/settings/security?session=${!error && data === "revoked" ? "ended" : "unavailable"}`);
}

export async function changeSecurity(form: FormData): Promise<SecurityFormState> {
  if (!isSupabaseConfigured || clerkRuntime() || !(await getSession())) return { error: "A Supabase session is required." };
  const { auth } = await createSessionClient();
  const { data: level, error } = await auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) return { error: "Could not verify account security." };
  const operation = form.get("operation");
  if (operation === "enroll") {
    if (level.nextLevel === "aal2" && level.currentLevel !== "aal2") return { error: "Verify your current authenticator first." };
    const { data: factors, error: listError } = await auth.mfa.listFactors();
    if (listError) return { error: "Could not check your authenticators." };
    for (const factor of factors.all) {
      if (factor.factor_type === "totp" && factor.status === "unverified") await auth.mfa.unenroll({ factorId: factor.id });
    }
    const { data, error: enrollError } = await auth.mfa.enroll({ factorType: "totp" });
    if (enrollError) return { error: "Could not set up an authenticator." };
    return { enrollment: { id: data.id, secret: data.totp.secret } };
  }
  const factorId = normalizeUuid(form.get("factorId"));
  if (operation === "verify" && factorId) {
    const code = form.get("code");
    if (typeof code !== "string" || !/^\d{6}$/.test(code)) return { error: "Enter the six-digit authenticator code." };
    const { error: verifyError } = await auth.mfa.challengeAndVerify({ factorId, code });
    if (verifyError) return { error: "Could not verify that code. Try a new code." };
    redirect("/settings/security");
  }
  if (operation === "remove" && factorId && level.currentLevel === "aal2") {
    const { error: removeError } = await auth.mfa.unenroll({ factorId });
    if (removeError) return { error: "Could not remove the authenticator." };
    redirect("/settings/security");
  }
  return { error: "Verify your authenticator before changing it." };
}
