import "server-only";
import { getSession } from "@/lib/session";
import { createSessionClient } from "@/lib/supabase/server";
import { workspaceEnabled } from "@/lib/local-continuation";

export { workspaceEnabled } from "@/lib/local-continuation";

export async function workspaceSession() {
  if (!workspaceEnabled() || !(await getSession(false))) return null;
  return createSessionClient();
}

export function workspaceResponse(body: unknown, status = 200) {
  return Response.json(body, { status, headers: {
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow",
  } });
}

export async function workspaceJson(request: Request): Promise<Record<string, unknown> | null> {
  if (request.headers.get("origin") !== process.env.NEXT_PUBLIC_SITE_URL ||
      request.headers.get("content-type")?.split(";")[0] !== "application/json") return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 24000) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    const data: unknown = JSON.parse(text + decoder.decode());
    return data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export function workspaceRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 2147483647;
}
