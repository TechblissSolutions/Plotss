'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { continueEnquiry } from '@/app/(site)/enquiry-continuation-actions';
import { continuationStorageKey } from '@/lib/enquiry-continuation';

export function EnquiryReturn() {
  const [offer, setOffer] = useState<{ key: string; slug: string }>();
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    let active = true;
    let entry: { key?: string };
    try { entry = JSON.parse(sessionStorage.getItem(continuationStorageKey) ?? '{}'); }
    catch { return; }
    const key = entry?.key;
    if (!key) return;
    void continueEnquiry(key, 'locate').then(value => {
      if (!active) return;
      if (value) setOffer({ key, slug: value.slug });
      else { sessionStorage.removeItem(continuationStorageKey); setExpired(true); }
    }).catch(() => { if (active) setExpired(true); });
    return () => { active = false; };
  }, []);
  if (expired) return <p role="status" className="container-site py-3">That enquiry draft is unavailable. Open the listing to start again.</p>;
  if (!offer) return null;
  return <section aria-label="Saved for sign-in" className="container-site py-3">
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-ivory p-3">
      <p className="min-w-0 flex-1 text-sm">Your enquiry draft is ready to review with the current asking terms.</p>
      <Link className="market-primary" href={`/listing/${encodeURIComponent(offer.slug)}#enquiry-schedule-form`}>Return to enquiry draft</Link>
      <button type="button" className="market-secondary" onClick={() => {
        sessionStorage.removeItem(continuationStorageKey);
        setOffer(undefined);
        void continueEnquiry(offer.key, 'discard').catch(() => {});
      }}>Discard draft</button>
    </div>
  </section>;
}
