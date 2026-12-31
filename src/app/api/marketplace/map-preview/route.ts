import { getCatalogueSelection } from "@/lib/db/marketplace-search";
import { readViewport } from "@/lib/search-query";
import { readCataloguePolygon, readCatalogueRadius } from "@/modules/catalogue/map-preview";
import { workspaceEnabled, workspaceJson, workspaceResponse } from "@/lib/db/local-workspace";

export async function POST(request: Request) {
  if (!workspaceEnabled()) return workspaceResponse({ error: "not-found" }, 404);
  const invalid = () => workspaceResponse({ error: "invalid-map-selection" }, 400);
  const body = await workspaceJson(request);
  if (!body || !body.filters || typeof body.filters !== "object" || Array.isArray(body.filters)) return invalid();
  const polygon = readCataloguePolygon(body.polygon);
  const radius = readCatalogueRadius(body.radius);
  const viewport = readViewport(body.viewport);
  if ((body.polygon !== undefined && !polygon) || (body.radius !== undefined && !radius) ||
      (body.viewport !== undefined && !viewport) || Boolean(polygon) === Boolean(radius)) return invalid();
  try {
    const result = await getCatalogueSelection(body.filters as Record<string, unknown>, polygon, radius, viewport);
    return result ? workspaceResponse({ ...result, scope: "catalogue" }) : workspaceResponse({ error: "unavailable" }, 503);
  } catch {
    return workspaceResponse({ error: "unavailable" }, 503);
  }
}
