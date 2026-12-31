import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { workspaceEnabled, workspaceSession } from "@/lib/db/local-workspace";
import { Shell } from "@/ui/dashboards/Shell";
import { bay04Preview } from "@/lib/bay04-preview";
import { getStudioProject } from "@/lib/db/studio";
import { normalizeUuid } from "@/lib/identity/contract";
import type { StudioProjectDetail, StudioProjectSummary } from "@/modules/studio/workspace-contract";
import { StudioRevisionDecision, StudioRevisionImage } from "@/ui/bay04/StudioRevision";

export const metadata = { title: "Studio sites", robots: { index: false, follow: false } };

type SiteLink = { project_id: string; title: string; slug: string; revision: number; published_revision: number | null };

const stamp = (value: string) => new Date(value).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const activityLabel = (value: string) => value === "record-test-final" ? "Sandbox final balance"
  : value === "record-test-deposit" ? "Sandbox deposit" : value.replaceAll("-", " ");
const assetKind = (path: string) => /\.(?:jpe?g|png|webp)$/i.test(path) ? "image" : /\.pdf$/i.test(path) ? "pdf" : "file";

function amount(currency: string, minor: string) {
  const [whole, fraction] = [minor.slice(0, -2) || "0", minor.slice(-2).padStart(2, "0")];
  return `${currency} ${BigInt(whole).toLocaleString("en-IN")}.${fraction}`;
}

