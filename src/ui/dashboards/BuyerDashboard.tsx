'use client';
import React, { useState, useTransition } from 'react';
import { useHydrated } from '@/lib/use-hydrated';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MessageCircle, Phone, Search } from 'lucide-react';
import { saveRequirement } from '@/app/(app)/requirement-actions';
import { setSaved } from '@/app/(site)/saved-actions';
import type { buyerData } from '@/lib/db/dashboards';
import type { Listing } from '../types';
import { CATEGORY_LIST } from '../data/taxonomy';
import { askingLabel, formatIndiaTime, listingTransactionLabel, visitLabels } from '@/lib/marketplace';
import { WarehouseCosts } from '@/ui/components/WarehouseDecision';
import { IndustrialLandCosts } from '@/ui/components/IndustrialLandDecision';
import type { BuyerRequirement } from '@/lib/db/requirements';
import { VisitControls } from './VisitControls';
import { T } from '@/ui/content';
import { AcceptCurrentQuote, AvailabilityLabel, AvailabilityRequestStatus, CheckAvailability } from '@/ui/components/PropertyVerification';
import { ListingPhoto } from '@/ui/components/ListingPhoto';
import { MatchReasons, reasonSummary } from '@/ui/matching/MatchReasons';
import type { MatchOffer } from '@/lib/matching';

type Data = Awaited<ReturnType<typeof buyerData>>;

const card = 'rounded-md border border-line bg-white p-3.5 sm:p-5';
const field = 'market-field';

function Stat({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return (
    <div className={card}>
      <div className="font-tabular text-[11px] font-bold uppercase tracking-wider text-stone">{label}</div>
      <div className="mt-1 font-tabular text-3xl font-black">{value}</div>
      {note && <div className="mt-1 text-xs text-stone">{note}</div>}
    </div>
  );
}

function ListingCardMini({ l, children }: { l: Listing; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col overflow-hidden rounded-md border border-line bg-white">
      <Link href={`/listing/${l.slug}`} className="block hover:opacity-95">
        {l.realImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={l.realImageUrl} alt="" loading="lazy" className="aspect-[16/8] w-full object-cover" />
        )}
        <div className="p-3">
          <div className="text-xs text-stone">{l.city} · {l.areaDisplay.split(' (')[0]}</div>
          <div className="font-serif-headline line-clamp-2 font-bold leading-snug">{l.title}</div>
          <div className="font-tabular mt-2 font-bold">{listingTransactionLabel(l.listingType)} · {l.priceDisplay}</div>
          {l.verification && <AvailabilityLabel value={l.verification.availability} compact />}
        </div>
      </Link>
      {children && <div className="mt-auto border-t border-line p-3">{children}</div>}
    </div>
  );
}

const waLink = (phone: string, title: string) => {
  const d = phone.replace(/\D/g, '');
  return `https://wa.me/${d.length === 10 ? '91' + d : d}?text=${encodeURIComponent(`Hello, I am interested in "${title}" listed on PLOTSS.`)}`;
};

