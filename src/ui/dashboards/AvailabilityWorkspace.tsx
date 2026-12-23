'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { recordAvailability } from '@/app/(app)/availability-actions';
import { askingLabel } from '@/lib/marketplace';
import type { AvailabilityWorkspace as InventoryRow } from '@/lib/verification';
import { AvailabilityLabel } from '@/ui/components/PropertyVerification';
import { T } from '@/ui/content';
import type { Listing } from '@/ui/types';
import { CloseListingButton } from './CloseListingButton';
import { useHydrated } from '@/lib/use-hydrated';

function AvailabilityRow({ row, listing }: { row: InventoryRow; listing: Listing }) {
  const router = useRouter();
  const [status, setStatus] = useState('');
  const [pending, start] = useTransition();
  const disabled = !useHydrated() || pending;
  const [confirmPrice, setConfirmPrice] = useState(false);
  const attempt = useRef<{ key: string; operation: 'confirm' | 'pause'; price: boolean }>(null);
  const button = 'rounded-sm border border-line px-3 py-2 text-xs font-semibold disabled:opacity-60';
  function submit(operation: 'confirm' | 'pause') {
    const price = operation === 'confirm' && confirmPrice;
    if (attempt.current?.operation !== operation || attempt.current?.price !== price) {
      attempt.current = { key: crypto.randomUUID(), operation, price };
    }
    const key = attempt.current.key;
    setStatus('');
    start(async () => {
      try {
        const response = await recordAvailability({
          listing: row.id, revision: row.revision, event: row.event, key, operation, confirmPrice: price,
        });
        setStatus(response);
        if (response === 'ok' || response === 'conflict') { attempt.current = null; router.refresh(); }
      } catch { setStatus('failed'); }
    });
  }
  return <li className="space-y-2 py-4">
    <h3 className="font-semibold">{row.title}</h3>
    <AvailabilityLabel value={row.availability} />
    <p className="text-sm text-stone">{askingLabel(row.terms)}</p>
    {row.pending > 0 && <p className="text-sm">{row.pending} <T k="availability.workspace-pending">buyer update requests waiting</T></p>}
    {row.eligible && <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-1" disabled={disabled} checked={confirmPrice} onChange={(event) => setConfirmPrice(event.target.checked)} />
      <T k="availability.confirm-this-price">Also reconfirm the asking terms shown above</T>
    </label>}
    <div className="flex flex-wrap items-start gap-2">
      {row.eligible && <button type="button" disabled={disabled} onClick={() => submit('confirm')} className={`${button} paint-graphite text-ivory`}>
        {row.paused ? <T k="availability.restore">Restore and confirm availability</T> : <T k="availability.confirm">Still available</T>}
      </button>}
      <Link href={`/dashboard/edit/${row.id}`} className={button}><T k="availability.edit-terms">Update terms</T></Link>
      {row.eligible && !row.paused && <button type="button" disabled={disabled} onClick={() => submit('pause')} className={button}>
        <T k="availability.pause">Temporarily unavailable</T>
      </button>}
      {row.paused && listing.status === 'live' && <CloseListingButton listing={listing} />}
    </div>
    {row.eligible && <p className="text-xs text-stone"><T k="availability.workspace-impact">Pausing hides the listing and asks affected visitors to reconfirm. Restoring a listing leaves existing appointments as they are.</T></p>}
    {status && <p role={status === 'ok' ? 'status' : 'alert'} className="text-sm">
      {status === 'ok' ? <T k="availability.update-saved">Availability update saved.</T>
        : <T k="availability.update-conflict">The update could not be applied. Review the current listing and try again.</T>}
    </p>}
  </li>;
}

export function AvailabilityWorkspace({ rows, listings }: { rows: InventoryRow[]; listings: Listing[] }) {
  const visible = rows.flatMap((row) => {
    const listing = listings.find((entry) => entry.id === row.id);
    return listing ? [{ row, listing }] : [];
  });
  if (!visible.length) return null;
  return <section aria-labelledby="availability-workspace" className="my-6 rounded-md border border-line bg-white p-5">
    <h2 id="availability-workspace" className="font-serif-headline text-xl font-bold"><T k="availability.workspace-title">Listing availability</T></h2>
    <ul className="divide-y divide-line">{visible.map(({ row, listing }) => (
      <AvailabilityRow key={row.id} row={row} listing={listing} />
    ))}</ul>
  </section>;
}