export default async function StudioSites({ searchParams }: { searchParams: Promise<{ project?: string; revision?: string; compare?: string }> }) {
  if (!workspaceEnabled()) notFound();
  const client = await workspaceSession();
  if (!client) redirect("/login");
  const preview = bay04Preview();
  const query = await searchParams;
  const target = preview ? normalizeUuid(query.project) : null;
  const [{ data, error }, available] = await Promise.all([
    client.rpc("studio_list_sites"), preview ? client.rpc("studio_list_projects") : null,
  ]);
  const sites = (data ?? []) as SiteLink[];
  const projects = (available?.data ?? []) as StudioProjectSummary[];
  const selected = target ? projects.find(item => item.id === target) : projects[0];
  const detail = selected ? await getStudioProject(client, selected.id) : null;
  const project = detail?.project;
  const lastEvent = project?.activity.reduce<StudioProjectDetail["activity"][number] | undefined>(
    (latest, entry) => !latest || entry.revision > latest.revision ? entry : latest, undefined,
  );
  const site = selected ? sites.find(item => item.project_id === selected.id) : undefined;
  const revision = project?.assets.find(item => String(item.revision) === query.revision) ?? project?.assets.find(item => item.revision === project.assetRevision);
  const previous = project?.assets.find(item => String(item.revision) === query.compare && item.revision !== revision?.revision);
  const assetUrl = (version: number) => `/api/studio/assets?projectId=${selected?.id}&revision=${version}`;
  return <Shell title={preview ? "Studio project review" : "Studio sites"} sub="Open a private draft or check your local publication.">
    {preview && <section aria-label="Projects and revision history" className="mb-7 space-y-5">
      {available?.error || detail?.unavailable ? <p role="alert">Studio projects are temporarily unavailable.</p>
        : query.project && !selected ? <p role="alert">This project is unavailable to your account. <Link className="market-link" href="/studio/sites">Back to your projects</Link></p>
        : !project ? <p>No Studio projects are available to this account.</p>
        : <>
          <section className="bay04-task" aria-labelledby="studio-project-title">
            <div><h2 id="studio-project-title">{project.title}</h2><p className="whitespace-pre-wrap">{project.brief}</p>
              <div className="bay04-task-links">
                {revision && <a className="market-link" href="#studio-asset-review">Open asset revision {revision.revision}</a>}
                {site && <Link className="market-link" href={`/studio/site/${site.slug}/preview?project=${site.project_id}&revision=${site.revision}`}>Preview this project&apos;s draft site</Link>}
              </div>
            </div>
            <dl><dt>Stage</dt><dd className="capitalize">{project.stage}</dd><dt>Project revision</dt><dd>{project.revision}</dd>
                <dt>Latest recorded milestone</dt>
                <dd>{lastEvent ? <><span className="capitalize">{activityLabel(lastEvent.action)}</span> · <time dateTime={lastEvent.at}>{stamp(lastEvent.at)}</time></> : "No milestones recorded"}</dd>
            </dl>
          </section>
          {revision ? <div id="studio-asset-review" className="bay04-project-review scroll-mt-4">
            <section className="min-w-0 space-y-2" aria-label="Recorded asset versions">
              <h3 className="market-heading">Asset revision {revision.revision}</h3><p>{revision.label}</p>
              <StudioRevisionImage key={`${project.id}-${revision.revision}`} source={assetUrl(revision.revision)} label={revision.label} kind={assetKind(revision.path)} />
              <a className="market-link" href={assetUrl(revision.revision)}>Download revision {revision.revision}</a>
              {previous && <section className="space-y-2" aria-label="Comparison asset">
                <h4 className="font-semibold">Compare revision {previous.revision} · {previous.label}</h4>
                <StudioRevisionImage key={`${project.id}-${previous.revision}`} source={assetUrl(previous.revision)} label={previous.label} kind={assetKind(previous.path)} />
                <a className="market-link" href={assetUrl(previous.revision)}>Download revision {previous.revision}</a>
              </section>}
            </section>
            <div className="min-w-0 space-y-4">
              <form method="get" className="grid gap-2">
                <input type="hidden" name="project" value={project.id} />
                <label className="market-label">View revision<select name="revision" defaultValue={revision.revision} className="market-field">
                  {project.assets.map(item => <option key={item.revision} value={item.revision}>Revision {item.revision}</option>)}
                </select></label>
                {project.assets.length > 1 && <label className="market-label">Compare with<select name="compare" defaultValue={previous?.revision ?? ""} className="market-field"><option value="">No second revision</option>
                  {project.assets.map(item => <option key={item.revision} value={item.revision}>Revision {item.revision}</option>)}
                </select></label>}
                <button className="market-secondary justify-self-start">View selected revisions</button>
              </form>
              {project.role === "reviewer" && project.stage === "review" && revision.revision === project.assetRevision
                ? <StudioRevisionDecision key={`${project.id}-${project.revision}`} projectId={project.id} revision={project.revision} assetRevision={revision.revision} />
                : <p className="text-sm">{project.stage === "review" ? "The assigned reviewer can decide on the current revision." : "No review decision is pending for this revision."}</p>}
              {project.reviewNotes.filter(note => note.assetRevision === revision.revision).map((note, index) => <p key={index} className="whitespace-pre-wrap break-words border-t border-line pt-2 text-sm">Revision {note.assetRevision} note · {note.note}</p>)}
            </div>
          </div> : <p>No asset revisions have been submitted.</p>}
          <form method="get" className="flex flex-wrap items-end gap-3">
            <label className="market-label">Project<select name="project" defaultValue={project.id} className="market-field">
              {projects.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}
            </select></label><button className="market-secondary">Open project</button>
          </form>
          <section className="space-y-2 border-t border-line py-3" aria-label="Project quote and scope">
            <h3 className="text-lg font-semibold">Project quote and scope</h3>
            {project.quote ? <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div><dt className="market-label">Quote scope</dt><dd>{project.quote.package} · v{project.quote.version}{project.quote.acceptedAt ? ` · Accepted ${stamp(project.quote.acceptedAt)}` : " · Awaiting acceptance"}</dd></div>
              <div><dt className="market-label">Setup</dt><dd>{amount(project.quote.currency, project.quote.setupMinor)}</dd></div>
              <div><dt className="market-label">Monthly hosting</dt><dd>{amount(project.quote.currency, project.quote.monthlyMinor)}</dd></div>
              <div><dt className="market-label">Included revisions</dt><dd>Unavailable in the recorded quote</dd></div>
            </dl> : <p>The project quote has not been recorded.</p>}
          </section>
          <details className="border-y border-line py-2">
            <summary className="market-link">Project milestones</summary>
            <div className="space-y-2 py-2 text-sm">
              {project.approval && <p>Revision {project.approval.assetRevision} approved {stamp(project.approval.approvedAt)}</p>}
              {project.delivery && <p>Revision {project.delivery.assetRevision} delivered {stamp(project.delivery.deliveredAt)}</p>}
              {project.hosting && <p>{project.hosting.periods} recorded hosting periods · renewal {stamp(project.hosting.renewalAt)}</p>}
              <ol className="bay04-studio-timeline">{project.activity.map(item => <li key={item.revision}>
                <span className="capitalize">{activityLabel(item.action)}</span> · Revision {item.revision} · <time dateTime={item.at}>{stamp(item.at)}</time>
              </li>)}</ol>
            </div>
          </details>
        </>}
      <h2 className="market-heading">Drafts and publications</h2>
      <Link className="market-link" href="/studio/developer-preview">Open the illustrative developer view</Link>
    </section>}
    {error ? <p role="alert">Studio sites are temporarily unavailable.</p> : !sites.length ? <p>No saved Studio sites are available to your account.</p> :
      <ul className="divide-y divide-line rounded-xl border border-line bg-white px-4">
        {sites.map((site) => <li key={site.project_id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div><h2 className="font-semibold">{site.title}</h2><p className="text-sm text-stone">Draft revision {site.revision}</p></div>
          <div className="flex flex-wrap gap-4 text-sm">
            <Link className="market-link" href={`/studio/site/${site.slug}/preview?project=${site.project_id}&revision=${site.revision}`}>Draft preview</Link>
            {site.published_revision !== null && <Link className="market-link" href={`/studio/site/${site.slug}`}>Local publication</Link>}
          </div>
        </li>)}
      </ul>}
  </Shell>;
}
