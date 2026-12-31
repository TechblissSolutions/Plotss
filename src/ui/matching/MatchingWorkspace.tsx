"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { openMatchedEnquiry, readPropertyMatches, writeMatchRequirement } from "@/app/(site)/match/actions";
import { submitEnquiryAction } from "@/app/(site)/actions";
import { emptyMatch, emptyMatchQuery, criterionLabels, matchQuestions, type MatchGroup, type MatchLocation, type MatchOffer,
  type MatchQuery, type MatchResults, type MatchSpec, type SavedMatch } from "@/lib/matching";
import type { SearchViewport } from "@/lib/search-query";
import type { EnquiryInput } from "@/lib/marketplace";
import { useRefreshAt } from "@/lib/use-refresh-at";
import { useHydrated } from "@/lib/use-hydrated";
import { useApp } from "@/ui/AppProvider";
import { T } from "@/ui/content";
import { ListingsMap } from "@/ui/components/ListingsMap";
import { AvailabilityLabel, CheckAvailability } from "@/ui/components/PropertyVerification";
import { VisitRequestForm } from "@/ui/components/VisitRequestForm";
import { MatchBuilder, matchButton } from "./MatchBuilder";
import { RequirementAssistant } from "./RequirementAssistant";
import { MatchReasons, matchValue, reasonSummary } from "./MatchReasons";
import { MarketDialog } from "@/ui/components/MarketDialog";
import { ArrowRight, X } from "lucide-react";

const groupLabels: Record<MatchGroup, string> = {
  meets: "Meets stated requirements", confirm: "Needs confirmation", outside: "Outside requirements",
};
const groups = ["meets", "confirm", "outside"] as const;
const noLocalListings: [] = [];

type Draft = NonNullable<Awaited<ReturnType<typeof openMatchedEnquiry>>> & { note: string; reasons: MatchOffer['reasons']; availability: MatchOffer['availability']; review: MatchOffer['review'] };

function MatchingEnquiry({ item, discard, accountId }: { item: Draft; discard: () => void; accountId?: string }) {
  const [type, setType] = useState<EnquiryInput["type"]>("callback");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }, []);
  return <div className="space-y-3 rounded-md border border-line bg-ivory p-3 sm:p-4">
    <h3 ref={heading} tabIndex={-1} className="scroll-mt-24 font-display text-lg font-bold">Ask about missing details</h3>
    {item.own && <CheckAvailability enquiry={item.own.enquiry} request={item.own.request} />}
    <VisitRequestForm listing={item.offer} warehouse={item.warehouse} type={type} setType={setType} initialNote={item.note} startGuided accountId={accountId} recipient={item.recipient}
      questionContext={{ kind: item.offer.askingTerms?.land ? 'land' : 'warehouse', warehouse: item.warehouse?.facts,
        reasons: item.reasons, availability: item.availability, review: item.review }}
      discardDraft={discard} submit={(offer, input) => submitEnquiryAction(offer.id, input)} />
  </div>;
}

