import "server-only";
import { workspaceEnabled } from "@/lib/local-continuation";
import { visualReviewOrigin } from "@/lib/visual-review";
import { PLOTSS_PRODUCTION_ORIGIN } from "@/lib/site-origin";

export function bay04Preview() {
  return process.env.PLOTSS_PHASE7_BAY04 === "1" && workspaceEnabled();
}

export function bay04Presentation() {
  return bay04Preview() || Boolean(visualReviewOrigin()) || bay04Production();
}

export function bay04Production() {
  return process.env.PLOTSS_PHASE1_PRODUCTION_V2 === "1" && process.env.VERCEL_ENV === "production" &&
    process.env.NEXT_PUBLIC_SITE_URL === PLOTSS_PRODUCTION_ORIGIN &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === "https://xydjuawhzbjuzwrsxqbf.supabase.co" &&
    process.env.PLOTSS_AUTH_PROVIDER === "supabase";
}

export function bay04WebGLPreview() {
  return bay04Preview() && process.env.PLOTSS_PHASE7_BAY04_WEBGL === "1";
}

export function adminHome() {
  return bay04Presentation() ? "/admin/verification" : "/admin";
}
