'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { requestAvailability, acceptAvailabilityQuote } from '@/app/(app)/availability-actions';
import { formatIndiaTime, type AskingTerms } from '@/lib/marketplace';
import { factLabels, factMeasurement, type AvailabilityRequest, type AvailabilitySummary, type FactReview } from '@/lib/verification';
import { T } from '@/ui/content';
import { useHydrated } from '@/lib/use-hydrated';

const button = 'rounded-sm border border-line px-3 py-2 text-sm font-semibold text-clay disabled:opacity-60';

export function AvailabilityLabel({ value, compact = false }: { value: AvailabilitySummary; compact?: boolean }) {
  const label = value.state === 'recent' ? <T k="availability.recent">Recently confirmed by lister</T>
    : value.state === 'due' ? <T k="availability.due">Availability needs reconfirmation</T>
    : value.state === 'paused' ? <T k="availability.paused">Temporarily unavailable</T>
    : value.state === 'closed' ? <T k="availability.closed">Listing closed</T>
    : value.state === 'unavailable' ? <T k="availability.unavailable">Listing currently unavailable</T>
    : <T k="availability.unknown">Availability not yet confirmed</T>;
  return <div className={compact ? 'text-xs text-stone' : 'space-y-1 text-sm'}>
    <p className="font-semibold">{label}</p>
    {!compact && value.reportedAt && <p className="text-stone">
      {value.source === 'agency' ? <T k="availability.agency">Reported by the agency</T>
        : value.source === 'seller' ? <T k="availability.seller">Reported by the seller</T>
        : <T k="availability.historical">Earlier lister report</T>}
      {' · '}<time dateTime={value.reportedAt}>{formatIndiaTime(value.reportedAt)} IST</time>
    </p>}
    {!compact && value.priceConfirmed && <p><T k="availability.price-confirmed">Price reconfirmed for this offer</T></p>}
    {!compact && value.until && <p className="text-xs text-stone"><T k="availability.deadline">Listing deadline</T>{' · '}{formatIndiaTime(value.until)} IST</p>}
  </div>;
}

export function FactReviewLabel({ fact }: { fact: FactReview }) {
  if (fact.state === 'matched') {
    return <p className="text-sm">
      <strong>{factLabels[fact.fact.kind]} · {factMeasurement(fact.fact)}</strong>{' '}
      <T k="verification.matched-evidence">matched the submitted evidence</T>{' · '}{fact.document}{' · '}
      <time dateTime={fact.reviewedAt}>{formatIndiaTime(fact.reviewedAt)} IST</time>
    </p>;
  }
  const message = fact.state === 'supplied' ? <T k="verification.fact-supplied">Evidence supplied. The area still needs review.</T>
    : fact.state === 'outdated' ? <T k="verification.fact-outdated">The previous area review is no longer current.</T>
    : fact.state === 'clarification' ? <T k="verification.fact-clarification">The reported area needs clarification.</T>
    : <T k="verification.fact-reported">Area reported by the lister. Evidence match unavailable.</T>;
  return <p className="text-sm text-stone">{message}</p>;
}

export function AvailabilityRequestStatus({ state }: { state: AvailabilityRequest['state'] }) {
  return <p className="text-sm text-stone">{state === 'pending' ? <T k="availability.request-pending">Availability update requested. Waiting for the lister.</T>
    : state === 'answered' ? <T k="availability.request-answered">The lister responded. Review the latest availability and asking terms.</T>
    : state === 'closed' ? <T k="availability.request-ended">This availability request is closed.</T>
    : <T k="availability.request-expired">The request expired without a reply.</T>}</p>;
}

export function CheckAvailability({ listing, enquiry, request, onDraft }: {
  listing?: string; enquiry?: string; request?: AvailabilityRequest | null; onDraft?: () => void;
}) {
  return <AvailabilityRequestForm key={`${request?.requestedAt ?? ''}:${request?.state ?? ''}`}
    listing={listing} enquiry={enquiry} request={request} onDraft={onDraft} />;
}

function AvailabilityRequestForm({ listing, enquiry, request, onDraft }: Parameters<typeof CheckAvailability>[0]) {
  const router = useRouter();
  const [result, setResult] = useState('');
  const [pending, start] = useTransition();
  const hydrated = useHydrated();
  return <div className="space-y-2">
    {request && <AvailabilityRequestStatus state={request.state} />}
    <button type="button" disabled={!hydrated || pending || request?.state === 'pending' || result === 'pending'} className={button}
      onClick={() => start(async () => {
        try {
          const response = await requestAvailability({ listing, enquiry });
          if (response === 'draft' && onDraft) { onDraft(); return; }
          setResult(response);
          if (response === 'pending') router.refresh();
        } catch { setResult('failed'); }
      })}><T k="availability.check-before-travel">Check availability before travelling</T></button>
    {result && <div role={result === 'pending' ? 'status' : 'alert'}>
      {result === 'pending' && request?.state !== 'pending' ? <AvailabilityRequestStatus state="pending" />
        : result === 'pending' ? null : <p className="text-xs text-clay">{result === 'limit'
          ? <T k="availability.request-limit">You have reached today's availability request limit.</T>
          : <T k="availability.request-error">This update request could not be sent. Refresh to check the listing and your enquiry.</T>}</p>}
    </div>}
  </div>;
}

export function AcceptCurrentQuote({ enquiry, terms }: { enquiry: string; terms: AskingTerms }) {
  const router = useRouter();
  const [status, setStatus] = useState('');
  const [pending, start] = useTransition();
  const hydrated = useHydrated();
  return <div className="space-y-2">
    <button type="button" className={button} disabled={!hydrated || pending || status === 'ok'} onClick={() => start(async () => {
      try {
        const response = await acceptAvailabilityQuote(enquiry, terms.version);
        setStatus(response);
        if (response === 'ok') router.refresh();
      } catch { setStatus('failed'); }
    })}><T k="availability.accept-current-quote">Accept the current asking terms</T></button>
    {status && <p role={status === 'ok' ? 'status' : 'alert'} className="text-xs">
      {status === 'ok' ? <T k="availability.quote-accepted">Current terms accepted. Your original quote stays in your history.</T>
        : <T k="availability.quote-retry">Refresh and review the current asking terms before accepting.</T>}
    </p>}
  </div>;
}
