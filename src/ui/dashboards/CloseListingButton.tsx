'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { markListingSold } from '@/app/(app)/actions';
import type { Listing } from '@/ui/types';
import { T } from '@/ui/content';

export const closureLabel = (listing: Listing) => listing.listingType === 'Rent' ? 'Rented'
  : listing.listingType === 'Lease' ? 'Leased' : 'Sold';

export function CloseListingButton({ listing }: { listing: Listing }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<'closed' | 'error'>();
  const router = useRouter();
  const label = closureLabel(listing).toLowerCase();
  function close() {
    if (!window.confirm(`Mark this listing as ${label}? It will be hidden from buyers and future visits will be cancelled.`)) return;
    start(async () => {
      try {
        const saved = await markListingSold(listing.id);
        setResult(saved.ok ? 'closed' : 'error');
        router.refresh();
      } catch {
        setResult('error');
      }
    });
  }
  return <div className="space-y-1">
    <button type="button" onClick={close} disabled={pending || result === 'closed'}
      className="rounded-sm border border-line px-3 py-2 text-xs font-bold text-graphite disabled:opacity-50">
      {pending ? <T k="listing.close-pending">Saving…</T> : `Mark as ${label}`}
    </button>
    {result === 'error' && <p role="alert" className="text-xs text-clay"><T k="listing.close-error">Could not close this listing. Check its current availability.</T></p>}
    {result === 'closed' && <p role="status" className="text-xs text-moss">{closureLabel(listing)}</p>}
  </div>;
}
