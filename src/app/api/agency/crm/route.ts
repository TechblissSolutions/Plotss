import { normalizeUuid } from "@/lib/identity/contract";
import { workspaceEnabled, workspaceJson, workspaceResponse, workspaceRevision, workspaceSession } from "@/lib/db/local-workspace";

import { isCrmStage } from "@/modules/crm/pipeline";

export async function GET(request: Request) {
  if (!workspaceEnabled()) return workspaceResponse({ error: "not-found" }, 404);
  const client = await workspaceSession();
  if (!client) return workspaceResponse({ error: "sign-in-required" }, 401);
  const params = new URL(request.url).searchParams;
  if (params.has("lead")) {
    const target = normalizeUuid(params.get("lead"));
    if (!target) return workspaceResponse({ error: "invalid-lead" }, 400);
    const { data, error } = await client.rpc("crm_lead_activity", { target });
    if (error) return workspaceResponse({ error: "unavailable" }, 503);
    return data ? workspaceResponse({ activity: data }) : workspaceResponse({ error: "not-found" }, 404);
  }
  const agency = normalizeUuid(params.get("agency"));
  const only_stage = params.get("stage");
  const assignee = normalizeUuid(params.get("assignee"));
  const skip = Number(params.get("skip") ?? 0);
  if (!agency || (only_stage && !isCrmStage(only_stage)) || (params.has("assignee") && !assignee) ||
      !workspaceRevision(skip) || skip>10000) return workspaceResponse({ error: "invalid-filter" }, 400);
  const { data, error } = await client.rpc("crm_list_leads", { agency, only_stage, assignee, skip });
  return error ? workspaceResponse({ error: "unavailable" }, 503) : workspaceResponse(data);
}

export async function POST(request: Request) {
  if (!workspaceEnabled()) return workspaceResponse({ error: "not-found" }, 404);
  const client = await workspaceSession();
  if (!client) return workspaceResponse({ error: "sign-in-required" }, 401);
  const body = await workspaceJson(request);
  if (!body) return workspaceResponse({ error: "invalid-request" }, 400);
  const target = normalizeUuid(body.lead);
  const event = normalizeUuid(body.eventId);
  const { expected, assigned_version, next_stage, next_action = null, reason = null, note = null } = body;
  if (!target || !event || !workspaceRevision(expected) || !workspaceRevision(assigned_version) ||
      !isCrmStage(next_stage) ||
      (next_action !== null && (typeof next_action !== "string" || !Number.isFinite(Date.parse(next_action)))) ||
      (reason !== null && (typeof reason !== "string" || reason.length>400)) ||
      (note !== null && (typeof note !== "string" || note.length>1500))) return workspaceResponse({ error: "invalid-command" }, 400);
  const { data, error } = await client.rpc("crm_change_lead", { target, event, expected, assigned_version, next_stage, next_action, reason, note });
  if (error) return workspaceResponse({ error: "unavailable" }, 503);
  if (data === "denied") return workspaceResponse({ error: "not-found" }, 404);
  return workspaceResponse({ result: data }, data === "applied" || data === "duplicate" ? 200 : 409);
}
