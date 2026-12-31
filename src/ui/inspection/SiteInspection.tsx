'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Box } from 'lucide-react';
import type { QuestionId } from '@/lib/enquiry-questions';
import type { Listing } from '@/ui/types';
import type { InspectionView, ModelState } from './model-types';
import { T } from '../content';

type Panel = typeof import('./InspectionPanel').InspectionPanel;
type Restoration = { view: InspectionView; scroll: number };
const historyKey = 'plotssSampleInspection';
const retryKey = 'plotssRetryInspection';

export function SiteInspection({ kind = 'warehouse', onAsk, offers = [], editorial = false }: { kind?: ModelState['kind']; onAsk?: (id: QuestionId, opener: HTMLElement) => void; offers?: Pick<Listing, 'slug' | 'title' | 'category' | 'industrialPlot'>[]; editorial?: boolean }) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState<{ id: QuestionId; kind: ModelState['kind'] }>();
  const [offer, setOffer] = useState('');
  const [Panel, setPanel] = useState<Panel>();
  const [failed, setFailed] = useState(false);
  const [restoration, setRestoration] = useState<Restoration>();
  const [visible, setVisible] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const chooser = useRef<HTMLSelectElement>(null);
  const inspection = useRef<HTMLElement>(null);
  const latestView = useRef<InspectionView>(null);

  useEffect(() => {
    if (!editorial || !inspection.current || visible) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setVisible(true); });
    observer.observe(inspection.current);
    return () => observer.disconnect();
  }, [editorial, visible]);

  useEffect(() => {
    const queued = onAsk ? undefined : history.state?.[historyKey] as Restoration | undefined;
    if (!queued && !history.state?.[retryKey]) return;
    const frame = requestAnimationFrame(() => {
      const rest = { ...history.state };
      delete rest[historyKey];
      delete rest[retryKey];
      history.replaceState(rest, '');
      setRestoration(queued);
      setOpen(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [onAsk]);

  useEffect(() => {
    if (!open || Panel) return;
    let active = true;
    void import('./InspectionPanel').then(({ InspectionPanel }) => { if (active) setPanel(() => InspectionPanel); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [open, Panel]);

  function restoreFocus() {
    const section = inspection.current;
    if (!section || !restoration) return;
    const part = restoration.view.state.selected;
    const target = (part && section.querySelector<HTMLElement>(`[data-inspection-part="${part}"]`)) || section.querySelector<HTMLElement>('h3');
    const position = section.getBoundingClientRect().top + window.scrollY + restoration.scroll;
    if (!target) { window.scrollTo({ top: position, behavior: 'instant' }); return; }
    const bounds = target.getBoundingClientRect();
    const belowHeader = bounds.top + window.scrollY - 96;
    const aboveFold = bounds.bottom + window.scrollY - window.innerHeight + 24;
    target.focus({ preventScroll: true });
    window.scrollTo({ top: Math.min(belowHeader, Math.max(aboveFold, position)), behavior: 'instant' });
  }

  function close() { setOpen(false); setQuestion(undefined); setOffer(''); setRestoration(undefined); requestAnimationFrame(() => opener.current?.focus({ preventScroll: true })); }
  const candidates = question ? offers.filter(item => question.kind === 'plot' ? item.industrialPlot : item.category === 'Warehousing') : [];
  return <section ref={inspection} id="site-inspection" aria-label="Sample site inspection" className={`${onAsk ? '' : 'container-site py-7 sm:py-12'} scroll-mt-24`}>
    {open && Panel ? <>
      <Panel initialKind={kind} restored={restoration?.view} viewRef={latestView} onRestore={restoreFocus} listingKind={onAsk ? kind : undefined} onClose={close} onAsk={onAsk ?? ((id, _, example) => {
        setQuestion({ id, kind: example });
        setOffer('');
        requestAnimationFrame(() => chooser.current?.focus());
      })} />
      {!onAsk && question && <div className="mt-3 space-y-3 rounded-md border border-line bg-ivory p-4">
        <label className="market-label">Choose a property to ask about
          <select ref={chooser} className="market-field" value={offer} onChange={event => setOffer(event.target.value)}>
            <option value="">Select a featured listing</option>
            {candidates.map(item => <option key={item.slug} value={item.slug}>{item.title}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-3">
          {offer && <Link className="market-primary" href={`/listing/${offer}?ask=${question.id}#enquiry-schedule-form`} onNavigate={() => {
            const view = latestView.current;
            const section = inspection.current;
            if (view && section) history.replaceState({ ...history.state, [historyKey]: { view, scroll: -section.getBoundingClientRect().top } }, '');
          }}>Open enquiry draft</Link>}
          <Link className="market-secondary" href={`/search?category=${question.kind === 'plot' ? 'Industrial' : 'Warehousing'}&filtered=1`}>Browse more listings</Link>
        </div>
      </div>}
    </> : <div className={editorial ? 'bay04-inspection-story' : 'grid items-center gap-4 rounded-md border border-line bg-ivory p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] sm:p-5'}>
      {editorial ? <figure className="bay04-inspection-photo">
        {visible && <Image src="/tour/entry.webp" alt="Illustrative warehouse entrance used to discuss loading access" fill unoptimized className="object-cover" />}
        <figcaption><T k="bay04.inspection-image">Bay 04 sample · Loading threshold</T></figcaption>
      </figure> : <Image src={`/corridor/${kind === 'plot' ? 'land' : 'access'}.svg`} alt="" width={650} height={420} className="max-h-36 w-full object-contain" />}
      <div><h2 className="market-heading">{editorial ? <T k="bay04.inspection-title">Look beyond the listing</T> : 'A site visit before the visit'}</h2>
        {editorial ? <dl className="bay04-inspection-facts">
          <div><dt><T k="bay04.inspect-approach">Approach</T></dt><dd><T k="bay04.inspect-approach-help">Check the narrowest turning point.</T></dd></div>
          <div><dt><T k="bay04.inspect-loading">Loading access</T></dt><dd><T k="bay04.inspect-loading-help">Confirm ramp, door and dock clearance.</T></dd></div>
          <div><dt><T k="bay04.inspect-interior">Usable floor</T></dt><dd><T k="bay04.inspect-interior-help">Ask which area is usable and which is chargeable.</T></dd></div>
          <div><dt><T k="bay04.inspect-cost">Monthly cost</T></dt><dd><T k="bay04.inspect-cost-help">Compare asking terms and separate charges on the listing.</T></dd></div>
        </dl> : <p className="mt-2 max-w-lg text-sm text-stone">Inspect a sample approach, usable floor or separate parcels before comparing the real listing facts.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="market-secondary" ref={opener} disabled={open && !failed} onClick={() => {
            if (failed) {
              if (onAsk && !window.confirm('Reloading clears any unsent enquiry on this page. Reload to retry the inspection?')) return;
              history.replaceState({ ...history.state, [retryKey]: true }, '');
              location.reload();
              return;
            }
            setOpen(true);
          }}><Box size={18} aria-hidden />{failed ? 'Retry inspection controls' : 'Explore sample 3D'}</button>
          {!onAsk && <Link href="/match" className="market-link">Check my requirements</Link>}
        </div>
        {open && <p role="status" className="mt-2 text-sm text-stone">{failed ? 'Inspection controls could not load. Retry reloads this page.' : 'Loading the inspection controls…'}</p>}
      </div>
    </div>}
  </section>;
}
