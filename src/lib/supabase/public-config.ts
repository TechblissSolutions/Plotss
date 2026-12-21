import { resolvePublicSupabase } from "./config";

// Direct references are required for Next.js to inline the browser variables.
export const publicSupabaseConfig = resolvePublicSupabase(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);
