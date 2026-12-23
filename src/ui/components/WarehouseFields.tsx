'use client';

import { accessSources, warehouseVehicles, type WarehouseFacts } from '@/lib/warehouse';

const field = 'mt-1 w-full rounded-sm border border-line bg-ivory px-2.5 py-2 text-sm text-graphite';
const label = 'block text-sm font-semibold text-graphite';
const section = 'space-y-3 rounded-md border border-line bg-white p-4';

type Props = {
  facts: WarehouseFacts;
  onChange: (value: WarehouseFacts) => void;
  confirmed: boolean;
  onConfirm: (value: boolean) => void;
};

type MeasureKey = 'usable' | 'height' | 'power' | 'approach' | 'gate';
type MoneyKey = 'maintenance' | 'other' | 'deposit' | 'brokerage';

export function WarehouseFields({ facts, onChange, confirmed, onConfirm }: Props) {
  const set = <K extends keyof WarehouseFacts>(key: K, value: WarehouseFacts[K]) => {
    const next = { ...facts };
    if (value === undefined) delete next[key];
    else next[key] = value;
    onChange(next);
  };

  function measure(key: MeasureKey, name: string, units: readonly (readonly [string, string])[]) {
    const current = facts[key];
    return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(4rem,0.45fr)] items-end gap-2">
      <label className={label}>{name}
        <input type="number" min="0.01" step="0.01" className={field}
          value={current?.value ?? ''} onChange={(e) => set(key, e.target.value ? { unit: current?.unit ?? units[0][0], value: e.target.value } as WarehouseFacts[typeof key] : undefined)} />
      </label>
      <select aria-label={`${name} unit`} className={field} value={current?.unit ?? units[0][0]} disabled={!current}
        onChange={(e) => { if (current) set(key, { value: current.value, unit: e.target.value } as WarehouseFacts[typeof key]); }}>
        {units.map(([unit, title]) => <option key={unit} value={unit}>{title}</option>)}
      </select>
    </div>;
  }

  function charge(key: MoneyKey, name: string) {
    const current = facts[key];
    const recurring = key === 'maintenance' || key === 'other';
    return <div className="min-w-0 space-y-2">
      <label className={label}>{name}
        <select className={field} value={current?.status ?? ''} onChange={(e) => {
          const status = e.target.value;
          set(key, status === 'stated' ? { status, amount: '' } : status === 'none' ? { status } : status === 'included' && recurring ? { status } : undefined);
        }}>
          <option value="">Unknown</option><option value="stated">Enter an amount</option>
          {recurring && <option value="included">Included in base rent</option>}
          <option value="none">Not applicable</option>
        </select>
      </label>
      {current?.status === 'stated' && <>
        <label className={label}>{name} amount (₹)
          <input type="number" min="0" step="0.01" required className={field} value={current.amount} onChange={(e) => set(key, { ...current, amount: e.target.value })} />
        </label>
        {recurring && <div className="grid grid-cols-2 gap-2">
          <label className={label}>{name} basis
            <select className={field} value={'basis' in current ? current.basis ?? '' : ''}
              onChange={(e) => set(key, { ...current, basis: (e.target.value || undefined) as 'total' | 'per_sqft' | undefined })}>
              <option value="">Unknown</option><option value="total">Total</option><option value="per_sqft">Per billed sq ft</option>
            </select>
          </label>
          <label className={label}>{name} billing period
            <select className={field} value={'period' in current ? current.period ?? '' : ''}
              onChange={(e) => set(key, { ...current, period: (e.target.value || undefined) as 'month' | 'year' | undefined })}>
              <option value="">Unknown</option><option value="month">Monthly</option><option value="year">Annual</option>
            </select>
          </label>
        </div>}
      </>}
    </div>;
  }

  const lengths = [['ft', 'ft'], ['m', 'm']] as const;
  return <section className="space-y-3" aria-label="Warehouse specifications">
    <h3 className="font-serif-headline text-lg font-bold">Warehouse specifications</h3>
    <p className="text-sm text-stone">Leave unknown details empty. Buyers see the figures as lister-reported.</p>
    <details className={section} open>
      <summary className="cursor-pointer font-semibold">Space and building</summary>
      <div className="grid gap-3 sm:grid-cols-2">
        {measure('usable', 'Usable covered area', [['sqft', 'sq ft'], ['sqm', 'sq m']])}
        {measure('height', 'Clear height at lowest obstruction', lengths)}
        <label className={label}>Loading docks<input type="number" min="0" max="1000" step="1" className={field}
          value={facts.docks ?? ''} onChange={(e) => set('docks', e.target.value === '' ? undefined : Number(e.target.value))} /></label>
        <label className={label}>Ground-level loading<select className={field} value={facts.ground === undefined ? '' : String(facts.ground)}
          onChange={(e) => set('ground', e.target.value ? e.target.value === 'true' : undefined)}>
          <option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option>
        </select></label>
        {measure('power', 'Sanctioned power', [['kW', 'kW'], ['kVA', 'kVA']])}
      </div>
    </details>
    <details className={section}>
      <summary className="cursor-pointer font-semibold">Vehicle access</summary>
      <div className="grid gap-3 sm:grid-cols-2">
        {measure('approach', 'Narrowest approach width', lengths)}
        {measure('gate', 'Clear gate width', lengths)}
        <fieldset className="space-y-1 sm:col-span-2"><legend className={label}>Vehicles reported to have entered</legend>
          {warehouseVehicles.map((vehicle) => <label key={vehicle} className="mr-4 inline-flex items-center gap-2 text-sm">
            <input type="checkbox" checked={facts.vehicles?.includes(vehicle) ?? false} onChange={(e) => set('vehicles', e.target.checked ? [...(facts.vehicles ?? []), vehicle] : facts.vehicles?.filter((v) => v !== vehicle))} />{vehicle}
          </label>)}
        </fieldset>
        <label className={`${label} sm:col-span-2`}>Turning or timing restrictions<textarea rows={2} maxLength={300} className={field}
          value={facts.restrictions ?? ''} onChange={(e) => set('restrictions', e.target.value || undefined)} /></label>
        <label className={label}>Access report source<select className={field} value={facts.accessSource ?? ''}
          onChange={(e) => set('accessSource', (e.target.value || undefined) as WarehouseFacts['accessSource'])}>
          <option value="">Unknown</option>{accessSources.map((source) => <option key={source}>{source}</option>)}
        </select></label>
        <label className={label}>Last reported access check<input type="date" className={field} value={facts.accessDate ?? ''}
          onChange={(e) => set('accessDate', e.target.value || undefined)} /></label>
      </div>
      <p className="text-sm text-stone">Share public access conditions only. Leave out contact details, exact address and private notes.</p>
    </details>
    <details className={section}>
      <summary className="cursor-pointer font-semibold">Additional costs</summary>
      <div className="grid gap-4 sm:grid-cols-2">
        {charge('maintenance', 'Maintenance')}{charge('other', 'Other recurring charges')}
        {charge('deposit', 'Refundable deposit')}{charge('brokerage', 'One-time brokerage')}
      </div>
    </details>
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => onConfirm(e.target.checked)} />
      I checked the warehouse availability today.
    </label>
  </section>;
}