function RequirementCard({ d }: { d: Data }) {
  const hydrated = useHydrated();
  const [draft, setDraft] = useState(d.requirement);
  const [result, setResult] = useState<{ ok: boolean; message: string }>();
  const [pending, start] = useTransition();
  const [budget, setBudget] = useState(() => draft.maxBudgetCr === null ? '' :
    String(draft.transaction === 'rent' || draft.transaction === 'lease' ? draft.maxBudgetCr * 1e7 : draft.maxBudgetCr));
  const set = <K extends keyof BuyerRequirement>(key: K, value: BuyerRequirement[K]) => setDraft((old) => ({ ...old, [key]: value }));
  const rent = draft.transaction === 'rent' || draft.transaction === 'lease';
  const load = (next: BuyerRequirement) => {
    setDraft(next);
    setBudget(next.maxBudgetCr === null ? '' : String(next.transaction === 'rent' || next.transaction === 'lease' ? next.maxBudgetCr * 1e7 : next.maxBudgetCr));
  };
  const submit = (form: FormData) => start(async () => {
    try {
      const response = await saveRequirement(form);
      setResult(response);
      if (response.ok && form.get('operation') === 'clear') load({
        city: '', category: '', transaction: '', period: null, maxBudgetCr: null, minAreaSqft: null, maxAreaSqft: null,
      });
    } catch {
      setResult({ ok: false, message: 'Could not save your requirement. Try again.' });
    }
  });
  return (
    <section aria-labelledby="req-h" className={card}>
      <h3 id="req-h" className="font-serif-headline text-xl font-bold">What are you looking for?</h3>
      <p className="mt-1 text-sm text-stone">Tell us once. We will show matching new listings here.</p>
      {d.prior && <button type="button" onClick={() => load(d.prior!)} className="mt-2 text-sm font-semibold text-clay underline">
        <T k="requirements.previous">Review previous preferences</T>
      </button>}
      <form action={submit} onChange={() => setResult(undefined)}>
        <fieldset disabled={!hydrated || pending} className="mt-4 grid min-w-0 gap-3 border-0 p-0 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs font-semibold text-stone">City
            <select name="city" value={draft.city} onChange={(event) => set('city', event.target.value)} className={`${field} mt-1`}>
              <option value="">Any city</option>
              {d.cities.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-stone">Type of land
            <select name="category" value={draft.category} onChange={(event) => set('category', event.target.value)} className={`${field} mt-1`}>
              <option value="">Any type</option>
              {CATEGORY_LIST.map((c) => <option key={c.slug}>{c.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-stone"><T k="requirements.transaction">Transaction</T>
            <select name="transaction" value={draft.transaction} onChange={(event) => {
              set('transaction', event.target.value as BuyerRequirement['transaction']);
              set('period', null);
              setBudget('');
            }} className={`${field} mt-1`}>
              <option value="">Any transaction</option><option value="sale">Sale</option><option value="rent">Rent</option><option value="lease">Lease</option>
            </select>
          </label>
          {rent && <label className="text-xs font-semibold text-stone"><T k="requirements.billing">Budget billing period</T>
            <select name="period" value={draft.period ?? ''} onChange={(event) => set('period', (event.target.value || null) as BuyerRequirement['period'])} className={`${field} mt-1`}>
              <option value="">Choose period</option><option value="month">Per month</option><option value="year">Per year</option>
            </select>
          </label>}
          {draft.transaction && <label className="text-xs font-semibold text-stone">
            {rent ? <T k="requirements.rent-budget">Highest budget (₹ per period)</T> : <T k="requirements.sale-budget">Highest budget (₹ crore)</T>}
            <input name="budget" inputMode="decimal" value={budget} onChange={(event) => setBudget(event.target.value)} className={`${field} mt-1`} />
          </label>}
          <label className="text-xs font-semibold text-stone"><T k="requirements.min-area">Minimum area (sq ft)</T>
            <input name="minArea" type="number" min="0" value={draft.minAreaSqft ?? ''} onChange={(event) => set('minAreaSqft', event.target.value ? Number(event.target.value) : null)} className={`${field} mt-1`} />
          </label>
          <label className="text-xs font-semibold text-stone"><T k="requirements.max-area">Maximum area (sq ft)</T>
            <input name="maxArea" type="number" min="0" value={draft.maxAreaSqft ?? ''} onChange={(event) => set('maxAreaSqft', event.target.value ? Number(event.target.value) : null)} className={`${field} mt-1`} />
          </label>
          <div className="flex items-end gap-3">
            <button type="submit" disabled={pending} className="paint-graphite rounded-sm px-5 py-2.5 text-sm font-bold text-ivory disabled:opacity-60">{pending ? 'Saving…' : 'Save'}</button>
            <button name="operation" value="clear" type="submit" formNoValidate disabled={pending} className="pb-2 text-xs text-clay"><T k="requirements.clear">Clear</T></button>
          </div>
        </fieldset>
      </form>
      {result && <p role={result.ok ? 'status' : 'alert'} className={`mt-2 text-sm ${result.ok ? 'text-moss' : 'text-clay'}`}>{result.message}</p>}
    </section>
  );
}

function SavedList({ items, onRemoved }: { items: Listing[]; onRemoved: (id: string) => void }) {
  const hydrated = useHydrated();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const remove = (id: string) => startTransition(async () => {
    setFailed(false);
    try {
      if (!(await setSaved(id, false)).ok) { setFailed(true); return; }
      onRemoved(id);
    } catch {
      setFailed(true);
    }
  });
  if (!items.length) return <p className="text-sm text-stone">Nothing saved yet. Tap Save on any listing to keep it here, on every device you sign in from.</p>;
  return (
    <>
      {failed && <p role="alert" className="mb-3 text-sm text-clay">Could not remove the saved listing. Try again.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((l) => (
          <ListingCardMini key={l.id} l={l}>
            <button type="button" disabled={!hydrated || pending} onClick={() => remove(l.id)}
              className="text-xs font-semibold text-clay hover:underline disabled:opacity-60">Remove<span className="sr-only"> {l.title} from saved</span></button>
          </ListingCardMini>
        ))}
      </div>
    </>
  );
}

type RankedOffer = { offer: MatchOffer; listing: Listing | null };

export function BuyerDashboard({ d, showTaskLinks = true, shortlist }: { d: Data; showTaskLinks?: boolean; shortlist?: RankedOffer[] | null }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [saved, setSavedListings] = useState(d.saved);
  const [changing, startChanging] = useTransition();
  const [saveError, setSaveError] = useState(false);

  function toggleShortlist(listing: Listing, next: boolean) {
    setSaveError(false);
    startChanging(async () => {
      try {
        if (!(await setSaved(listing.id, next)).ok) { setSaveError(true); return; }
        setSavedListings(current => next ? [...current.filter(item => item.id !== listing.id), listing] : current.filter(item => item.id !== listing.id));
      } catch { setSaveError(true); }
    });
  }

  return (
    <div className="min-w-0 space-y-5">
      {shortlist !== undefined && <section className="bay04-decision-list" aria-labelledby="buyer-ranked-heading">
        <h2 id="buyer-ranked-heading" className="market-heading"><T k="bay04.ranked-shortlist">Ranked shortlist</T></h2>
        {saveError && <p role="alert" className="text-sm text-clay"><T k="bay04.shortlist-save-error">Could not update the saved listing. Try again.</T></p>}
        {shortlist === null ? <p role="status">Matching results are temporarily unavailable.</p> : !shortlist.length ? <p className="text-sm text-stone">No current offer meets all required criteria.</p> :
          <ol className="bay04-ranked-list">{shortlist.map(({ offer, listing }) => {
            const reason = offer.reasons.find(item => item.priority === 'required' && item.status === 'met') ?? offer.reasons.find(item => item.status === 'met');
            const isSaved = saved.some(item => item.id === offer.id);
            return <li key={offer.id} className="bay04-ranked-row">
              {listing?.realImageUrl ? <ListingPhoto src={listing.realImageUrl} sizes="128px" className="bay04-ranked-photo" />
                : <span className="bay04-ranked-photo bay04-ranked-photo-empty">No listing photo</span>}
              <div className="bay04-ranked-copy">
                <p><Link className="market-link" href={`/listing/${offer.slug}`}>{offer.title}</Link> · {offer.city}</p>
                {listing && <p className="text-sm font-medium">{listing.askingTerms ? askingLabel(listing.askingTerms) : listing.priceDisplay}</p>}
                <p className="text-sm text-stone">{reason ? reasonSummary(reason) : 'Eligible for the selected location and transaction.'}</p>
                {offer.reasons.length > 0 && <details className="pt-2"><summary className="market-link">Review the facts and cost exclusions</summary><MatchReasons offers={[offer]} /></details>}
              </div>
              {listing && <button type="button" className="market-secondary" aria-pressed={isSaved} disabled={changing}
                onClick={() => toggleShortlist(listing, !isSaved)}>{isSaved ? 'Saved' : 'Save'}</button>}
            </li>;
          })}</ol>}
      </section>}
      {showTaskLinks && <nav aria-label="Buyer tasks" className="flex flex-wrap gap-2">
        <Link className="market-primary" href="/match">Match a requirement</Link>
        <a className="market-secondary" href="#enquiries">Enquiries and visits{d.enquiries?.length ? ` (${d.enquiries.length})` : ''}</a>
        <a className="market-secondary" href="#saved-h">Saved listings ({saved.length})</a>
      </nav>}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label="Unlocks left today" value={<>{d.unlocksLeft}<span className="text-sm font-medium text-stone"> / {d.unlockLimit}</span></>} note="Resets every 24 hours" />
        <Stat label="Unlocked contacts" value={d.contacted.length} />
        <Stat label="Saved" value={saved.length} />
        <Stat label="Matches for you" value={d.matches.length} note={d.hasRequirement ? 'Based on what you told us' : 'Set what you need below'} />
      </div>

      <RequirementCard d={d} />
      <section aria-label="Property matching" className={card}>
        <h3 className="font-serif-headline text-xl font-bold"><T k="match.dashboard-title">Property matching</T></h3>
        <p className="mt-1 text-sm text-stone"><T k="match.dashboard-intro">Save different warehouse or industrial plot requirements and compare the facts.</T></p>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          <Link className="font-semibold text-clay underline" href="/match"><T k="match.start">Open property matching</T></Link>
          {d.hasRequirement && <Link className="text-clay underline" href="/match?legacy=1"><T k="match.refine-legacy">Preview a refinement of my requirement</T></Link>}
        </div>
      </section>

      <section id="enquiries" aria-labelledby="buyer-enquiries-heading" className={`${card} scroll-mt-4`}>
        <h3 id="buyer-enquiries-heading" className="font-serif-headline mb-4 text-xl font-bold"><T k="visit.my-enquiries">My enquiries and visits</T></h3>
        {d.enquiries === null ? <div role="alert" className="text-sm text-clay">
          Your enquiry history could not load. <button type="button" className="font-semibold underline" onClick={() => router.refresh()}>Retry</button>
        </div> : !d.enquiries.length && <p className="text-sm text-stone"><T k="visit.empty-history">You have no enquiries or visits yet.</T></p>}
        <ul className="space-y-3">
          {d.enquiries?.map((item) => <li key={item.id} id={`enquiry-${item.id}`} className="scroll-mt-5 rounded-sm border border-line p-3">
            <h4 className="font-semibold">{item.available ? <Link href={`/listing/${item.slug}`}>{item.title}</Link> : item.title}</h4>
            <p className="text-xs text-stone">{item.type === 'callback' ? 'Callback' : item.type === 'visit' ? 'Site visit' : 'Earlier enquiry'} · {item.availability}</p>
            {item.message && <div data-no-track className="mt-2 rounded-sm bg-ivory p-2.5 text-sm"><p className="font-semibold">Sent questions and notes</p>
              <p className="mt-1 whitespace-pre-wrap break-words">{item.message}</p></div>}
            <p className="mt-2 text-sm">
              <T k="visit.original-terms">Original asking terms</T> {item.originalTerms ? askingLabel(item.originalTerms) : 'were not recorded'}
            </p>
            {item.originalTerms?.warehouse && <WarehouseCosts terms={item.originalTerms} facts={item.originalTerms.warehouse} />}
            {item.originalTerms?.land && <IndustrialLandCosts facts={item.originalTerms.land} type={item.originalTerms.type} />}
            {item.originalTerms && item.currentTerms && (askingLabel(item.originalTerms) !== askingLabel(item.currentTerms) ||
              JSON.stringify(item.originalTerms.warehouse) !== JSON.stringify(item.currentTerms.warehouse) ||
              JSON.stringify(item.originalTerms.land) !== JSON.stringify(item.currentTerms.land)) &&
              <div><p className="text-sm"><T k="visit.current-terms">Current asking terms</T> {askingLabel(item.currentTerms)}</p>
                {item.currentTerms.warehouse && <WarehouseCosts terms={item.currentTerms} facts={item.currentTerms.warehouse} />}
                {item.currentTerms.land && <IndustrialLandCosts facts={item.currentTerms.land} type={item.currentTerms.type} />}</div>}
            <p className="text-xs text-stone"><T k="visit.last-change">Last change</T> {formatIndiaTime(item.changedAt)} IST</p>
            <VisitControls visit={item} buyer />
            {item.freshness && <div className="mt-3 space-y-2 border-t border-line pt-3">
              <AvailabilityLabel value={item.freshness} />
              {item.canRequestAvailability ? <CheckAvailability enquiry={item.id} request={item.availabilityRequest} />
                : item.availabilityRequest && <AvailabilityRequestStatus state={item.availabilityRequest.state} />}
              {item.availabilityRequest?.answeredAt && <p className="text-xs text-stone">
                {formatIndiaTime(item.availabilityRequest.answeredAt)} IST
                {item.availabilityRequest.responseTerms && ` · ${askingLabel(item.availabilityRequest.responseTerms)}`}
              </p>}
              {item.canRequestAvailability && item.currentTerms && item.quoteUpdateRequired &&
                <AcceptCurrentQuote enquiry={item.id} terms={item.currentTerms} />}
            </div>}
            {item.history.length > 0 && <ol aria-label="Visit history" className="mt-3 space-y-1 border-t border-line pt-2 text-xs">
              {item.history.map((event) => <li key={event.version}>
                {visitLabels[event.state]} · {formatIndiaTime(event.happened_at)} IST {event.reason}
              </li>)}
            </ol>}
          </li>)}
        </ul>
      </section>

      <section aria-labelledby="match-h" className={card}>
        <div className="mb-4 flex items-center gap-3">
          <h3 id="match-h" className="font-serif-headline text-xl font-bold">{d.hasRequirement ? 'New matches for you' : 'Latest listings'}</h3>
          {d.hasRequirement && <span className="ai-tag">For you</span>}
        </div>
        {d.matches.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{d.matches.map((l) => <ListingCardMini key={l.id} l={l} />)}</div>
        ) : (
          <div className="py-4 text-center">
            <p className="text-sm text-stone">Nothing matches yet. Try a wider budget or another city, or describe it in your own words.</p>
            <form action={`/search`} className="mx-auto mt-4 flex max-w-lg gap-2">
              <label className="sr-only" htmlFor="buyer-q">Describe the land you want</label>
              <input id="buyer-q" name="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. 3 acre industrial land near Ghaziabad under 5Cr" className={`${field} flex-1`} />
              <button className="paint-graphite inline-flex items-center gap-1.5 rounded-sm px-4 py-2.5 text-sm font-bold text-ivory"><Search className="h-4 w-4" aria-hidden />Search</button>
            </form>
          </div>
        )}
      </section>

      <section aria-labelledby="contacted-h" className={card}>
        <h3 id="contacted-h" className="font-serif-headline mb-4 text-xl font-bold"><T k="visit.unlocked">Contacts you unlocked</T></h3>
        {d.contacted.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {d.contacted.map((l) => (
              <ListingCardMini key={l.id} l={l}>
                {l.contact ? (
                  <div>
                    <div className="text-sm font-semibold text-graphite">{l.contact.name}</div>
                    <div className="mt-2 flex gap-2">
                      <a href={`tel:${l.contact.phone}`} className="paint-graphite inline-flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 py-2 text-xs font-bold text-ivory"><Phone className="h-3.5 w-3.5" aria-hidden />Call<span className="sr-only"> {l.contact.name}</span></a>
                      <a href={waLink(l.contact.phone, l.title)} target="_blank" rel="noopener noreferrer" className="paint-moss inline-flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 py-2 text-xs font-bold text-ivory"><MessageCircle className="h-3.5 w-3.5" aria-hidden />WhatsApp<span className="sr-only"> {l.contact.name}</span></a>
                    </div>
                  </div>
                ) : <span className="text-xs text-stone">Contact is no longer available.</span>}
              </ListingCardMini>
            ))}
          </div>
        ) : <p className="text-sm text-stone">You have not unlocked any owner contact yet. <Link href="/search" className="font-semibold text-clay">Start searching</Link>.</p>}
      </section>

      <section aria-labelledby="saved-h" className={`${card} scroll-mt-4`}>
        <h3 id="saved-h" className="font-serif-headline mb-4 text-xl font-bold">Saved listings</h3>
        <SavedList items={saved} onRemoved={(id) => setSavedListings((current) => current.filter((item) => item.id !== id))} />
        {d.unavailableSaved.map((item) => <p key={item.id} className="mt-2 text-sm text-stone">{item.title} · Unavailable</p>)}
      </section>
    </div>
  );
}
