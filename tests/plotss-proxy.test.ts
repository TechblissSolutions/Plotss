import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";

const { getUser } = vi.hoisted(() => ({ getUser: vi.fn(async () => ({ data: { user: null }, error: null })) }));

vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getUser } }) }));
vi.mock("@/lib/identity/runtime", () => ({ clerkRuntime: () => null }));
vi.mock("@/lib/supabase/public-config", () => ({
  publicSupabaseConfig: { url: "http://127.0.0.1:55431", key: "synthetic-public-key" },
}));

afterEach(() => vi.unstubAllGlobals());

it("preserves CMS redirects and Supabase refresh on ordinary routes", async () => {
  const origin = "http://localhost:43220";
  vi.stubGlobal("fetch", vi.fn(async () => Response.json([
    { from_path: "/old-search", to_path: "/search", status_code: 302 },
  ])));

  const redirect = await proxy(new NextRequest(`${origin}/old-search`));
  expect(redirect.status).toBe(302);
  expect(redirect.headers.get("location")).toBe(`${origin}/search`);
  expect(getUser).not.toHaveBeenCalled();

  const next = await proxy(new NextRequest(`${origin}/login`));
  expect(next.headers.get("x-middleware-next")).toBe("1");
  expect(getUser).toHaveBeenCalledOnce();
});
