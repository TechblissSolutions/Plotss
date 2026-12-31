import "server-only";
import { unstable_cache } from "next/cache";
import { createPublicClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { Features } from "./features-shared";
import { DEFAULT_FEATURES, cleanFeatures } from "./features-shared";

async function read(): Promise<Features> {
  try {
    const { data } = await createPublicClient().from("site_settings").select("value").eq("key", "features").maybeSingle();
    return cleanFeatures(data?.value);
  } catch {
    return DEFAULT_FEATURES;
  }
}

const readCached = unstable_cache(read, ["site-features"], { tags: ["features"], revalidate: 300 });

/** Launch switches controlled by the super admin (Admin > Settings). */
export async function getFeatures(): Promise<Features> {
  const features = isSupabaseConfigured ? (await readCached()) ?? DEFAULT_FEATURES : DEFAULT_FEATURES;
  if (process.env.VERCEL_ENV !== "preview") return features;
  return { ...features, tracking: false, notifyEmail: false, notifyWhatsapp: false };
}

export async function writeFeatures(input: unknown): Promise<Features> {
  const f = cleanFeatures(input);
  const { error } = await createServiceClient()
    .from("site_settings").upsert({ key: "features", value: f, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  return f;
}
