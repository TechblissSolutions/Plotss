"use server";

import { currentUser } from "@clerk/nextjs/server";
import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { currentClerkSession } from "@/lib/identity/clerk-session";
import { refreshClerkInviteContact } from "@/lib/identity/clerk-invite-contact";
import { readSupabaseIdentity } from "@/lib/identity/providers";
import { rateLimitDb } from "@/lib/rate-limit";
import { dashboardPath, getSession } from "@/lib/session";
import { publicSupabaseConfig } from "@/lib/supabase/public-config";
import { createLegacySessionClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

export async function setUpClerkAccount(form: FormData) {
  const clerk = await currentClerkSession();
  if (!clerk || !publicSupabaseConfig) redirect("/login");
  const { issuer, subject } = clerk.identity;
  if (!(await rateLimitDb(`clerk-link:${subject}`, 6, 60_000))) redirect("/auth/account?error=retry");

  let legacyId: string | null = null;
  let verifiedEmail: string | null = null;
  let displayName: string | null = null;
  const intent = form.get("intent");
  if (intent === "link") {
    const email = form.get("email");
    const password = form.get("password");
    const legacy = await createLegacySessionClient();
    if (typeof email === "string" && typeof password === "string" && email && password) {
      if (email.length > 320 || password.length > 1024) redirect("/auth/account?error=proof");
      const client = createClient(publicSupabaseConfig.url, publicSupabaseConfig.key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error || !data.session) redirect("/auth/account?error=proof");
      const proof = await readSupabaseIdentity(publicSupabaseConfig.url, () => client.auth.getUser(data.session!.access_token));
      await client.auth.signOut({ scope: "local" });
      legacyId = proof?.subject ?? null;
    } else if (!email && !password) {
      const proof = await readSupabaseIdentity(publicSupabaseConfig.url, () => legacy.auth.getUser());
      legacyId = proof?.subject ?? null;
    }
    if (!legacyId) redirect("/auth/account?error=proof");
  } else if (intent === "create") {
    const user = await currentUser();
    if (!user || user.id !== subject || user.primaryEmailAddress?.verification?.status !== "verified") {
      redirect("/auth/account?error=proof");
    }
    verifiedEmail = user.primaryEmailAddress.emailAddress;
    displayName = user.fullName;
  } else {
    redirect("/auth/account");
  }

  const { error } = await createServiceClient().rpc("link_clerk_account", {
    p_issuer: issuer, p_subject: subject, p_legacy_id: legacyId,
    p_verified_email: verifiedEmail, p_display_name: displayName,
  });
  if (error) redirect("/auth/account?error=link");
  const session = await getSession();
  if (!session) redirect("/auth/account?error=link");
  if (session.agencyPermissions) await refreshClerkInviteContact(session.id);
  redirect(dashboardPath(session.role));
}
