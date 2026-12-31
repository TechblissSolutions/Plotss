'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { continueEnquiry } from '@/app/(site)/enquiry-continuation-actions';
import { readTabContinuation, removeTabContinuation } from '@/lib/enquiry-continuation';

export function EnquiryReturn() {
  const [offer, setOffer] = useState<{ key?: string; slug: string }>();
  useEffect(() => {
    let active = true;
    const entry = readTabContinuation();
    if (!entry) return;
    const located = entry.key ? continueEnquiry(entry.key, 'locate').catch(() => null) : Promise.resolve(null);
    void located.then(value => {
      if (active) setOffer(value ? { key: entry.key, slug: value.slug } : { slug: entry.slug });
    });
    return () => { active = false; };
  }, []);
  if (!offer) return null;
  return <section aria-label="Saved for sign-in" className="container-site py-3">
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-ivory p-3">
      <p className="min-w-0 flex-1 text-sm" role="status">{offer.key ? 'Your enquiry draft is ready to review with the current asking terms.' : 'That enquiry draft is unavailable. Return to the listing to write it again.'}</p>
      <Link className="market-primary" href={`/listing/${encodeURIComponent(offer.slug)}#enquiry-schedule-form`}>{offer.key ? 'Return to enquiry draft' : 'Return to listing enquiry'}</Link>
      <button type="button" className="market-secondary" onClick={() => {
        const key = removeTabContinuation();
        setOffer(undefined);
        if (key) void continueEnquiry(key, 'discard').catch(() => {});
      }}>Discard draft</button>
    </div>
  </section>;
}
