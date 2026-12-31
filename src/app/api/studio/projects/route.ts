import { normalizeUuid } from "@/lib/identity/contract";
import { getStudioProject } from "@/lib/db/studio";
import { workspaceEnabled as studioEnabled, workspaceResponse as studioResponse,
  workspaceSession as studioSession, workspaceJson, workspaceRevision } from "@/lib/db/local-workspace";
import { propertyFor } from "@/modules/catalogue/taxonomy";
import { studioActions, type StudioProjectSummary } from "@/modules/studio/workspace-contract";

export async function GET(request: Request) {
  if (!studioEnabled()) return studioResponse({ error: "not-found" }, 404);
  const client = await studioSession();
  if (!client) return studioResponse({ error: "sign-in-required" }, 401);
  const id = new URL(request.url).searchParams.get("id");
  if (id !== null) {
    const target = normalizeUuid(id);
    if (!target) return studioResponse({ error: "invalid-project" }, 400);
    const { project, unavailable } = await getStudioProject(client, target);
    if (unavailable) return studioResponse({ error: "unavailable" }, 503);
    return project ? studioResponse({ project }) : studioResponse({ error: "not-found" }, 404);
  }
  const { data, error } = await client.rpc("studio_list_projects");
  return error ? studioResponse({ error: "unavailable" }, 503) : studioResponse({ projects: data as StudioProjectSummary[] });
}

export async function POST(request: Request) {
  if (!studioEnabled()) return studioResponse({ error: "not-found" }, 404);
  const client = await studioSession();
  if (!client) return studioResponse({ error: "sign-in-required" }, 401);
  const body = await workspaceJson(request);
  if (!body) return studioResponse({ error: "invalid-request" }, 400);
  if (body.operation === "open") {
    const id = normalizeUuid(body.requestId);
    if (!id || typeof body.title !== "string" || !body.title.trim() || body.title.length > 120 ||
        typeof body.brief !== "string" || !body.brief.trim() || body.brief.length > 4000 ||
        typeof body.subtype !== "string" || !propertyFor(body.subtype)) return studioResponse({ error: "invalid-brief" }, 400);
    const { data, error } = await client.rpc("studio_open_project", { request: id, title: body.title, brief: body.brief, subtype: body.subtype });
    if (error) return studioResponse({ error: "could-not-open" }, error.code === "23505" ? 409 : 400);
    return studioResponse({ id: data }, 201);
  }
  const target = normalizeUuid(body.projectId);
  if (!target) return studioResponse({ error: "invalid-project" }, 400);
  if (body.operation === "assign") {
    const producer = normalizeUuid(body.producer);
    const reviewer = normalizeUuid(body.reviewer);
    if (!producer || !reviewer) return studioResponse({ error: "invalid-assignment" }, 400);
    const { data, error } = await client.rpc("studio_assign_project", { target, producer, reviewer });
    if (error?.code === "42501") return studioResponse({ error: "not-found" }, 404);
    if (error) return studioResponse({ error: "unavailable" }, 503);
    return data ? studioResponse({ result: "applied" }) : studioResponse({ error: "invalid-assignment" }, 409);
  }
  const event = normalizeUuid(body.eventId);
  const { expected, operation, payload = {} } = body;
  if (!event || !workspaceRevision(expected) ||
      !studioActions.some(action => action === operation) || typeof payload !== "object" || !payload || Array.isArray(payload)) {
    return studioResponse({ error: "invalid-command" }, 400);
  }
  const { data, error } = await client.rpc("studio_change_project", { target, event, expected, operation, payload });
  if (error) return studioResponse({ error: "unavailable" }, 503);
  if (data === "denied") return studioResponse({ error: "not-found" }, 404);
  return studioResponse({ result: data }, data === "applied" || data === "duplicate" ? 200 : 409);
}
