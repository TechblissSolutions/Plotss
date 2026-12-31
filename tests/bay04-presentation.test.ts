import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bay04Presentation, bay04WebGLPreview } from "@/lib/bay04-preview";
import { visualReviewAllows, visualReviewRequested } from "@/lib/visual-review";

vi.mock("server-only", () => ({}));

describe("Bay 04 protected preview presentation", () => {
  beforeEach(() => {
    const origin = "https://plotss-phase1-review-example-team.vercel.app";
    vi.stubEnv("PLOTSS_LOCAL_CONTINUATION", undefined);
    vi.stubEnv("PLOTSS_PHASE1_REVIEW_MODE", "visual");
    vi.stubEnv("PLOTSS_PHASE1_REVIEW_PROTECTED", "1");
    vi.stubEnv("PLOTSS_AUTH_PROVIDER", "supabase");
    vi.stubEnv("PLOTSS_PHASE1_V2", "1");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_TARGET_ENV", "preview");
    vi.stubEnv("VERCEL_PROJECT_ID", "prj_lAAQ71ZHxA1el5m6TBaZBLivDPf2");
    vi.stubEnv("VERCEL_PROJECT_NAME", "plotss-phase1-review");
    vi.stubEnv("VERCEL_URL", new URL(origin).host);
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", origin);
    vi.stubEnv("PLOTSS_PHASE1_V2_ORIGIN", origin);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", undefined);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", undefined);
    vi.stubEnv("PLOTSS_PHASE1_V2_DATA_ORIGIN", "none");
  });

  afterEach(() => vi.unstubAllEnvs());

  it("enables visual presentation without activating hosted WebGL", () => {
    vi.stubEnv("PLOTSS_PHASE7_BAY04_WEBGL", "1");
    expect(bay04Presentation()).toBe(true);
    expect(bay04WebGLPreview()).toBe(false);
  });

  it.each([
    ["VERCEL_ENV", "production"],
    ["VERCEL_TARGET_ENV", "production"],
    ["VERCEL_PROJECT_ID", "prj_other"],
    ["VERCEL_PROJECT_NAME", "other-project"],
    ["PLOTSS_PHASE1_V2", "0"],
    ["PLOTSS_PHASE1_REVIEW_PROTECTED", "0"],
    ["PLOTSS_AUTH_PROVIDER", "clerk"],
    ["VERCEL_URL", "plotss-phase1-review-other.vercel.app"],
    ["NEXT_PUBLIC_SITE_URL", "https://other-project.vercel.app"],
    ["NEXT_PUBLIC_SUPABASE_URL", "https://different.supabase.co"],
    ["SUPABASE_SERVICE_ROLE_KEY", "unexpected"],
  ])("rejects a mismatched %s", (key, value) => {
    vi.stubEnv(key, value);
    expect(bay04Presentation()).toBe(false);
  });

  it("rejects the existing app database even if both database settings agree", () => {
    const database = "https://xydjuawhzbjuzwrsxqbf.supabase.co";
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", database);
    vi.stubEnv("PLOTSS_PHASE1_V2_DATA_ORIGIN", database);
    expect(bay04Presentation()).toBe(false);
  });

  it("denies business routes, writes and alternate Host headers", () => {
    expect(visualReviewAllows("GET", process.env.VERCEL_URL!, "/review/admin")).toBe(true);
    expect(visualReviewAllows("GET", process.env.VERCEL_URL!, "/tour/fraunces.woff2")).toBe(true);
    expect(visualReviewAllows("GET", process.env.VERCEL_URL!, "/tour/three.module-erFUsa1Z.js")).toBe(true);
    expect(visualReviewAllows("GET", process.env.VERCEL_URL!, "/tour/three.module-unapproved.js")).toBe(false);
    expect(visualReviewAllows("POST", process.env.VERCEL_URL!, "/tour/three.module-erFUsa1Z.js")).toBe(false);
    expect(visualReviewAllows("GET", process.env.VERCEL_URL!, "/admin")).toBe(false);
    expect(visualReviewAllows("GET", process.env.VERCEL_URL!, "/api/dev-login")).toBe(false);
    expect(visualReviewAllows("POST", process.env.VERCEL_URL!, "/listing/example")).toBe(false);
    expect(visualReviewAllows("GET", "other.vercel.app", "/")).toBe(false);
  });

  it("keeps the review project closed when its mode is missing", () => {
    vi.stubEnv("PLOTSS_PHASE1_REVIEW_MODE", undefined);
    expect(visualReviewRequested()).toBe(true);
    expect(visualReviewAllows("GET", process.env.VERCEL_URL!, "/")).toBe(false);
  });

  it("uses the exact platform-issued deployment URL with the explicit deployment origin option", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "deployment");
    vi.stubEnv("PLOTSS_PHASE1_V2_ORIGIN", "deployment");
    expect(visualReviewAllows("GET", process.env.VERCEL_URL!, "/")).toBe(true);
    expect(visualReviewAllows("GET", "plotss.com", "/")).toBe(false);
    vi.stubEnv("VERCEL_URL", undefined);
    expect(bay04Presentation()).toBe(false);
  });
});
