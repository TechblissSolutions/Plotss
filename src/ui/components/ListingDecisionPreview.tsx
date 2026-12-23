'use client';

import { useState } from 'react';
import { readComparisonIndustrialLand } from '@/app/(site)/industrial-land-actions';
import { readComparisonWarehouses } from '@/app/(site)/warehouse-actions';
import { landAreaLabel } from '@/lib/industrial-land';

type Decision = { area: string; approach: string };

export function ListingDecisionPreview({ id, plot }: { id: string; plot: boolean }) {
  const [facts, setFacts] = useState<Decision | 'loading' | 'unavailable'>();
  async function read() {
    setFacts('loading');
    try {
      if (plot) {
        const row = (await readComparisonIndustrialLand([id]))[id]?.facts;
        const parcel = row?.largest ?? (row?.layout === 'Single contiguous parcel' ? row.offered : undefined);
        setFacts({ area: parcel ? landAreaLabel(parcel) : 'Needs confirmation', approach: row?.approach ? `${row.approach.value} ${row.approach.unit}` : 'Needs confirmation' });
      } else {
        const row = (await readComparisonWarehouses([id]))[id]?.facts;
        setFacts({ area: row?.usable ? `${row.usable.value} ${row.usable.unit === 'sqft' ? 'sq ft' : 'm²'}` : 'Needs confirmation',
          approach: row?.approach ? `${row.approach.value} ${row.approach.unit}` : 'Needs confirmation' });
      }
    } catch { setFacts('unavailable'); }
  }
  return <details className="relative z-10 mt-1 text-sm" onToggle={event => { if (event.currentTarget.open && !facts) void read(); }}>
    <summary className="w-fit min-h-11 py-2.5 font-semibold text-clay">Area and access facts</summary>
    {facts === 'loading' ? <p role="status" className="text-stone">Loading facts…</p> : facts === 'unavailable' ?
      <p role="status" className="text-stone">Facts could not load. <button type="button" className="market-link" onClick={read}>Try again</button></p> : facts &&
      <dl className="space-y-1 text-stone"><div><dt className="inline font-semibold">{plot ? 'Largest contiguous area' : 'Usable covered area'}</dt> <dd className="inline">{facts.area}</dd></div>
        <div><dt className="inline font-semibold">Narrowest approach</dt> <dd className="inline">{facts.approach}</dd></div></dl>}
  </details>;
}
