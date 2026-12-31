import { notFound, redirect } from "next/navigation";
import { normalizeUuid } from "@/lib/identity/contract";
import { workspaceEnabled, workspaceRevision, workspaceSession } from "@/lib/db/local-workspace";
import { validMiniSiteSlug, type StoredStudioSite } from "@/modules/studio/mini-sites";
import { Shell } from "@/ui/dashboards/Shell";
import { changeSitePreview } from "../actions";
import { SiteContent } from "../SiteContent";

export const dynamic = "force-dynamic";
export const metadata = { title: "Private Studio preview", robots: { index: false, follow: false } };

export default async function PrivateStudioPreview({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ project?: string; revision?: string; failed?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const project = normalizeUuid(query.project);
  const revision = Number(query.revision);
  if (!workspaceEnabled() || !validMiniSiteSlug(slug, []) || !project || !workspaceRevision(revision) || revision === 0) notFound();
  const client = await workspaceSession();
  if (!client) redirect("/login");
  const { data, error } = await client.rpc("studio_read_preview", { project, site_slug: slug, revision });
  if (error) throw new Error("The Studio preview is temporarily unavailable.");
  const preview = data as StoredStudioSite | null;
  const change = changeSitePreview.bind(null, slug, project, revision);
  if (preview) return <>
    <SiteContent site={preview} sub={`Private draft · revision ${revision}`} assetUrl={(asset) => `/api/studio/assets?projectId=${project}&revision=${asset}`} />
    <form action={change} className="container-site pb-6"><button name="operation" value="close" className="market-secondary">Close preview access</button></form>
  </>;
  const { data: draft, error: draftError } = await client.rpc("studio_get_site", { slug, requested_revision: revision, published: false });
  if (draftError) throw new Error("The Studio preview is temporarily unavailable.");
  if (draft?.projectId !== project) notFound();
  return <Shell title="Private Studio preview" sub="Open a 30-minute preview for your account and this draft revision.">
    {query.failed === "1" && <p role="alert" className="mb-3 text-sm">The preview could not be opened. Try again.</p>}
    <form action={change}><button name="operation" value="open" className="market-primary">Open draft preview</button></form>
  </Shell>;
}
