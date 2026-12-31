import { normalizeUuid } from "@/lib/identity/contract";
import { workspaceEnabled, workspaceJson, workspaceResponse, workspaceSession } from "@/lib/db/local-workspace";

export async function GET(request: Request) {
  if (!workspaceEnabled()) return workspaceResponse({ error: "not-found" }, 404);
  const client = await workspaceSession();
  if (!client) return workspaceResponse({ error: "sign-in-required" }, 401);
  const city = new URL(request.url).searchParams.get("city")?.trim();
  if (!city || city.length > 100) return workspaceResponse({ error: "invalid-city" }, 400);
  const { data, error } = await client.rpc("ads_candidate", { city });
  return error ? workspaceResponse({ error: "unavailable" }, 503) : workspaceResponse({ sponsored: data });
}

export async function POST(request: Request) {
  if (!workspaceEnabled()) return workspaceResponse({ error: "not-found" }, 404);
  const client = await workspaceSession();
  if (!client) return workspaceResponse({ error: "sign-in-required" }, 401);
  const body = await workspaceJson(request);
  const target = normalizeUuid(body?.campaignId);
  const event = normalizeUuid(body?.eventId);
  if (!target || !event) return workspaceResponse({ error: "invalid-event" }, 400);
  const { data, error } = await client.rpc("ads_impression", { target, event });
  if (error) return workspaceResponse({ error: "unavailable" }, 503);
  return workspaceResponse({ result: data }, data === "applied" || data === "duplicate" ? 200 : 404);
}
