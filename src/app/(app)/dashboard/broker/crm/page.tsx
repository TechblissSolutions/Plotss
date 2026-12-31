import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { workspaceEnabled } from "@/lib/db/local-workspace";
import { requireCapability } from "@/lib/session";
import { createSessionClient } from "@/lib/supabase/server";
import { crmStages, stageChoices, type CrmStage } from "@/modules/crm/pipeline";
import { Shell } from "@/ui/dashboards/Shell";
import { bay04Presentation } from "@/lib/bay04-preview";
import { saveCrmFilter, saveCrmLead } from "./actions";

export const metadata = { title: "Agency lead pipeline", robots: { index: false, follow: false } };

const labels: Record<CrmStage, string> = { open: "Open", contacted: "Contacted", visit: "Visit", negotiation: "Negotiation", won: "Won", lost: "Lost" };
const feedback: Record<string, string> = {
  saved: "Lead update saved.", invalid: "Check the follow-up and outcome fields before saving.",
  stale: "This lead changed. Review its latest assignment and stage before retrying.",
  denied: "Your access to this lead changed.", unavailable: "The pipeline update is temporarily unavailable.",
};
const input = "block max-w-full rounded-md border border-line bg-white p-2 text-sm";
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
const localDateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
type LeadRow = {
  id: string; title: string; stage: CrmStage; revision: number; assignment_version: number; assignee_id: string | null;
  visit_state: string | null; requested_start: string | null; confirmed_at: string | null; next_action_at: string | null; outcome_reason: string | null;
};
type Pipeline = { counts: Partial<Record<CrmStage, number>>; total: number; items: LeadRow[] };
type History = { revision: number; stage: CrmStage; note: string | null; reason: string | null; at: string };

