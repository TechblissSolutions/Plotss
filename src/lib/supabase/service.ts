import "server-only";
import { createClient } from "@supabase/supabase-js";
import { resolveServerSupabase } from "./config";
import { publicSupabaseConfig } from "./public-config";

export const serverSupabaseConfig = resolveServerSupabase(publicSupabaseConfig, process.env.SUPABASE_SERVICE_ROLE_KEY);

/** Server-only, bypasses RLS. Used for owner contact details (gated server-side) and admin reads. */
export function createServiceClient() {
  if (!serverSupabaseConfig) throw new Error("Supabase is not configured.");
  return createClient(serverSupabaseConfig.url, serverSupabaseConfig.key, { auth: { persistSession: false } });
}
