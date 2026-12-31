import { normalizeUuid } from "@/lib/identity/contract";
import { workspaceEnabled as studioEnabled, workspaceResponse as studioResponse,
  workspaceSession as studioSession, workspaceJson, workspaceRevision } from "@/lib/db/local-workspace";
import { validMiniSiteSlug } from "@/modules/studio/mini-sites";

export async function GET(request: Request) {
  if (!studioEnabled()) return studioResponse({ error: "not-found" }, 404);
  const client = await studioSession();
  if (!client) return studioResponse({ error: "sign-in-required" }, 401);
  const params = new URL(request.url).searchParams;
  const slug = params.get("slug") ?? "";
  const revision = params.has("revision") ? Number(params.get("revision")) : null;
  if (!validMiniSiteSlug(slug, []) || (revision !== null && (!Number.isInteger(revision) || revision <= 0))) {
    return studioResponse({ error: "invalid-preview" }, 400);
  }
  const { data, error } = await client.rpc("studio_get_site", { slug, requested_revision: revision, published: params.get("view") === "published" });
  if (error) return studioResponse({ error: "unavailable" }, 503);
  return data ? studioResponse({ site: data }) : studioResponse({ error: "not-found" }, 404);
}

export async function POST(request: Request) {
  if (!studioEnabled()) return studioResponse({ error: "not-found" }, 404);
  const client = await studioSession();
  if (!client) return studioResponse({ error: "sign-in-required" }, 401);
  const body = await workspaceJson(request);
  if (!body || typeof body.operation !== "string") return studioResponse({ error: "invalid-request" }, 400);
  const target = normalizeUuid(body?.projectId);
  const event = normalizeUuid(body?.eventId);
  if (!target || !event || !["save", "publish", "rollback", "unpublish", "view", "enquiry"].includes(body?.operation) ||
      !workspaceRevision(body.expected)) return studioResponse({ error: "invalid-command" }, 400);
  const { data, error } = await client.rpc("studio_change_site", { target, event, operation: body.operation, expected: body.expected, request: body.payload ?? {} });
  if (error) return studioResponse({ error: "unavailable" }, 503);
  if (data === "denied") return studioResponse({ error: "not-found" }, 404);
  return studioResponse({ result: data }, data === "applied" || data === "duplicate" ? 200 : 409);
}