export default async function AgencyPipeline({ searchParams }: { searchParams: Promise<{ page?: string; lead?: string; status?: string; q?: string }> }) {
  if (!workspaceEnabled()) notFound();
  const preview = bay04Presentation();
  const session = await requireCapability("is_broker_staff");
  const agency = session.brokerId;
  if (!agency) redirect("/settings");
  const query = await searchParams;
  const page = /^\d{1,3}$/.test(query.page ?? "") ? Math.min(Number(query.page), 200) : 0;
  const client = await createSessionClient();
  const prefs = await client.rpc("crm_get_filter", { agency });
  if (!prefs.error && !prefs.data) notFound();
  const filter = (prefs.data ?? { mine: false, stage: null }) as { mine: boolean; stage: CrmStage | null };
  const list = prefs.error ? null : await client.rpc("crm_list_leads", { agency, only_stage: filter.stage, assignee: filter.mine ? session.id : null, skip: page * 50 });
  const pipeline = list?.data as Pipeline | null;
  const search = preview && typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const visible = (pipeline?.items ?? []).filter(row => row.title.toLowerCase().includes(search.toLowerCase()));
  const selected = pipeline?.items.find(row => row.id === query.lead);
  const history = selected ? await client.rpc("crm_lead_activity", { target: selected.id }) : null;
  const message = typeof query.status === "string" && Object.hasOwn(feedback, query.status) ? feedback[query.status] : null;
  const observedAt = new Date().getTime();
  const overdue = (pipeline?.items ?? []).filter(row => row.next_action_at && Date.parse(row.next_action_at) <= observedAt && row.stage !== "won" && row.stage !== "lost")
    .sort((a, b) => Date.parse(a.next_action_at!) - Date.parse(b.next_action_at!));
  const showDate = (value: string) => `${(preview ? localDateFormat : dateFormat).format(new Date(value))} ${preview ? "IST" : "UTC"}`;
  const pipelineHref = (number: number, lead?: string) => {
    const params = new URLSearchParams({ page: String(number) });
    if (lead) params.set("lead", lead);
    if (search) params.set("q", search);
    return `?${params}`;
  };
  const filters = <form action={saveCrmFilter.bind(null, agency)} className="my-4 flex flex-wrap items-end gap-4 rounded-xl border border-line bg-white p-4">
    <label className="text-sm font-semibold">Stage
      <select name="stage" defaultValue={filter.stage ?? ""} className={input}>
        <option value="">All stages</option>{crmStages.map(stage => <option key={stage} value={stage}>{labels[stage]}</option>)}
      </select>
    </label>
    <label className="flex min-h-10 items-center gap-2 text-sm"><input name="mine" type="checkbox" defaultChecked={filter.mine} />Assigned to me</label>
    <button className="market-secondary">Save filters</button>
  </form>;
  const totals = pipeline && <dl className="mb-4 flex flex-wrap gap-4" aria-label="Stage totals">
    {crmStages.map(stage => <div key={stage}><dt className="text-sm text-stone">{labels[stage]}</dt><dd className="font-semibold">{pipeline.counts[stage] ?? 0}</dd></div>)}
  </dl>;
  return <Shell title="Agency lead pipeline" sub="Track follow-ups and outcomes alongside Marketplace visit records.">
    {preview && pipeline && <section className="bay04-task" aria-labelledby="broker-next-heading">
      <div><h2 id="broker-next-heading">Follow-ups due</h2>
        <p>{overdue.length ? `${overdue.length} due on this page with the current filters.` : "No follow-up is due on this page with the current filters."}</p>
        {overdue.filter(row => visible.includes(row)).slice(0, 3).map(row => <p key={row.id}><Link className="market-link" href={`${pipelineHref(page, row.id)}#lead-${row.id}`}>Review follow-up · {row.title}</Link></p>)}
      </div>
      <dl><dt>Oldest due</dt><dd>{overdue[0]?.next_action_at ? showDate(overdue[0].next_action_at) : "No follow-up due"}</dd>
        <dt>Unassigned on this page</dt><dd>{pipeline.items.filter(row => !row.assignee_id).length}</dd></dl>
    </section>}
    <Link href="/dashboard/broker" className="market-link text-sm">Agency dashboard</Link>
    {message && <p className="mt-2 text-sm" role={query.status === "saved" ? "status" : "alert"}>{message}</p>}
    {preview && pipeline && query.lead && !selected && <p className="mt-2 text-sm" role="status">This lead is outside the current page or your access changed. Check the filters and current assignment.</p>}
    {!pipeline ? <p role="alert" className="mt-4">The pipeline could not be loaded. Refresh to try again.</p> : <>
      {preview && <form method="get" role="search" className="my-3 flex flex-wrap items-end gap-3">
        <input type="hidden" name="page" value={page} />
        <label className="market-label">Find a lead on this page<input type="search" name="q" maxLength={100} defaultValue={search} className="market-field" /></label>
        <button className="market-secondary">Find lead</button>
        {search && <Link href={`?page=${page}`} className="market-link">Clear lead search</Link>}
      </form>}
      {!preview && <>{filters}{totals}</>}
      <p className="mb-3 text-sm">{pipeline.total} matching leads</p>
      {!visible.length ? <p>{search ? "No leads match this search on this page." : "No leads match these filters."}</p> : (preview ? crmStages : [null]).map(stage => {
        const rows = visible.filter(row => !stage || row.stage === stage);
        if (!rows.length) return null;
        return <section key={stage ?? "all"} className={preview ? "bay04-crm-stage" : undefined} aria-label={stage ? `${labels[stage]} leads` : "Matching leads"}>
        {stage && <h2 className="market-heading">{labels[stage]} · {rows.length} on this page</h2>}
        <ul className="space-y-3">{rows.map(row => <li key={row.id} id={`lead-${row.id}`} className="scroll-mt-5 rounded-xl border border-line bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>{stage ? <h3 className="font-semibold">{row.title}</h3> : <h2 className="font-semibold">{row.title}</h2>}
              <p className="text-sm text-stone">{labels[row.stage]} · {row.assignee_id === session.id ? "Assigned to you" : row.assignee_id ? "Assigned to teammate" : "Unassigned"}</p>
              <p className="text-sm text-stone">Observed visit {row.visit_state ?? "unrecorded"}
                {row.requested_start && ` · Requested ${showDate(row.requested_start)}`}
                {row.confirmed_at && ` · Confirmed ${showDate(row.confirmed_at)}`}</p>
              {preview && <p className="text-sm">{row.next_action_at ? <>Next follow-up <time dateTime={row.next_action_at}>{showDate(row.next_action_at)}</time></> : "No follow-up recorded"}</p>}
            </div>
            <Link href={pipelineHref(page, row.id)} scroll={false} className="market-link text-sm" aria-label={`Review lead for ${row.title}`}>Review lead</Link>
          </div>
          {selected?.id === row.id && <div className="mt-4 border-t border-line pt-4">
            {stageChoices(row.stage).length > 0 ? <form action={saveCrmLead.bind(null, agency, row.id, row.revision, row.assignment_version, randomUUID(), page)} className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">Pipeline stage<select name="stage" defaultValue={row.stage} className={input}>
                {stageChoices(row.stage).map(stage => <option key={stage} value={stage}>{labels[stage]}</option>)}
              </select></label>
              <label className="text-sm font-semibold">Follow-up (UTC)<input type="datetime-local" name="followup" defaultValue={row.next_action_at ? new Date(row.next_action_at).toISOString().slice(0, 16) : ""} className={input} /></label>
              <label className="text-sm font-semibold">Outcome reason (required for Lost)<input name="reason" maxLength={400} defaultValue={row.outcome_reason ?? ""} className={input} /></label>
              <label className="text-sm font-semibold">Internal note<textarea name="note" maxLength={1500} rows={3} className={`${input} w-full`} /></label>
              <button className="market-primary justify-self-start">Save lead update</button>
            </form> : <p className="text-sm">This lead has reached its final pipeline outcome.{row.outcome_reason && ` ${row.outcome_reason}`}</p>}
            <h3 className="mt-4 font-semibold">Lead activity</h3>
            {history?.error ? <p role="alert" className="text-sm">Activity could not be loaded.</p> : !(history?.data?.length) ? <p className="text-sm">No pipeline activity yet.</p> :
              <ol className="mt-2 space-y-2 text-sm">{(history.data as History[]).map(entry => <li key={entry.revision}>
                <p>{labels[entry.stage]} · <time dateTime={entry.at}>{dateFormat.format(new Date(entry.at))} UTC</time></p>
                {entry.note && <p className="whitespace-pre-wrap break-words">{entry.note}</p>}
                {entry.reason && <p className="break-words">{entry.reason}</p>}
              </li>)}</ol>}
          </div>}
        </li>)}</ul></section>;
      })}
      <nav className="mt-4 flex flex-wrap gap-4" aria-label="Pipeline pages">
        {page > 0 && <Link href={pipelineHref(page - 1)} className="market-link">Previous</Link>}
        {(page + 1) * 50 < pipeline.total && page < 200 && <Link href={pipelineHref(page + 1)} className="market-link">Next</Link>}
      </nav>
      {preview && <section className="mt-5" aria-label="Persistent pipeline filters">{filters}{totals}</section>}
    </>}
  </Shell>;
}
