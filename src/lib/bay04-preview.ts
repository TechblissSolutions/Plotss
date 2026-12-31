import "server-only";
import { workspaceEnabled } from "@/lib/local-continuation";

export function bay04Preview() {
  return process.env.PLOTSS_PHASE7_BAY04 === "1" && workspaceEnabled();
}

export function bay04Presentation() {
  if (bay04Preview()) return true;
  const env = process.env;
  const project = env.VERCEL_PROJECT_PRODUCTION_URL;
  if (env.PLOTSS_PHASE1_V2 !== "1" || env.VERCEL !== "1" || env.VERCEL_ENV !== "preview" ||
      project !== "plotss-phase1-review.vercel.app" ||
      !env.NEXT_PUBLIC_SITE_URL || env.PLOTSS_PHASE1_V2_ORIGIN !== env.NEXT_PUBLIC_SITE_URL) return false;
  try {
    const site = new URL(env.NEXT_PUBLIC_SITE_URL);
    const database = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    return site.protocol === "https:" && site.origin === env.NEXT_PUBLIC_SITE_URL &&
      /^plotss-phase1-review-[a-z0-9-]+\.vercel\.app$/.test(site.hostname) &&
      database.protocol === "https:" && database.origin === env.PLOTSS_PHASE1_V2_DATA_ORIGIN &&
      database.origin === env.NEXT_PUBLIC_SUPABASE_URL && /^[a-z0-9]+\.supabase\.co$/.test(database.hostname) &&
      database.hostname !== "xydjuawhzbjuzwrsxqbf.supabase.co";
  } catch { return false; }
}

export function bay04WebGLPreview() {
  return bay04Preview() && process.env.PLOTSS_PHASE7_BAY04_WEBGL === "1";
}

export function adminHome() {
  return bay04Presentation() ? "/admin/verification" : "/admin";
}
