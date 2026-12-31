import { randomUUID } from "node:crypto";
import { normalizeUuid } from "@/lib/identity/contract";
import { getStudioProject } from "@/lib/db/studio";
import { bay04Preview } from "@/lib/bay04-preview";
import { workspaceEnabled as studioEnabled, workspaceResponse as studioResponse, workspaceSession as studioSession } from "@/lib/db/local-workspace";

const extensions: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf",
  "video/webm": "webm", "video/mp4": "mp4", "model/gltf-binary": "glb",
};
const limit = 20 * 1024 * 1024;

export async function POST(request: Request) {
  if (!studioEnabled()) return studioResponse({ error: "not-found" }, 404);
  const length = Number(request.headers.get("content-length"));
  if (request.headers.get("origin") !== process.env.NEXT_PUBLIC_SITE_URL ||
      !Number.isInteger(length) || length <= 0 || length > limit + 8192) return studioResponse({ error: "invalid-upload" }, 400);
  const client = await studioSession();
  if (!client) return studioResponse({ error: "sign-in-required" }, 401);
  const form = await request.formData().catch(() => null);
  const target = normalizeUuid(form?.get("projectId"));
  const file = form?.get("asset");
  if (!target || !(file instanceof File) || !Object.hasOwn(extensions, file.type) || file.size <= 0 || file.size > limit) {
    return studioResponse({ error: "invalid-upload" }, 400);
  }
  const { project, unavailable } = await getStudioProject(client, target);
  if (unavailable) return studioResponse({ error: "unavailable" }, 503);
  if (!project || project.role !== "producer" || !["funded", "assets"].includes(project.stage)) return studioResponse({ error: "not-found" }, 404);
  const path = `${target}/${randomUUID()}.${extensions[file.type]}`;
  const { error } = await client.storage.from("studio-assets").upload(path, file, { contentType: file.type });
  return error ? studioResponse({ error: "upload-failed" }, 409) : studioResponse({ path }, 201);
}

export async function GET(request: Request) {
  if (!studioEnabled()) return studioResponse({ error: "not-found" }, 404);
  const client = await studioSession();
  if (!client) return studioResponse({ error: "sign-in-required" }, 401);
  const { searchParams } = new URL(request.url);
  const target = normalizeUuid(searchParams.get("projectId"));
  const revision = Number(searchParams.get("revision"));
  if (!target || !Number.isInteger(revision) || revision <= 0) return studioResponse({ error: "invalid-asset" }, 400);
  const { project, unavailable } = await getStudioProject(client, target);
  if (unavailable) return studioResponse({ error: "unavailable" }, 503);
  const asset = project?.assets.find(item => item.revision === revision);
  if (!asset) return studioResponse({ error: "not-found" }, 404);
  const { data, error } = await client.storage.from("studio-assets").download(asset.path);
  if (error) return studioResponse({ error: "not-found" }, 404);
  if (searchParams.get("view") === "image") {
    if (!bay04Preview() || data.size > limit) return studioResponse({ error: "not-found" }, 404);
    const signature = Buffer.from(await data.slice(0, 12).arrayBuffer());
    const type = signature.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? "image/png"
      : signature.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ? "image/jpeg"
      : signature.toString("ascii", 0, 4) === "RIFF" && signature.toString("ascii", 8, 12) === "WEBP" ? "image/webp" : null;
    if (!type) return studioResponse({ error: "preview-unavailable" }, 415);
    return new Response(data, { headers: {
      "Content-Type": type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin", "X-Robots-Tag": "noindex, nofollow",
    } });
  }
  return new Response(data, { headers: {
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Type": "application/octet-stream",
    "Content-Disposition": 'attachment; filename="studio-asset"',
  } });
}