export function MatchingWorkspace({ locations, initialSaved, legacy, canSave, assistance = false, initial }: {
  locations: MatchLocation[]; initialSaved: SavedMatch[]; legacy: MatchSpec | null; canSave: boolean; assistance?: boolean;
  initial?: { selected: SavedMatch; query: MatchQuery; results?: MatchResults };
}) {
  const hydrated = useHydrated();
  const app = useApp();
  const [saved, setSaved] = useState(initialSaved);
  const [current, setCurrent] = useState(initial?.selected);
  const [spec, setSpec] = useState(initial?.selected.spec ?? legacy ?? emptyMatch);
  const [name, setName] = useState(initial?.selected.name ?? (legacy ? "Refined requirement" : ""));
  const [hasPreview, setHasPreview] = useState(false);
  const [results, setResults] = useState(initial?.results);
  const [selection, setSelection] = useState<{ id: string; title: string }[]>([]);
  const [compare, setCompare] = useState<MatchOffer[]>();
  const [draft, setDraft] = useState<Draft>();
  const [map, setMap] = useState(false);
  const [group, setGroup] = useState<MatchGroup>(initial?.query.group ?? "meets");
  const [ordering, setOrdering] = useState<"recommended" | "newest">("recommended");
  const [editor, setEditor] = useState<{ spec: MatchSpec; name: string }>();
  const [relaxedFrom, setRelaxedFrom] = useState<{ spec: MatchSpec; query: MatchQuery }>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(initial && !initial.results ? "We could not load matches. Select the saved requirement to try again." : "");
  const query = useRef<MatchQuery | null>(initial?.query ?? null);
  const serial = useRef(0);
  const detailSerial = useRef(0);
  const enquiryOpener = useRef<HTMLElement>(null);
  const showing = useRef(false);
  const request = useCallback(async (next: MatchQuery, keep: boolean = false) => {
    const read = ++serial.current;
    query.current = next;
    setBusy(true);
    if (!keep) setResults(undefined);
    setMessage("");
    setGroup(next.group ?? "meets");
    try {
      const response = await readPropertyMatches(next);
      if (read !== serial.current) return;
      if (response && "listings" in response) {
        setResults(response);
        setHasPreview(Boolean(next.draft));
      } else {
        setResults(undefined);
        setHasPreview(false);
        setMessage("We could not load matches. Check the fields or your sign-in and try again.");
      }
    } catch {
      if (read === serial.current) setMessage("Could not refresh matching results.");
    } finally {
      if (read === serial.current) setBusy(false);
    }
  }, []);

  const refresh = useCallback(() => {
    if (query.current) void request(query.current, true);
    detailSerial.current++;
    showing.current = false;
    setCompare(undefined);
  }, [request]);
  useRefreshAt(results?.nextCheckAt, refresh, Boolean(results));

  useEffect(() => () => { serial.current++; detailSerial.current++; }, []);

  function clearResults() {
    serial.current++;
    detailSerial.current++;
    showing.current = false;
    setBusy(false);
    query.current = null;
    setResults(undefined);
    setCompare(undefined);
    setDraft(undefined);
    setSelection([]);
    setHasPreview(false);
    setMessage("");
  }

  function choose(item?: SavedMatch) {
    clearResults();
    setEditor(undefined);
    setRelaxedFrom(undefined);
    setCurrent(item);
    setSpec(item?.spec ?? emptyMatch);
    setName(item?.name ?? "");
    if (item?.active) void request({ requirement: item.id, ordering });
  }

  async function save(operation: "save" | "pause" | "resume" | "remove") {
    const read = ++serial.current;
    setBusy(true);
    setMessage("");
    try {
      const next = await writeMatchRequirement({ operation, current, ...(operation === "save" && { name, spec }) });
      if (read !== serial.current) return;
      if (!next) { setMessage("The requirement could not be updated. Refresh and check your changes."); return; }
      setSaved(next.saved);
      choose(next.saved.find((item) => item.id === next.id));
    } catch {
      if (read === serial.current) setMessage("The request was interrupted. Reload to check the saved requirements.");
    } finally {
      if (read === serial.current) setBusy(false);
    }
  }

  function changePage(page: number, group: MatchGroup, order = ordering) {
    if (!query.current) return;
    setOrdering(order);
    void request({ ...query.current, group, page, ordering: order });
  }

  async function compareSelection() {
    if (!query.current || selection.length < 2) return;
    const read = ++detailSerial.current;
    showing.current = true;
    try {
      const response = await readPropertyMatches({ ...query.current, selected: selection.map(({ id }) => id), page: 1 });
      if (read !== detailSerial.current || !showing.current) return;
      if (response && "listings" in response) setCompare(response.listings);
      else setMessage("Comparison could not be refreshed.");
    } catch {
      if (read === detailSerial.current) setMessage("Comparison could not be refreshed.");
    }
  }

  function updateSelection(next: typeof selection) {
    detailSerial.current++;
    showing.current = false;
    setCompare(undefined);
    setSelection(next);
  }

  async function draftQuestion(offer: MatchOffer, source: HTMLElement) {
    if (draft?.offer.id === offer.id) {
      document.getElementById('request-heading')?.focus();
      return;
    }
    if (draft && !window.confirm('Open a different property and discard the current enquiry draft?')) return;
    const read = ++detailSerial.current;
    if (!canSave) { setMessage("Sign in as a buyer to prepare a contact-sharing enquiry."); return; }
    try {
      const open = await openMatchedEnquiry(offer.id, offer.termsVersion);
      if (read !== detailSerial.current) return;
      if (open) {
        enquiryOpener.current = source;
        setDraft({ ...open, note: matchQuestions(offer), reasons: offer.reasons, availability: offer.availability, review: offer.review });
      }
      else {
        setMessage("This offer changed. Review the current match before opening an enquiry.");
        if (query.current) void request(query.current, true);
      }
    } catch {
      if (read === detailSerial.current) setMessage("Could not open this enquiry draft.");
    }
  }

  const loadPoints = async (viewport: SearchViewport) => {
    const applied = query.current;
    if (!applied) throw new Error("No active query");
    const response = await readPropertyMatches({ ...applied, viewport });
    if (!response || !("points" in response)) throw new Error("No match locations");
    return { points: response.points, total: response.counts[applied.group ?? "meets"] };
  };

  const openEditor = () => setEditor({ spec, name });
  const atCapacity = canSave && !current && saved.length >= 20;
  function editSpec(value: MatchSpec) {
    if (editor) setEditor({ ...editor, spec: value });
    else { clearResults(); setSpec(value); }
  }
  const builder = <div className="space-y-3">
    {assistance && canSave && <RequirementAssistant key={current?.id ?? "new"} spec={editor?.spec ?? spec} locations={locations} apply={editSpec} disabled={!hydrated || busy} />}
    <MatchBuilder spec={editor?.spec ?? spec} name={editor?.name ?? name}
    setSpec={editSpec}
    setName={(value) => { if (editor) setEditor({ ...editor, name: value }); else setName(value); }} locations={locations}
    preview={() => {
      const draft = editor?.spec ?? spec;
      if (editor) { setSpec(draft); setName(editor.name); }
      clearResults(); setEditor(undefined); setRelaxedFrom(undefined); void request({ draft, ordering });
    }} save={() => void save("save")} previewed={!editor && hasPreview} canSave={canSave} atCapacity={atCapacity} disabled={!hydrated || busy} />
  </div>;

  return <div className={`grid min-w-0 items-start gap-5 ${results ? "lg:grid-cols-[minmax(220px,280px)_minmax(0,1fr)]" : "max-w-4xl"}`} data-no-track>
   <aside className="min-w-0 space-y-3">
    {canSave && <section aria-label="Saved requirements" className="space-y-3 rounded-md border border-line bg-white p-3 sm:p-4">
      <h2 className="text-lg font-bold"><T k="match.saved">Saved requirements</T></h2>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={matchButton} disabled={!hydrated} onClick={() => choose()}><T k="match.new">New requirement</T></button>
        {saved.map((item) => <button type="button" key={item.id} className={matchButton} disabled={!hydrated} aria-pressed={current?.id === item.id}
          onClick={() => choose(item)}>{item.name}{!item.active && " · Paused"}</button>)}
      </div>
      {current && <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!hydrated || busy} className={matchButton} onClick={() => void save(current.active ? "pause" : "resume")}>
          {current.active ? <T k="match.pause">Pause requirement</T> : <T k="match.resume">Resume requirement</T>}</button>
        <button type="button" disabled={!hydrated || busy} className={matchButton} onClick={() => {
          if (window.confirm("Remove this saved requirement?")) void save("remove");
        }}><T k="match.remove">Remove requirement</T></button></div>}
    </section>}
    {legacy && !current && <p className="text-sm text-stone"><T k="match.legacy-basis">Refining a legacy requirement starts with advertised area and base asking budget. Preview and save to create a named requirement.</T></p>}
    {!results && !editor && builder}
    {results && <section aria-label="Requirement summary" className="rounded-md border border-line bg-ivory p-3 sm:p-4">
      <h2 className="font-display text-lg font-extrabold">{name.trim() || "Your requirements"}</h2>
      <p className="mt-1 text-sm text-stone">{hasPreview ? "Unsaved preview" : current?.active ? "Saved requirement" : "Requirement preview"}</p>
      <p className="mt-2 text-sm font-semibold">{spec.kind === "land" ? "Industrial plot" : "Warehouse"} · {spec.deal === "sale" ? "Sale" : spec.deal === "rent" ? "Rent" : "Lease"}</p>
      <p className="text-sm text-stone">{locations.filter((place) => spec.cities.includes(place.slug)).map((place) => place.name).join(", ")}</p>
      {spec.localities.length > 0 && <p className="text-sm text-stone">{spec.localities.join(", ")}</p>}
      <dl className="my-3 divide-y divide-line border-y border-line">{Object.entries(spec.criteria).map(([key, criterion]) => criterion && <div key={key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-2">
        <dt className="text-sm">{criterionLabels[key as keyof typeof criterionLabels]}<small className="block capitalize text-stone">{criterion.priority}</small></dt>
        <dd className="max-w-36 break-words text-right text-sm font-bold tabular-nums">{matchValue(criterion.value, criterion.unit)}</dd>
      </div>)}</dl>
      {canSave && hasPreview && !name.trim() && !atCapacity && <label className="market-label mb-2">Requirement name
        <input className="market-field" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} />
      </label>}
      {atCapacity && <p className="mb-2 text-sm text-stone">You have 20 saved requirements. Remove one to save another.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button className={matchButton} type="button" disabled={busy} onClick={openEditor}>Edit requirements</button>
        {canSave && hasPreview && <button className="market-primary" type="button" disabled={!name.trim() || busy || atCapacity} onClick={() => void save("save")}>Save named requirement</button>}
      </div>
    </section>}
   </aside>
    {editor && <MarketDialog title="Edit requirements" onDismiss={() => setEditor(undefined)}
      className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-3xl overflow-y-auto p-3 sm:p-5" id="match-requirement-editor">
      <div className="mb-2 flex items-center justify-between gap-2"><h2 className="market-heading">Edit requirements</h2>
        <button className="market-icon" type="button" aria-label="Close requirement editor" onClick={() => setEditor(undefined)}><X aria-hidden="true" size={20} /></button></div>
      {builder}
    </MarketDialog>}
   <div className="min-w-0 space-y-4">
    {message && <p role="alert" className="market-alert text-clay">{message} {!canSave && <Link className="underline" href="/login">Sign in</Link>}</p>}
    {busy && !results && <p role="status"><T k="match.loading">Checking current offers…</T></p>}
    {results && <section aria-labelledby="match-results" aria-busy={busy} className="min-w-0 space-y-4">
      <h2 id="match-results" className="market-heading"><T k="match.results">Matching results</T></h2>
      <nav aria-label="Match groups" className="flex flex-wrap gap-2">
        {groups.map((item) => <button type="button" key={item} aria-pressed={group === item} disabled={busy} className={matchButton}
          onClick={() => changePage(1, item)}>{item === "meets" && emptyMatchQuery(spec) ? "Eligible options" : groupLabels[item]} ({results.counts[item]})</button>)}
      </nav>
      {!results.counts.meets && <div className="space-y-2 rounded-sm border border-line p-3">
        {results.counts.confirm > 0 ? <p><T k="match.empty-required">Some offers need confirmation for a required criterion.</T></p>
          : <p><T k="match.empty-scope">No offer meets the current required criteria in the chosen scope.</T></p>}
        {results.suggestion ? <button type="button" className={matchButton} onClick={() => {
          const change = results.suggestion!;
          const rule = spec.criteria[change.criterion];
          if (!rule || !query.current) return;
          const relaxed = { ...spec, criteria: { ...spec.criteria, [change.criterion]: { ...rule, value: String(change.threshold) } } };
          setRelaxedFrom({ query: query.current, spec });
          clearResults(); setSpec(relaxed); void request({ draft: relaxed, ordering });
        }}>Preview {criterionLabels[results.suggestion.criterion]} at {matchValue(results.suggestion.threshold, results.suggestion.unit)}
          {` · ${results.suggestion.added} more in Meets stated requirements`}</button>
          : <button type="button" className="market-link" onClick={openEditor}><T k="match.edit">Edit requirement</T></button>}
      </div>}
      {relaxedFrom && <div className="market-alert flex flex-wrap items-center justify-between gap-2">
        <span>Previewing one suggested change.</span><button type="button" className="market-secondary" onClick={() => {
          clearResults(); setSpec(relaxedFrom.spec); void request(relaxedFrom.query); setRelaxedFrom(undefined);
        }}>Cancel suggested change</button>
      </div>}
      <div className="flex flex-wrap items-center gap-3">
        <label className="market-label min-w-0"><T k="match.sort">Sort within this group</T><select className="market-field"
          value={ordering} disabled={busy} onChange={(event) => changePage(1, group, event.target.value === "newest" ? "newest" : "recommended")}>
          <option value="recommended">Criteria and availability</option><option value="newest">Newest first</option>
        </select></label>
        <button type="button" className={matchButton} aria-pressed={map} onClick={() => setMap(!map)}>
          {map ? <T k="match.hide-map">Hide map</T> : <T k="match.show-map">Show map</T>}</button>
        <button type="button" disabled={selection.length < 2} className={matchButton} onClick={() => void compareSelection()}>
          <T k="match.compare">Compare selected</T>{` (${selection.length}/3)`}</button>
        {selection.length > 0 && <button type="button" className="market-link" onClick={() => updateSelection([])}>
          <T k="match.clear-comparison">Clear comparison</T></button>}
      </div>
      {selection.length > 0 && <ul aria-label="Properties selected for comparison" className="flex flex-wrap gap-2">
        {selection.map(({ id, title }) => <li key={id} className="flex max-w-full items-center rounded-sm border border-line bg-ivory pl-2.5 text-sm">
          <span className="min-w-0 break-words">{title}</span><button type="button" aria-label={`Remove ${title} from comparison`} className="market-icon"
            onClick={() => updateSelection(selection.filter((item) => item.id !== id))}><X aria-hidden="true" size={16} /></button>
        </li>)}
      </ul>}
      {map && <ListingsMap listings={noLocalListings} searchKey={`${results.observedAt}:${group}`} loadPoints={loadPoints} onSelect={() => undefined} />}
      {compare && <section aria-label="Selected comparison" className="space-y-3 rounded-md border border-line bg-white p-3">
        <h3 className="font-bold"><T k="match.selected-comparison">Selected comparison</T></h3>
        {compare.length < selection.length && <p className="text-sm"><T k="match.changed-comparison">Some selected properties are no longer eligible.</T></p>}
        {compare.length > 0 && <><ul className="flex flex-wrap gap-4">{compare.map((offer) => <li key={offer.id}>
          <strong>{offer.title}</strong><AvailabilityLabel value={offer.availability} compact />
          {canSave && <button type="button" className={matchButton} onClick={event => void draftQuestion(offer, event.currentTarget)}>Ask about {offer.title}</button>}</li>)}</ul><MatchReasons offers={compare} /></>}
      </section>}
      {draft && <MatchingEnquiry key={draft.offer.id} item={draft} accountId={app.session?.id} discard={() => {
        setDraft(undefined);
        requestAnimationFrame(() => enquiryOpener.current?.focus());
      }} />}
      {!results.listings.length && <p className="text-sm text-stone"><T k="match.empty-group">There are no listings in this group.</T></p>}
      <ul className="grid gap-3">{results.listings.map((offer) => {
        const checked = selection.some((selected) => selected.id === offer.id);
        const reason = offer.reasons.find((item) => item.priority === "required" && item.status === "missed") ??
          offer.reasons.find((item) => item.status === "unknown") ?? offer.reasons[0];
        const shortlisted = app.savedIds.includes(offer.id);
        const price = offer.reasons.find(({ key, observed }) => ["costBudget", "baseBudget"].includes(key) && observed !== null);
        return <li key={offer.id} className="min-w-0 space-y-3 rounded-md border border-line bg-white p-3.5 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0">
            <h3 className="font-display text-lg font-extrabold"><Link target="_blank" rel="noreferrer" href={`/listing/${offer.slug}`} className="hover:underline">{offer.title}</Link></h3>
            <p className="text-sm text-stone">{offer.city}</p><AvailabilityLabel value={offer.availability} compact /></div>
            {price && <div className="text-left sm:text-right"><p className="font-tabular text-lg font-extrabold">{matchValue(price.observed, price.observedUnit)}</p>
              <p className="text-sm text-stone">{price.key === "baseBudget" ? "Base ask" : price.missing.length ? "Known subtotal" : "Known asking cost"}</p></div>}</div>
          {reason && <p className={`text-sm font-semibold ${reason.status === "missed" ? "text-clay" : reason.status === "met" ? "text-moss" : "text-graphite"}`}>{reasonSummary(reason)}</p>}
          {offer.reasons.some((item) => item.priority === "preferred") && <p className="text-sm text-stone">
            <T k="match.preferences">Preferences</T>{` · ${offer.preferences.met} met · ${offer.preferences.missed} missed · ${offer.preferences.unknown} unknown`}</p>}
          <details className="border-y border-line"><summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm font-bold">
            <T k="match.why">Why this matches</T><ArrowRight aria-hidden="true" size={16} /></summary><MatchReasons offers={[offer]} /></details>
          <div className="flex flex-wrap gap-2">
            <label className={matchButton}><input type="checkbox" aria-label={`Compare ${offer.title}`} checked={checked}
              disabled={!checked && selection.length === 3} onChange={(event) => updateSelection(event.target.checked
                ? [...selection, { id: offer.id, title: offer.title }] : selection.filter((item) => item.id !== offer.id))} />{" "}<T k="match.compare-option">Compare</T></label>
            <button type="button" aria-pressed={shortlisted} className={matchButton} onClick={() => app.toggleSave(offer.id)}>
              {shortlisted ? <T k="match.shortlisted">Saved to shortlist</T> : <T k="match.shortlist">Save to shortlist</T>}</button>
            {canSave && (offer.availability.state !== "recent" || offer.reasons.some((item) => item.status === "unknown")) &&
              <button type="button" className={matchButton} onClick={event => void draftQuestion(offer, event.currentTarget)}><T k="match.ask">Ask about missing details</T></button>}
          </div>
        </li>;
      })}</ul>
      {results.counts[group] > results.pageSize && <nav aria-label="Matching pages" className="flex items-center gap-3">
        <button type="button" className={matchButton} disabled={results.page === 1 || busy} onClick={() => changePage(results.page - 1, group)}>
          <T k="match.previous">Previous page</T></button>
        <p className="text-sm">{`Page ${results.page} of ${Math.ceil(results.counts[group] / results.pageSize)}`}</p>
        <button type="button" className={matchButton} disabled={results.page * results.pageSize >= results.counts[group] || busy}
          onClick={() => changePage(results.page + 1, group)}><T k="match.next">Next page</T></button></nav>}
    </section>}
   </div>
  </div>;
}
