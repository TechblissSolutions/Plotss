import { createClient } from "@supabase/supabase-js";
import { beforeEach, expect, it, vi } from "vitest";
import { getHomeInventory } from "@/lib/db/listings";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ isSupabaseConfigured: true }));
vi.mock("@/lib/features", () => ({ getFeatures: async () => ({}) }));
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => createClient("http://127.0.0.1:56131", "fixture-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: request },
  }),
}));

const request = vi.fn<typeof fetch>();
const preview = { id: "preview-id", title: "Synthetic public warehouse", listing_type: "rent" };
const missing = () => Response.json({ code: "PGRST202", message: "Function unavailable" }, { status: 404 });

function catalogue(rpc: (url: URL) => Response) {
  request.mockImplementation(async (input, init) => {
    const url = new URL(new Request(input, init).url);
    if (url.pathname === "/rest/v1/cities") return Response.json([{ id: "city-id", name: "Ghaziabad" }]);
    if (url.pathname === "/rest/v1/categories") return Response.json([{ id: "category-id", name: "Warehousing" }]);
    return rpc(url);
  });
  return getHomeInventory(["Ghaziabad"], ["Warehousing"]);
}

beforeEach(() => {
  request.mockReset();
});

it("gets exact counts separately with one-row GET requests", async () => {
  const inventory = await catalogue((url) => {
    if (url.searchParams.get("select") !== "id") return Response.json([preview]);
    if (url.searchParams.get("city_id") === "eq.city-id") return Response.json([], { headers: { "content-range": "*/0" } });
    if (url.searchParams.get("category_id") === "eq.category-id") {
      return Response.json([{ id: "first" }], { headers: { "content-range": "0-0/75" } });
    }
    return Response.json([{ id: "first" }], { headers: { "content-range": "0-0/100" } });
  });

  expect(inventory).toMatchObject({
    previewsAvailable: true, listings: [{ id: preview.id }], total: 100, cityCounts: { Ghaziabad: 0 }, categoryCounts: { Warehousing: 75 },
  });
  const rpcRequests = request.mock.calls.map(([input, init]) => new Request(input, init))
    .filter(({ url }) => new URL(url).pathname === "/rest/v1/rpc/marketplace_listings");
  expect(rpcRequests.map(({ method }) => method)).toEqual(["GET", "GET", "GET", "GET"]);
  const countRequests = rpcRequests.filter(({ headers }) => headers.get("prefer")?.split(",").some((preference) => preference.trim() === "count=exact"));
  expect(countRequests).toHaveLength(3);
  expect(countRequests.map(({ url }) => new URL(url).searchParams.get("limit"))).toEqual(["1", "1", "1"]);
  const previewRequest = rpcRequests.find((candidate) => !countRequests.includes(candidate))!;
  expect(new URL(previewRequest.url).searchParams.get("limit")).toBe("3");
});

it("keeps available previews and counts when a count fails or its response has no total", async () => {
  const inventory = await catalogue((url) => {
    if (url.searchParams.get("select") !== "id") return Response.json([preview]);
    if (url.searchParams.has("city_id")) return missing();
    if (url.searchParams.has("category_id")) return Response.json([], { headers: { "content-range": "*/0" } });
    return Response.json([{ id: "first" }]);
  });

  expect(inventory).toMatchObject({ previewsAvailable: true, listings: [{ id: preview.id }], total: null, categoryCounts: { Warehousing: 0 } });
  expect(inventory.cityCounts).toEqual({});
});

it("returns an unavailable preview state when the configured marketplace RPC is missing", async () => {
  const inventory = await catalogue(missing);
  expect(inventory).toEqual({ previewsAvailable: false, listings: [], total: null, cityCounts: {}, categoryCounts: {} });
});
