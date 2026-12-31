import { getSession } from "@/lib/session";
import { suggestRequirement } from "@/lib/ai/local-assistance";
import { workspaceEnabled, workspaceJson, workspaceResponse } from "@/lib/db/local-workspace";

export async function POST(request: Request) {
  if (!workspaceEnabled()) return workspaceResponse({ error: "not-found" }, 404);
  if (!(await getSession(false))?.canBuy) return workspaceResponse({ error: "sign-in-required" }, 401);
  const body = await workspaceJson(request);
  if (!body || typeof body.text !== "string" || !body.text.trim() || body.text.length > 300) {
    return workspaceResponse({ error: "invalid-requirement" }, 400);
  }
  return workspaceResponse({ proposal: suggestRequirement(body.text) });
}
