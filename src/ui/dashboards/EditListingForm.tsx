'use client';
import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { updateListingAction } from '@/app/(app)/edit-actions';
import { LocationPicker, type LatLng } from '../components/LocationPicker';
import { WarehouseFields } from '../components/WarehouseFields';
import { WarehouseCosts } from '../components/WarehouseDecision';
import type { TransactionType } from '@/lib/marketplace';
import type { WarehouseFacts } from '@/lib/warehouse';
import { useHydrated } from '@/lib/use-hydrated';
import { IndustrialLandFields, IndustrialLandOffer } from '../components/IndustrialLandFields';
import { IndustrialLandSummary } from '../components/IndustrialLandDecision';
import { readIndustrialLand, type IndustrialLand } from '@/lib/industrial-land';

export type EditInitial = {
  id: string; title: string; status: string; cityName: string; citySlug: string; description: string; priceCr: string; area: string;
  microMarket: string; roadWidth: string; powerLoad: string; contactPhone: string; lat: number | null; lng: number | null;
  rental: boolean; areaUnit: string; askingBasis: '' | 'total' | 'per_sqft';
  billingPeriod: '' | 'month' | 'year'; chargeableAreaSqft: string;
};

const input = 'market-field';
const label = 'market-label min-w-0';

export function EditListingForm({ initial, transaction, warehouse, industrialLand, returnTo }: {
  initial: EditInitial; transaction: TransactionType; warehouse?: WarehouseFacts; industrialLand?: IndustrialLand; returnTo: string;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [f, setF] = useState(initial);
  const [facts, setFacts] = useState(warehouse);
  const [confirmed, setConfirmed] = useState(false);
  const [land, setLand] = useState(industrialLand);
  const [confirmedLand, setConfirmedLand] = useState(false);
  const [pin, setPin] = useState<LatLng | null>(initial.lat != null && initial.lng != null ? { lat: initial.lat, lng: initial.lng } : null);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const set = (k: keyof EditInitial) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const saveDraft = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'draft';
    setError('');
    if (f.status === 'live' && !window.confirm('This listing will be hidden until our team reviews your changes. Continue?')) return;
    start(async () => {
      const r = await updateListingAction({
        id: f.id, description: f.description, priceCr: f.priceCr, area: f.area, microMarket: f.microMarket,
        roadWidth: f.roadWidth, powerLoad: f.powerLoad, contactPhone: f.contactPhone, lat: pin?.lat ?? null, lng: pin?.lng ?? null,
        askingBasis: f.askingBasis || undefined, billingPeriod: f.billingPeriod, chargeableAreaSqft: f.chargeableAreaSqft,
        saveDraft, warehouse: facts, confirmWarehouseAvailability: confirmed,
        industrialLand: land, confirmLandAvailability: confirmedLand,
      });
      if ('error' in r) setError(r.error);
      else router.push(returnTo);
    });
  };

  return (
    <form onSubmit={submit} className="mx-auto min-w-0 max-w-3xl space-y-4">
      <div className="rounded-md border border-line bg-white p-5">
        <div className="text-xs font-bold uppercase tracking-wider text-stone">{f.cityName}</div>
        <h2 className="font-serif-headline text-xl font-bold">{f.title}</h2>
        <p className="mt-1 text-sm text-stone">The title and city stay the same. To change them, post a new listing.</p>
      </div>

      <div className="grid gap-4 rounded-md border border-line bg-white p-5 sm:grid-cols-2">
        {land ? <div className="sm:col-span-2"><IndustrialLandOffer value={land} onChange={setLand} type={transaction} /></div> : <>
        <label className={label}>{f.rental ? 'Asking amount (₹)' : 'Price (₹ crore)'}
          <input value={f.priceCr} onChange={set('priceCr')} inputMode="decimal" required className={input} />
        </label>
        <label className={label}>Area ({f.areaUnit})
          <input value={f.area} onChange={set('area')} inputMode="decimal" required className={input} />
        </label>
        {f.rental && <>
          <label className={label}>Asking basis<select value={f.askingBasis} onChange={set('askingBasis')} className={input}>
            <option value="">Unverified legacy basis</option><option value="total">Total for the property</option><option value="per_sqft">Per sq ft</option>
          </select></label>
          <label className={label}>Billing period<select value={f.billingPeriod} onChange={set('billingPeriod')} className={input}>
            <option value="">Unverified legacy period</option><option value="month">Per month</option><option value="year">Per year</option>
          </select></label>
          {(f.askingBasis === 'per_sqft' || facts) && <label className={label}>Chargeable area (sq ft)
            <input value={f.chargeableAreaSqft} onChange={set('chargeableAreaSqft')} className={input} required={f.askingBasis === 'per_sqft' && Boolean(f.billingPeriod)} />
          </label>}
        </>}
        <label className={`${label} sm:col-span-2`}>Area or locality
          <input value={f.microMarket} onChange={set('microMarket')} className={input} />
        </label>
        <label className={label}>Road access
          <input value={f.roadWidth} onChange={set('roadWidth')} placeholder="e.g. 30 m wide road" className={input} />
        </label>
        <label className={label}>Power
          <input value={f.powerLoad} onChange={set('powerLoad')} placeholder="e.g. 33 KV line nearby" className={input} />
        </label>
        </>}
        <label className={`${label} sm:col-span-2`}>{land ? 'Private review notes' : 'Description'}
          <textarea value={f.description} onChange={set('description')} rows={6} className={input} />
          <span className="mt-1 block font-normal text-stone">{f.description.length} / 4000{land ? '. Only the review team sees this note.' : '. Longer, clear descriptions get more enquiries.'}</span>
        </label>
        <label className={label}>Contact number (10 digits)
          <input value={f.contactPhone} onChange={set('contactPhone')} inputMode="tel" required className={input} />
          <span className="mt-1 block font-normal text-stone">Shown only to signed-in buyers who unlock it.</span>
        </label>
      </div>

      {facts && <div className="space-y-4">
        <WarehouseFields facts={facts} onChange={setFacts} confirmed={confirmed} onConfirm={setConfirmed} />
        <WarehouseCosts facts={facts} terms={{ type: transaction, amount: Number(f.priceCr) || null, basis: f.askingBasis || 'unknown',
          period: f.billingPeriod || null, chargeable_sqft: Number(f.chargeableAreaSqft) || null, version: -1 }} />
      </div>}
      {land && <div className="space-y-4">
        <IndustrialLandFields value={land} onChange={setLand} type={transaction} confirmed={confirmedLand} onConfirm={setConfirmedLand} />
        {readIndustrialLand(land, transaction) && <IndustrialLandSummary facts={land} type={transaction} />}
      </div>}

      <div className="rounded-md border border-line bg-white p-5">
        <h3 className="font-serif-headline text-lg font-bold">Exact location</h3>
        <p className="mb-3 text-sm text-stone">Click the map to place the pin. Listings with a pin appear in near-me search.</p>
        <LocationPicker value={pin} onChange={setPin} citySlug={f.citySlug} />
      </div>

      {error && <p role="alert" className="rounded-sm border border-clay bg-white p-3 text-sm text-clay">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {f.status === 'draft' && <button type="submit" value="draft" disabled={!hydrated || pending} className="market-secondary">Save draft</button>}
        <button type="submit" disabled={!hydrated || pending} className="paint-graphite rounded-sm px-6 py-3 text-sm font-bold text-ivory disabled:opacity-60">{pending ? 'Saving…' : f.status === 'draft' || f.status === 'rejected' ? 'Submit for review' : 'Save changes'}</button>
        <Link href={returnTo} className="rounded-sm border border-line px-5 py-3 text-sm font-semibold text-graphite">Cancel</Link>
        <span className="text-xs text-stone">Photos cannot be changed here yet.</span>
      </div>
    </form>
  );
}
