import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bay04Presentation, bay04WebGLPreview } from "@/lib/bay04-preview";

vi.mock("server-only", () => ({}));

describe("Bay 04 protected preview presentation", () => {
  beforeEach(() => {
    const origin = "https://plotss-phase1-review-example-team.vercel.app";
    const database = "https://isolatedpreview.supabase.co";
    vi.stubEnv("PLOTSS_LOCAL_CONTINUATION", undefined);
    vi.stubEnv("PLOTSS_PHASE1_V2", "1");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "plotss-phase1-review.vercel.app");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", origin);
    vi.stubEnv("PLOTSS_PHASE1_V2_ORIGIN", origin);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", database);
    vi.stubEnv("PLOTSS_PHASE1_V2_DATA_ORIGIN", database);
  });

  afterEach(() => vi.unstubAllEnvs());

  it("enables presentation for the exact isolated target and keeps WebGL local", () => {
    vi.stubEnv("PLOTSS_PHASE7_BAY04_WEBGL", "1");
    expect(bay04Presentation()).toBe(true);
    expect(bay04WebGLPreview()).toBe(false);
  });

  it.each([
    ["VERCEL_ENV", "production"],
    ["VERCEL_PROJECT_PRODUCTION_URL", "other-project.vercel.app"],
    ["PLOTSS_PHASE1_V2", "0"],
    ["NEXT_PUBLIC_SITE_URL", "https://other-project.vercel.app"],
    ["NEXT_PUBLIC_SUPABASE_URL", "https://different.supabase.co"],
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
});
