import { getMarketplaceMap, getMarketplaceSearch } from "@/lib/db/marketplace-search";
import { readViewport } from "@/lib/search-query";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body.filters !== "object" || !body.filters || Array.isArray(body.filters)) {
    return Response.json({ error: "Enter valid search filters." }, { status: 400 });
  }
  const viewport = body.viewport === undefined ? undefined : readViewport(body.viewport);
  if (body.viewport !== undefined && !viewport) return Response.json({ error: "Invalid map bounds." }, { status: 400 });
  try {
    const result = viewport ? await getMarketplaceMap(body.filters, viewport) : await getMarketplaceSearch(body.filters);
    return result ? Response.json(result) : Response.json({ error: "Search is unavailable." }, { status: 503 });
  } catch {
    return Response.json({ error: "Search is unavailable." }, { status: 503 });
  }
}
