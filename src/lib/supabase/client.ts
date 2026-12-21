import { createBrowserClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { publicSupabaseConfig } from "./public-config";

export function supabaseBrowser() {
  if (!publicSupabaseConfig) throw new Error("Supabase is not configured.");
  return createBrowserClient(publicSupabaseConfig.url, publicSupabaseConfig.key);
}

export const isSupabaseBrowserConfigured = Boolean(publicSupabaseConfig);

export function supabaseBrowserForToken(accessToken: () => Promise<string | null>) {
  if (!publicSupabaseConfig) throw new Error("Supabase is not configured.");
  return createClient(publicSupabaseConfig.url, publicSupabaseConfig.key, { accessToken });
}
