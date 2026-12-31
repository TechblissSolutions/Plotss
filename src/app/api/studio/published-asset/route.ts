import { workspaceEnabled, workspaceResponse, workspaceRevision } from "@/lib/db/local-workspace";
import { createServiceClient } from "@/lib/supabase/service";
import { validMiniSiteSlug } from "@/modules/studio/mini-sites";

const types: Record<string, string> = {
  jpg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4", webm: "video/webm",
};

export async function GET(request: Request) {
  const unavailable = () => workspaceResponse({ error: "not-found" }, 404);
  if (!workspaceEnabled()) return unavailable();
  const params = new URL(request.url).searchParams;
  const slug = params.get("slug") ?? "";
  const site = Number(params.get("site"));
  const asset = Number(params.get("asset"));
  if (!validMiniSiteSlug(slug, []) || !workspaceRevision(site) || !workspaceRevision(asset) || !site || !asset) return unavailable();
  const service = createServiceClient();
  const { data: path, error } = await service.rpc("studio_published_asset", { site_slug: slug, site_revision: site, asset_revision: asset });
  if (error || typeof path !== "string") return unavailable();
  const { data } = await service.storage.from("studio-assets").download(path);
  if (!data) return unavailable();
  const ext = path.split(".").at(-1) ?? "";
  const inline = Object.hasOwn(types, ext);
  return new Response(data, { headers: {
    "Content-Type": inline ? types[ext] : "application/octet-stream",
    "Content-Disposition": inline ? "inline" : 'attachment; filename="studio-asset"',
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow",
  } });
}
