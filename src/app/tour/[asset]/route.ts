import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { bay04Presentation, bay04WebGLPreview } from "@/lib/bay04-preview";
import { visualReviewOrigin } from "@/lib/visual-review";

export const dynamic = "force-dynamic";

const assets = new Map<string, string>([
  ...["exterior", "entry", "aisle", "floor-Diffuse", "floor-arm", "floor-nor_gl", "metal-Diffuse",
    "metal-nor_gl", "qwantani_dusk_2_puresky", "wall-Diffuse", "exterior-mobile", "studio-warehouse", "studio-villa",
    "studio-apartment", "studio-commercial"].map((file) => [file + ".webp", "image/webp"] as const),
  ...["warehouse.js", "tour-BI5FjodD.js", "three.module-erFUsa1Z.js", "rolldown-runtime-hePW80VL.js"].map((file) => [file, "text/javascript"] as const),
  ...["fraunces", "fraunces-italic", "hankengrotesk", "ibmplexmono"].map((file) => [file + ".woff2", "font/woff2"] as const),
  ...["THREE-LICENSE.txt", "fraunces-OFL.txt", "hankengrotesk-OFL.txt", "ibmplexmono-OFL.txt"].map((file) => [file, "text/plain"] as const),
]);

export async function GET(_request: Request, { params }: { params: Promise<{ asset: string }> }) {
  const { asset } = await params;
  const sequence = /^bay04-r1-(?:wide|portrait)-(?:0[0-9]|1[0-5])\.webp$/.test(asset);
  const type = sequence ? "image/webp" : assets.get(asset);
  const headers = { "Cache-Control": "private, no-cache", "X-Robots-Tag": "noindex, nofollow" };
  const renderer = type === "text/javascript" || /^(?:floor-|metal-|qwantani_|wall-)/.test(asset);
  const approvedReview = Boolean(visualReviewOrigin()) && asset !== "tour-BI5FjodD.js";
  if (!type || !bay04Presentation() || (renderer && !bay04WebGLPreview() && !approvedReview)) return new Response(null, { status: 404, headers });
  try {
    const bytes = await readFile(join(process.cwd(), "src/ui/bay04/reference", ...(sequence ? ["sequence"] : []), asset));
    // Keep the approved renderer source intact and resolve its textures through this guarded route.
    const body = asset === "warehouse.js" ? bytes.toString("utf8").replace("/lovable-v2/tour/", "/tour/") : new Uint8Array(bytes);
    return new Response(body, { headers: { ...headers, "Content-Type": type, ...(sequence && { "Cache-Control": "private, max-age=86400" }) } });
  } catch {
    return new Response(null, { status: 404, headers });
  }
}
