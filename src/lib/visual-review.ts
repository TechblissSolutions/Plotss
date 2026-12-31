const reviewProject = "prj_lAAQ71ZHxA1el5m6TBaZBLivDPf2";
const databaseAndAuthVariables = [
  "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEY", "DATABASE_URL", "POSTGRES_URL",
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY",
];

export function visualReviewRequested() {
  return process.env.PLOTSS_PHASE1_REVIEW_MODE === "visual" ||
    (process.env.VERCEL === "1" && process.env.VERCEL_PROJECT_ID === reviewProject);
}

export function visualReviewOrigin() {
  const env = process.env;
  const temporary = "https://chosen-lightsalmon-herring-99.hostingersite.com";
  if (!env.VERCEL && env.PLOTSS_PHASE1_REVIEW_MODE === "visual" &&
      env.PLOTSS_PHASE1_V2 === "1" && env.PLOTSS_PHASE1_V2_DATA_ORIGIN === "none" &&
      env.PLOTSS_AUTH_PROVIDER === "supabase" && env.NEXT_PUBLIC_SITE_URL === temporary &&
      env.PLOTSS_PHASE1_V2_ORIGIN === temporary && env.PLOTSS_NOINDEX === "1" &&
      !databaseAndAuthVariables.some(key => Boolean(env[key]))) return temporary;
  if (env.PLOTSS_PHASE1_REVIEW_MODE !== "visual" || env.PLOTSS_PHASE1_V2 !== "1" || env.VERCEL !== "1" ||
      env.VERCEL_ENV !== "preview" || env.VERCEL_TARGET_ENV !== "preview" ||
      env.VERCEL_PROJECT_ID !== reviewProject || env.VERCEL_PROJECT_NAME !== "plotss-phase1-review" ||
      env.PLOTSS_PHASE1_REVIEW_PROTECTED !== "1" || env.PLOTSS_PHASE1_V2_DATA_ORIGIN !== "none" ||
      env.PLOTSS_AUTH_PROVIDER !== "supabase" || databaseAndAuthVariables.some(key => Boolean(env[key]))) return null;

  const { NEXT_PUBLIC_SITE_URL: site, PLOTSS_PHASE1_V2_ORIGIN: approvedOrigin } = env;
  if (!site || site !== approvedOrigin) return null;
  const origin = site === "deployment" && env.VERCEL_URL ? `https://${env.VERCEL_URL}` : site;
  try {
    const url = new URL(origin);
    const platformHost = url.hostname === env.VERCEL_URL || url.hostname === env.VERCEL_BRANCH_URL;
    return url.protocol === "https:" && url.origin === origin && !url.port && platformHost &&
      /^plotss-phase1-review-[a-z0-9-]+\.vercel\.app$/.test(url.hostname) ? origin : null;
  } catch {
    return null;
  }
}

export function visualReviewAllows(method: string, host: string | null, path: string) {
  const origin = visualReviewOrigin();
  if (!origin || host !== new URL(origin).host || (method !== "GET" && method !== "HEAD")) return false;
  if (path === "/tour/three.module-erFUsa1Z.js") return true;
  return /^\/(?:$|(?:about|contact|faq|privacy|terms|rera-disclaimer|login|register|match|search|city|review|blog|post-listing|report)\/?$|(?:listing|category|city|blog|review|tour)\/(?:[a-z0-9_-]+(?:\.[a-z0-9]+)?)(?:\/(?:sale|rent|lease))?$)/i.test(path);
}
