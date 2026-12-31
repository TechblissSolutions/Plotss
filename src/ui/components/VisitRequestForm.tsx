'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useHydrated } from '@/lib/use-hydrated';
import { askingLabel, indiaVisitInput, visitInstant, visitLabels, type EnquiryInput, type EnquiryResult, type VisitDetails } from '@/lib/marketplace';
import type { Listing } from '@/ui/types';
import { T } from '@/ui/content';
import type { WarehouseDetails } from '@/lib/warehouse';
import { WarehouseCosts } from './WarehouseDecision';
import { IndustrialLandCosts } from './IndustrialLandDecision';
import { GuidedQuestions } from './GuidedQuestions';
import { guidedQuestions, mergeQuestions, questionText, type QuestionContext, type QuestionId } from '@/lib/enquiry-questions';
import { continueEnquiry, holdEnquiryForSignIn } from '@/app/(site)/enquiry-continuation-actions';
import { continuationStorageKey, readTabContinuation, removeTabContinuation, type EnquiryContinuation } from '@/lib/enquiry-continuation';
import { openEnquiryAuth } from '@/components/AuthModal';

const field = 'market-field';

export function VisitRequestForm<Offer extends Pick<Listing, 'id' | 'askingTerms' | 'priceDisplay'> & { title?: string }>({ listing, type, setType, submit, warehouse, initialNote, discardDraft, questionContext, recipient, startGuided, suggestionKey, accountId, recoverySlug }: {
  listing: Offer;
  type: EnquiryInput['type'];
  setType: (type: EnquiryInput['type']) => void;
  submit?: (listing: Offer, input: EnquiryInput) => Promise<EnquiryResult>;
  warehouse?: WarehouseDetails;
  initialNote?: string;
  discardDraft?: () => void;
  questionContext?: QuestionContext;
  recipient?: string;
  startGuided?: boolean;
  suggestionKey?: string;
  accountId?: string;
  recoverySlug?: string;
}) {
  const hydrated = useHydrated();
  const [date, setDate] = useState(() => indiaVisitInput(new Date(Date.now() + 7 * 86_400_000).toISOString()).date);
  const [start, setStart] = useState('10:00');
  const [end, setEnd] = useState('13:00');
  const [note, setNote] = useState(initialNote ?? '');
  const [questionMode, setQuestionMode] = useState<'guided' | 'custom' | 'review'>(startGuided ? 'guided' : 'custom');
  const suggested = questionContext?.suggested;
  const supportsSuggestion = Boolean(suggested && questionContext && guidedQuestions(questionContext).some(row => row.id === suggested));
  const [questionIds, setQuestionIds] = useState<QuestionId[]>(() => suggested && supportsSuggestion ? [suggested] : []);
  const [reviewedIds, setReviewedIds] = useState<QuestionId[]>([]);
  const [generated, setGenerated] = useState<string>();
  const [customNote, setCustomNote] = useState(initialNote ?? '');
  const [reviewDecision, setReviewDecision] = useState(false);
  const [seenSuggestion, setSeenSuggestion] = useState(suggestionKey);
  const [seenAccount, setSeenAccount] = useState(accountId);
  const [seenRecipient, setSeenRecipient] = useState(recipient);
  const noteField = useRef<HTMLTextAreaElement>(null);
  const [consent, setConsent] = useState(false);
  const [terms, setTerms] = useState(() => warehouse && listing.askingTerms
    ? { ...listing.askingTerms, warehouse: warehouse.facts } : listing.askingTerms);
  const [error, setError] = useState('');
  const [returnMessage, setReturnMessage] = useState('');
  const [waitingDraft, setWaitingDraft] = useState<EnquiryContinuation>();
  const [pending, setPending] = useState(false);
  const [reconcile, setReconcile] = useState(false);
  const [result, setResult] = useState<{ demo?: boolean; type: EnquiryInput['type']; state?: VisitDetails['state'] }>();
  const inFlight = useRef(false);
  const attempt = useRef<string>(null);
  const retry = useRef<EnquiryInput>(null);
  const currentAccount = useRef(accountId);
  const restoreInProgress = useRef(false);
  const editedAfterReturn = useRef(false);
  const smart = type === 'callback' && questionContext;
  const needsReview = Boolean(smart && (questionIds.join() !== reviewedIds.join() || reviewDecision));
  const validText = note.trim().length >= 3 && note.length <= 1000;

  useEffect(() => {
    if (currentAccount.current !== accountId) {
      currentAccount.current = accountId;
      inFlight.current = false;
      attempt.current = null;
      retry.current = null;
    }
  }, [accountId]);

  useEffect(() => {
    if (!accountId || !recoverySlug || !hydrated || restoreInProgress.current) return;
    const saved = readTabContinuation();
    if (saved?.slug !== recoverySlug) return;
    restoreInProgress.current = true;
    removeTabContinuation();
    const recovery = saved.key ? continueEnquiry(saved.key, 'consume', listing.id) : Promise.resolve(null);
    void recovery.then(value => {
      if (currentAccount.current !== accountId) return;
      const draft = value?.draft;
      if (!draft) { setConsent(false); setReturnMessage('That enquiry draft is unavailable. Review your questions and enter your message again before sending.'); return; }
      if (editedAfterReturn.current) { setWaitingDraft(draft); return; }
      setType(draft.type);
      if (draft.dates) { setDate(draft.dates.date); setStart(draft.dates.start); setEnd(draft.dates.end); }
      setNote(draft.note); setCustomNote(draft.customNote); setGenerated(draft.generated);
      setQuestionIds(draft.questions); setReviewedIds(draft.reviewed); setQuestionMode('review');
      setConsent(false);
      setReturnMessage('Draft restored. Review the current terms and confirm contact sharing before sending.');
      requestAnimationFrame(() => noteField.current?.focus());
    }).catch(() => { if (currentAccount.current === accountId) {
      setConsent(false);
      setReturnMessage('The draft could not be restored. Review your questions and enter your message again before sending.');
    } })
      .finally(() => { restoreInProgress.current = false; });
  }, [accountId, hydrated, listing.id, recoverySlug, setType]);

  if (seenAccount !== accountId) {
    setSeenAccount(accountId);
    setConsent(false); setPending(false);
    if (seenAccount) {
      setNote(''); setCustomNote(''); setQuestionIds([]); setReviewedIds([]); setGenerated(undefined);
      setReviewDecision(false); setResult(undefined); setError(''); setReconcile(false);
      setReturnMessage(''); setWaitingDraft(undefined);
    }
  }
  if (seenSuggestion !== suggestionKey) {
    setSeenSuggestion(suggestionKey);
    if (suggestionKey && !pending && !reconcile && !result) {
      setQuestionMode('guided');
      if (suggested && supportsSuggestion) setQuestionIds(questionIds.includes(suggested) ? questionIds : [...questionIds, suggested]);
      setConsent(false);
    }
  }
  if (seenRecipient !== recipient) { setSeenRecipient(recipient); setConsent(false); }

  function reviewQuestions(choice?: 'keep' | 'rebuild') {
    if (!choice && generated !== undefined && generated !== note && needsReview) {
      setReviewDecision(true);
      return;
    }
    const text = choice === 'keep' || (choice !== 'rebuild' && !needsReview && generated !== undefined) ? note : mergeQuestions(customNote, questionIds);
    if (text.length > 1000) {
      setError('The combined question exceeds 1,000 characters. Shorten your note or select fewer questions.');
      return;
    }
    if (text.trim().length < 3) { setError('Choose a question or write at least three characters before reviewing.'); return; }
    setNote(text);
    setGenerated(choice === 'keep' ? generated : text);
    setReviewedIds(questionIds);
    setQuestionMode('review');
    setReviewDecision(false);
    setConsent(false);
    setError('');
    noteField.current?.focus();
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !submit) return;
    if ((needsReview || !validText || !consent) && !reconcile) return;
    const starts = type === 'visit' ? visitInstant(date, start) : null;
    const ends = type === 'visit' ? visitInstant(date, end) : null;
    if (!retry.current && type === 'visit' && (!starts || !ends || Date.parse(ends) <= Date.parse(starts))) {
      setError('Choose a visit start and end in India time.');
      return;
    }
    if (!accountId && recoverySlug) {
      signInForDraft();
      return;
    }
    attempt.current ??= crypto.randomUUID();
    const input = (reconcile ? retry.current : null) ?? { submission: attempt.current, type, note,
      termsVersion: terms && terms.version >= 0 ? terms.version : null, starts, ends, consent };
    inFlight.current = true;
    setPending(true);
    setError('');
    try {
      const response = await submit(listing, input);
      if (currentAccount.current !== accountId) return;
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
      if (currentAccount.current !== accountId) return;
      retry.current = input;
      setReconcile(true);
      setError('The response was interrupted. Retry to check whether this same request was saved.');
    } finally {
      if (currentAccount.current === accountId) {
        inFlight.current = false;
        setPending(false);
      }
    }
  }

  function signInForDraft() {
    setConsent(false);
    const draft: EnquiryContinuation = { note, customNote, generated, questions: questionIds, reviewed: reviewedIds, type,
      ...(type === 'visit' && { dates: { date, start, end } }) };
    openEnquiryAuth(async () => {
      if ((!draft.note.trim() && draft.questions.length === 0) || !recoverySlug) return true;
      // A public listing pointer lets the buyer re-enter the draft if this worker loses it.
      try { sessionStorage.setItem(continuationStorageKey, JSON.stringify({ slug: recoverySlug })); }
      catch { return false; }
      const key = await holdEnquiryForSignIn(listing.id, draft).catch(() => null);
      if (key) {
        try { sessionStorage.setItem(continuationStorageKey, JSON.stringify({ key, slug: recoverySlug })); }
        catch { await continueEnquiry(key, 'discard').catch(() => {}); }
      }
      return true;
    });
  }

  return <section id="enquiry-schedule-form" aria-labelledby="request-heading" className="scroll-mt-20 rounded-md border border-line bg-white p-4 sm:p-5">
    <h3 id="request-heading" tabIndex={-1} className="font-serif-headline text-lg font-bold text-graphite"><T k="visit.request-title">Site visit or callback</T></h3>
    {result ? <div className="mt-3 space-y-2">
      <p role="status" className="font-semibold text-moss">
        {result.demo ? <T k="visit.demo">Demo request. No appointment was saved.</T> :
          result.state && result.state !== 'requested' ? visitLabels[result.state] :
          result.type === 'visit' ? <T k="visit.waiting">Visit requested. Waiting for confirmation.</T> :
            <T k="visit.callback-success">Callback requested.</T>}
      </p>
      {!result.demo && <Link href="/dashboard/buyer#enquiries" className="text-sm text-clay underline"><T k="visit.track">Track the request</T></Link>}
    </div> : <form method="post" onSubmit={send} onChangeCapture={() => { editedAfterReturn.current = true; }} className="mt-3 space-y-3" data-no-track>
      {returnMessage && <p role="status" className="market-alert">{returnMessage}</p>}
      {waitingDraft && <div className="market-alert space-y-2">
        <p role="status">Your previous enquiry draft arrived after you started editing. Choose which message to keep.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="market-secondary" onClick={() => setWaitingDraft(undefined)}>Keep current edit</button>
          <button type="button" className="market-secondary" onClick={() => {
            setType(waitingDraft.type);
            if (waitingDraft.dates) { setDate(waitingDraft.dates.date); setStart(waitingDraft.dates.start); setEnd(waitingDraft.dates.end); }
            setNote(waitingDraft.note); setCustomNote(waitingDraft.customNote); setGenerated(waitingDraft.generated);
            setQuestionIds(waitingDraft.questions); setReviewedIds(waitingDraft.reviewed); setQuestionMode('review');
            setConsent(false); setReviewDecision(false); setWaitingDraft(undefined);
            setReturnMessage('Draft restored. Review the current terms and confirm contact sharing before sending.');
            noteField.current?.focus();
          }}>Replace with previous draft</button>
        </div>
      </div>}
      <fieldset disabled={!hydrated || pending || reconcile} className="min-w-0 space-y-3">
        <label className="market-label"><T k="visit.type">Request type</T>
          <select value={type} onChange={(event) => { setType(event.target.value as EnquiryInput['type']); setConsent(false); }} className={field}>
            <option value="visit">Site visit</option>
            <option value="callback">Callback</option>
          </select>
        </label>
        {terms?.land ? <IndustrialLandCosts facts={terms.land} type={terms.type} />
          : terms?.warehouse ? <WarehouseCosts terms={terms} facts={terms.warehouse} />
          : <p className="text-sm text-stone">{terms ? askingLabel(terms) : listing.priceDisplay}</p>}
        {type === 'visit' && <div className="grid gap-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
          <label className="market-label min-w-0"><T k="visit.date">Visit date</T>
            <input type="date" required value={date} onChange={(event) => setDate(event.target.value)} className={field} />
          </label>
          <label className="market-label min-w-0"><T k="visit.start">Start time (IST)</T>
            <input type="time" required value={start} onChange={(event) => setStart(event.target.value)} className={field} />
          </label>
          <label className="market-label min-w-0"><T k="visit.end">End time (IST)</T>
            <input type="time" required value={end} onChange={(event) => setEnd(event.target.value)} className={field} />
          </label>
        </div>}
        {smart && <div className="space-y-3" data-no-track>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Question mode">
            <button type="button" className="market-secondary aria-pressed:bg-sand" aria-pressed={questionMode === 'guided'} onClick={() => setQuestionMode('guided')}>Guided questions</button>
            <button type="button" className="market-secondary aria-pressed:bg-sand" aria-pressed={questionMode === 'custom'} onClick={() => { setQuestionMode('custom'); noteField.current?.focus(); }}>Write your own question</button>
          </div>
          <div hidden={questionMode !== 'guided'}><GuidedQuestions context={{ ...smart, terms }} selected={questionIds} select={ids => { setQuestionIds(ids); setConsent(false); }} /></div>
          {questionMode !== 'guided' && <p className="text-sm text-stone">{questionIds.length} guided questions selected</p>}
          <button type="button" className="market-secondary" onClick={() => reviewQuestions()}>Review enquiry</button>
          {reviewDecision && <div className="space-y-2 rounded-sm border border-line bg-ivory p-3" role="group" aria-label="Edited message options">
            <p>Keep your edited message, or replace it with your original note and the current selection.</p>
            <div className="flex flex-wrap gap-2"><button type="button" className="market-secondary" onClick={() => reviewQuestions('keep')}>Keep edited message</button>
              <button type="button" className="market-secondary" onClick={() => reviewQuestions('rebuild')}>Rebuild from selection</button></div>
          </div>}
          {questionMode === 'review' && <>
            <p role="status" className="text-sm text-stone">Review and edit the exact text below before sending.</p>
            {reviewedIds.length > 0 && <details className="text-sm text-stone"><summary>Questions selected for review</summary>
              <ul className="list-disc pl-5">{reviewedIds.map(id => <li key={id}>{questionText(id)}</li>)}</ul></details>}
          </>}
        </div>}
        <label className="market-label"><T k="visit.note">Notes or questions</T>
          <textarea ref={noteField} required minLength={3} maxLength={1000} rows={smart && questionMode === 'review' ? 6 : 3} value={note}
            placeholder={smart ? smart.kind === 'warehouse' ? 'For example, can a container be unloaded after 6 pm?' : smart.kind === 'land' ? 'For example, which industrial activities are permitted on this parcel?' : 'Ask about the property, charges or availability' : undefined}
            onChange={(event) => { setNote(event.target.value); if (generated === undefined) setCustomNote(event.target.value); setConsent(false); }} className={field} />
        </label>
        {smart && <p className="text-xs text-stone">{1000 - note.length} characters remaining</p>}
        {smart && listing.title && <p className="text-sm text-stone">Property: {listing.title}</p>}
        {smart && <p className="text-sm text-stone">Recipient: {recipient || 'the listing owner or the agency teammate handling this request'}.</p>}
        <label className="flex min-h-11 items-start gap-3 rounded-sm bg-ivory p-3 text-sm text-graphite">
          <input required type="checkbox" className="mt-1 size-4 shrink-0 accent-trust" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
          <T k="visit.share-contact">Share my account phone with the listing owner or the agency teammate handling this request.</T>
        </label>
      </fieldset>
      {error && <p role="alert" className="market-alert font-semibold text-clay">{error}</p>}
      {discardDraft && !pending && !reconcile && <p className="text-sm font-semibold text-moss">Nothing has been sent.</p>}
      {!accountId && recoverySlug && <button type="button" className="market-secondary" disabled={!hydrated} onClick={signInForDraft}>Sign in to continue</button>}
      <div className="flex flex-wrap gap-2">
      {discardDraft && <button type="button" disabled={pending || reconcile} onClick={discardDraft} className="market-secondary">Discard draft</button>}
      <button id="submit-enquiry-btn" disabled={!hydrated || pending || ((!consent || needsReview || !validText) && !reconcile)} className="market-primary">
        {pending ? <T k="visit.sending">Sending request…</T> : reconcile ? <T k="visit.retry">Retry same request</T> :
          type === 'visit' ? <T k="visit.submit">Request a visit</T> : <T k="visit.callback">Request a callback</T>}
      </button>
      </div>
    </form>}
  </section>;
}
