import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { getSession } from "./session";

/** Gate for admin pages and actions. Without Supabase (local dev only) access is open. */
export async function requireAdmin() {
  if (!isSupabaseConfigured) {
    if (process.env.NODE_ENV === "production") redirect("/");
    return;
  }
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.adminMfaRequired) redirect("/settings/security");
  if (!session.isAdmin) redirect("/");
}
