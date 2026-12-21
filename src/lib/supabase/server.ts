import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { publicSupabaseConfig } from "./public-config";
import { serverSupabaseConfig } from "./service";
import { currentClerkSession } from "@/lib/identity/clerk-session";
import { clerkRuntime } from "@/lib/identity/runtime";

export const isSupabaseConfigured = Boolean(serverSupabaseConfig);

/** Cookie-less anon client for public reads (safe inside unstable_cache). */
export function createPublicClient() {
  if (!publicSupabaseConfig) throw new Error("Supabase is not configured.");
  return createClient(publicSupabaseConfig.url, publicSupabaseConfig.key, { auth: { persistSession: false } });
}

/** Session-aware client: RLS runs as the signed-in user. */
export async function createSessionClient() {
  if (clerkRuntime()) {
    if (!publicSupabaseConfig) throw new Error("Supabase is not configured.");
    const clerk = await currentClerkSession();
    return createClient(publicSupabaseConfig.url, publicSupabaseConfig.key, {
      accessToken: async () => clerk ? clerk.getToken() : null,
    });
  }
  return createLegacySessionClient();
}

/** Legacy Supabase session, including verified proof for an account link. */
export async function createLegacySessionClient() {
  if (!publicSupabaseConfig) throw new Error("Supabase is not configured.");
  const store = await cookies();
  return createServerClient(publicSupabaseConfig.url, publicSupabaseConfig.key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // called from a Server Component; middleware/proxy refreshes the session instead
        }
      },
    },
  });
}
