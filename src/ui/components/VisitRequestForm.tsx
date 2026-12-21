'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useHydrated } from '@/lib/use-hydrated';
import { askingLabel, indiaVisitInput, visitInstant, visitLabels, type EnquiryInput, type EnquiryResult, type VisitDetails } from '@/lib/marketplace';
import type { Listing } from '@/ui/types';
import { T } from '@/ui/content';

const field = 'w-full rounded-sm border border-line bg-ivory p-2 text-xs text-graphite';
const button = 'rounded-sm border border-line px-3 py-2 text-xs font-semibold text-graphite';

export function VisitRequestForm({ listing, type, setType, submit }: {
  listing: Listing;
  type: EnquiryInput['type'];
  setType: (type: EnquiryInput['type']) => void;
  submit?: (listing: Listing, input: EnquiryInput) => Promise<EnquiryResult>;
}) {
  const hydrated = useHydrated();
  const [date, setDate] = useState(() => indiaVisitInput(new Date(Date.now() + 7 * 86_400_000).toISOString()).date);
  const [start, setStart] = useState('10:00');
  const [end, setEnd] = useState('13:00');
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const [terms, setTerms] = useState(listing.askingTerms);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [reconcile, setReconcile] = useState(false);
  const [result, setResult] = useState<{ demo?: boolean; type: EnquiryInput['type']; state?: VisitDetails['state'] }>();
  const inFlight = useRef(false);
  const attempt = useRef<string>(null);
  const retry = useRef<EnquiryInput>(null);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !submit) return;
    const starts = type === 'visit' ? visitInstant(date, start) : null;
    const ends = type === 'visit' ? visitInstant(date, end) : null;
    if (!retry.current && type === 'visit' && (!starts || !ends || Date.parse(ends) <= Date.parse(starts))) {
      setError('Choose a visit start and end in India time.');
      return;
    }
    attempt.current ??= crypto.randomUUID();
    const input = retry.current ?? { submission: attempt.current, type, note,
      termsVersion: terms && terms.version >= 0 ? terms.version : null, starts, ends, consent };
    inFlight.current = true;
    setPending(true);
    setError('');
    try {
      const response = await submit(listing, input);
      retry.current = null;
      setReconcile(false);
      if (response.ok) {
        setResult({ demo: response.demo, type: input.type, state: response.state });
      } else {
        setError(response.error);
        if (response.terms) {
          setTerms(response.terms);
          setConsent(false);
          attempt.current = null;
        }
      }
    } catch {
      retry.current = input;
      setReconcile(true);
      setError('The response was interrupted. Retry to check whether this same request was saved.');
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return <section id="enquiry-schedule-form" aria-labelledby="request-heading" className="rounded-md border border-line bg-white p-5">
    <h3 id="request-heading" className="font-serif-headline text-lg font-bold text-graphite"><T k="visit.request-title">Site visit or callback</T></h3>
    {result ? <div className="mt-3 space-y-2">
      <p role="status" className="font-semibold text-moss">
        {result.demo ? <T k="visit.demo">Demo request. No appointment was saved.</T> :
          result.state && result.state !== 'requested' ? visitLabels[result.state] :
          result.type === 'visit' ? <T k="visit.waiting">Visit requested. Waiting for confirmation.</T> :
            <T k="visit.callback-success">Callback requested.</T>}
      </p>
      {!result.demo && <Link href="/dashboard/buyer#enquiries" className="text-sm text-clay underline"><T k="visit.track">Track the request</T></Link>}
    </div> : <form method="post" onSubmit={send} className="mt-3 space-y-3">
      <fieldset disabled={!hydrated || pending || reconcile} className="space-y-3">
        <label className="block text-xs font-semibold"><T k="visit.type">Request type</T>
          <select value={type} onChange={(event) => setType(event.target.value as EnquiryInput['type'])} className={field}>
            <option value="visit">Site visit</option>
            <option value="callback">Callback</option>
          </select>
        </label>
        <p className="text-sm text-stone">{terms ? askingLabel(terms) : listing.priceDisplay}</p>
        {type === 'visit' && <div className="grid gap-2 sm:grid-cols-3">
          <label className="block text-xs font-semibold"><T k="visit.date">Visit date</T>
            <input type="date" required value={date} onChange={(event) => setDate(event.target.value)} className={field} />
          </label>
          <label className="block text-xs font-semibold"><T k="visit.start">Start time (IST)</T>
            <input type="time" required value={start} onChange={(event) => setStart(event.target.value)} className={field} />
          </label>
          <label className="block text-xs font-semibold"><T k="visit.end">End time (IST)</T>
            <input type="time" required value={end} onChange={(event) => setEnd(event.target.value)} className={field} />
          </label>
        </div>}
        <label className="block text-xs font-semibold"><T k="visit.note">Notes or questions</T>
          <textarea required minLength={3} maxLength={1000} rows={3} value={note} onChange={(event) => setNote(event.target.value)} className={field} />
        </label>
        <label className="flex items-start gap-2 text-xs text-graphite">
          <input required type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
          <T k="visit.share-contact">Share my account phone with the listing owner or the agency teammate handling this request.</T>
        </label>
      </fieldset>
      {error && <p role="alert" className="text-xs font-semibold text-clay">{error}</p>}
      <button id="submit-enquiry-btn" disabled={!hydrated || pending} className={`${button} paint-clay text-ivory disabled:opacity-60`}>
        {pending ? <T k="visit.sending">Sending request…</T> : reconcile ? <T k="visit.retry">Retry same request</T> :
          type === 'visit' ? <T k="visit.submit">Request a visit</T> : <T k="visit.callback">Request a callback</T>}
      </button>
    </form>}
  </section>;
}
