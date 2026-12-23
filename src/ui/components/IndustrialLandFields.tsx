'use client';

import { landAreaUnits, landChoices, landDocuments, type IndustrialLand, type StandardAreaUnit } from '@/lib/industrial-land';
import type { TransactionType } from '@/lib/marketplace';
import { warehouseVehicles } from '@/lib/warehouse';
import { T } from '@/ui/content';

const field = 'mt-1 w-full rounded-sm border border-line bg-ivory px-2.5 py-2 text-sm text-graphite';
const label = 'block min-w-0 text-sm font-semibold';
const group = 'space-y-3 rounded-md border border-line bg-white p-4';
const standardUnits = Object.entries(landAreaUnits).filter(([unit]) => unit !== 'local');
type Measure = 'largest' | 'frontage' | 'depth' | 'approach' | 'adjoining' | 'plannedRoad' | 'gate' | 'power';
type Charge = 'upfront' | 'recurring' | 'brokerage' | 'deposit' | 'premium';
type Editor = { value: IndustrialLand; onChange: (next: IndustrialLand) => void; type: TransactionType };

export const newIndustrialLand = (): IndustrialLand => ({ offered: { value: '', unit: 'sqm' }, price: { amount: '', basis: 'total' } });

export function IndustrialLandOffer({ value, onChange, type }: Editor) {
  const { offered, price } = value;
  const changeArea = (next: IndustrialLand['offered']) => {
    const unit = next.unit === 'local' ? next.equivalent?.unit : next.unit;
    const nextPrice: IndustrialLand['price'] = price.basis === 'per_unit' && unit ? { ...price, unit } :
      { amount: price.amount, basis: 'total', ...(price.period && { period: price.period }) };
    onChange({ ...value, offered: next, price: nextPrice });
  };
  const unit = offered.unit === 'local' ? offered.equivalent?.unit : offered.unit;
  return <div className="grid gap-3 sm:grid-cols-2" aria-label="Industrial land offer">
    <label className={label}>Offered area<input inputMode="decimal" className={field} required value={offered.value}
      onChange={(e) => changeArea({ ...offered, value: e.target.value })} /></label>
    <label className={label}>Offered area unit<select aria-label="Offered area unit" className={field} value={offered.unit}
      onChange={(e) => { const unit = e.target.value as keyof typeof landAreaUnits; changeArea(unit === 'local'
        ? { value: offered.value, unit, localLabel: '' } : { value: offered.value, unit }); }}>
      {Object.entries(landAreaUnits).map(([u, name]) => <option value={u} key={u}>{name}</option>)}
    </select></label>
    {offered.unit === 'local' && <>
      <label className={label}>Local unit name<input className={field} maxLength={24} value={offered.localLabel}
        placeholder="e.g. bigha" onChange={(e) => changeArea({ ...offered, localLabel: e.target.value })} /></label>
      <p className="self-end text-xs text-stone">Enter a standard-unit equivalent if known. Local units vary by location.</p>
      <label className={label}>Equivalent area<input inputMode="decimal" className={field} value={offered.equivalent?.value ?? ''}
        onChange={(e) => changeArea({ ...offered, equivalent: e.target.value ? { value: e.target.value, unit: offered.equivalent?.unit ?? 'sqm' } : undefined })} /></label>
      <label className={label}>Equivalent unit<select aria-label="Equivalent unit" className={field} disabled={!offered.equivalent}
        value={offered.equivalent?.unit ?? 'sqm'} onChange={(e) => {
          if (offered.equivalent) changeArea({ ...offered, equivalent: { ...offered.equivalent, unit: e.target.value as StandardAreaUnit } });
        }}>
        {standardUnits.map(([u, name]) => <option key={u} value={u}>{name}</option>)}
      </select></label>
    </>}
    <label className={label}>Land asking amount (₹)<input inputMode="decimal" className={field} value={price.amount} required
      onChange={(e) => onChange({ ...value, price: { ...price, amount: e.target.value } })} /></label>
    <label className={label}>Land price basis<select aria-label="Land price basis" className={field} value={price.basis}
      onChange={(e) => onChange({ ...value, price: { amount: price.amount, basis: e.target.value as 'total' | 'per_unit',
        ...(e.target.value === 'per_unit' && unit ? { unit } : {}), ...(price.period && { period: price.period }) } })}>
      <option value="total">Total for the offer</option>{unit && <option value="per_unit">Per {landAreaUnits[unit]}</option>}
    </select></label>
    {type !== 'sale' && <label className={label}>Land billing period<select aria-label="Land billing period" className={field} value={price.period ?? ''}
      onChange={(e) => onChange({ ...value, price: { ...price, period: (e.target.value || undefined) as IndustrialLand['price']['period'] } })}>
      <option value="">Choose period</option><option value="month">Per month</option><option value="year">Per year</option>
    </select></label>}
  </div>;
}

export function IndustrialLandFields({ value, onChange, type, confirmed, onConfirm }: Editor & {
  confirmed: boolean; onConfirm: (checked: boolean) => void;
}) {
  const set = <K extends keyof IndustrialLand>(key: K, next: IndustrialLand[K]) => {
    const updated = { ...value };
    if (next === undefined) delete updated[key]; else updated[key] = next;
    onChange(updated);
  };
  function pick<K extends keyof typeof landChoices>(key: K, name: string, choices: readonly string[] = landChoices[key]) {
    return <label className={label}>{name}<select className={field} aria-label={name} value={value[key] ?? ''}
      onChange={(e) => {
        if (key === 'layout' && e.target.value !== 'Separate parcels') {
          const { largest: _, ...rest } = value;
          void _;
          onChange({ ...rest, layout: (e.target.value || undefined) as IndustrialLand['layout'] });
        } else set(key, (e.target.value || undefined) as IndustrialLand[K]);
      }}>
      <option value="">Unknown</option>{choices.map((option) => <option key={option}>{option}</option>)}
    </select></label>;
  }
  function text(key: 'district' | 'estate' | 'sector' | 'authority' | 'restrictions' | 'currentUse' | 'activity' | 'useRestrictions' |
    'unresolvedCosts' | 'surveyedOn' | 'accessDate' | 'useDate' | 'availableOn' | 'tenureExpiry', name: string, type = 'text') {
    return <label className={label}>{name}<input className={field} type={type} maxLength={240}
      value={value[key] ?? ''} onChange={(e) => set(key, e.target.value || undefined)} /></label>;
  }
  function measure(key: Measure, name: string) {
    const current = value[key];
    const units = key === 'largest' ? standardUnits : key === 'power' ? [['kVA', 'kVA'], ['kW', 'kW']] : [['m', 'm'], ['ft', 'ft']];
    return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_5rem] items-end gap-2">
      <label className={label}>{name}<input inputMode="decimal" className={field} value={current?.value ?? ''}
        onChange={(e) => set(key, e.target.value ? { value: e.target.value, unit: current?.unit ?? units[0][0] } as IndustrialLand[typeof key] : undefined)} /></label>
      <select className={field} aria-label={name + ' unit'} value={current?.unit ?? units[0][0]} disabled={!current}
        onChange={(e) => { if (current) set(key, { value: current.value, unit: e.target.value } as IndustrialLand[typeof key]); }}>
        {units.map(([u, title]) => <option key={u} value={u}>{title}</option>)}
      </select>
    </div>;
  }
  function cost(key: Charge, name: string) {
    const current = value[key];
    return <div className="space-y-2">
      <label className={label}>{name}<select className={field} aria-label={name} value={current?.status ?? ''}
        onChange={(e) => {
          const status = e.target.value;
          set(key, status === 'stated' ? { status, amount: '' } : status === 'none' || status === 'included' ? { status } : undefined);
        }}>
        <option value="">Unknown</option><option value="stated">Enter an amount</option>
        <option value="included">Included</option><option value="none">Not applicable</option>
      </select></label>
      {current?.status === 'stated' && <>
        <label className={label}>{name} amount (₹)<input className={field} inputMode="decimal" value={current.amount} required
          onChange={(e) => set(key, { ...current, amount: e.target.value })} /></label>
        <label className={label}>{name} payer<select aria-label={name + ' payer'} className={field} value={current.payer ?? ''}
          onChange={(e) => set(key, { ...current, payer: (e.target.value || undefined) as 'buyer' | 'lister' | 'shared' | undefined })}>
          <option value="">Unknown</option><option value="buyer">Buyer or tenant</option><option value="lister">Lister</option><option value="shared">Shared, share unconfirmed</option>
        </select></label>
        {key === 'recurring' && <label className={label}>Recurring charge period<select aria-label="Recurring charge period" className={field}
          value={current.period ?? ''} onChange={(e) => set(key, { ...current, period: (e.target.value || undefined) as 'month' | 'year' | undefined })}>
          <option value="">Unknown</option><option value="month">Monthly</option><option value="year">Annual</option>
        </select></label>}
      </>}
    </div>;
  }
  const columns = 'grid gap-3 sm:grid-cols-2';
  return <section aria-label="Industrial land specifications" className="space-y-3">
    <h3 className="font-serif-headline text-lg font-bold"><T k="land.specs">Industrial land specifications</T></h3>
    <p className="text-sm text-stone"><T k="land.public-fields">Buyers see these lister reports. Leave unknown fields empty and keep survey numbers, deed references and contacts in private records.</T></p>
    <details className={group}><summary className="cursor-pointer font-semibold"><T k="land.site">Site and parcel</T></summary><div className={columns}>
      {text('district', 'District')}{text('estate', 'Industrial area or estate')}{text('sector', 'Broad sector')}{text('authority', 'Reported authority')}
      {pick('condition', 'Site condition')}{pick('possession', 'Possession status')}{text('availableOn', 'Reported available from', 'date')}
      {pick('portion', 'Whole plot or portion')}{pick('layout', 'Parcel continuity')}{value.layout === 'Separate parcels' && measure('largest', 'Largest contiguous area')}
      {measure('frontage', 'Reported frontage')}{measure('depth', 'Reported depth')}{pick('shape', 'Plot shape')}{pick('corner', 'Corner status')}
      {text('surveyedOn', 'Parcel measurement date', 'date')}
    </div></details>
    <details className={group}><summary className="cursor-pointer font-semibold"><T k="land.access">Road and vehicle access</T></summary><div className={columns}>
      {measure('adjoining', 'Road adjoining the plot')}{measure('approach', 'Narrowest approach width')}{measure('plannedRoad', 'Planned road width')}{measure('gate', 'Clear gate width')}
      {pick('accessSource', 'Access report source')}{text('accessDate', 'Access report date', 'date')}{text('restrictions', 'Turning or timing restrictions')}
      <fieldset className="sm:col-span-2"><legend className={label}>Vehicles reportedly used</legend>
        {warehouseVehicles.map((vehicle) => <label key={vehicle} className="mr-3 inline-flex gap-2 text-sm">
          <input type="checkbox" checked={value.vehicles?.includes(vehicle) ?? false} onChange={(e) =>
            set('vehicles', e.target.checked ? [...(value.vehicles ?? []), vehicle] : value.vehicles?.filter((entry) => entry !== vehicle))} />{vehicle}
        </label>)}
      </fieldset>
    </div></details>
    <details className={group}><summary className="cursor-pointer font-semibold"><T k="land.tenure">Tenure and activity records</T></summary><div className={columns}>
      {pick('tenure', 'Tenure')}{pick('offer', 'What is offered', type === 'sale' ? ['Purchase', 'Transfer existing lease rights']
        : type === 'lease' ? ['New lease', 'Transfer existing lease rights'] : ['Rent'])}
      {text('tenureExpiry', 'Reported tenure expiry', 'date')}{pick('transfer', 'Reported transfer or subletting status')}{pick('dues', 'Unresolved dues status')}
      {text('currentUse', 'Reported current use')}{text('activity', 'Proposed activity to confirm')}{text('useRestrictions', 'Reported use restrictions')}
      {pick('useSource', 'Use report source')}{text('useDate', 'Use report date', 'date')}
      {landDocuments.map((name) => <label key={name} className={label}>{name}<select className={field} aria-label={name + ' availability'}
        value={value.documents?.[name] ?? ''} onChange={(e) => {
          const documents = { ...value.documents };
          if (e.target.value) documents[name] = e.target.value as NonNullable<IndustrialLand['documents']>[typeof name];
          else delete documents[name];
          set('documents', documents);
        }}>
        <option value="">Unknown</option><option>Reported available</option><option>Pending</option><option>Not applicable</option>
      </select></label>)}
    </div></details>
    <details className={group}><summary className="cursor-pointer font-semibold"><T k="land.services">Services</T></summary><div className={columns}>
      {measure('power', 'Sanctioned power')}{pick('powerStatus', 'Power connection status')}{pick('water', 'Water source')}
      {pick('drainage', 'Drainage')}{pick('effluent', 'Sewer or industrial effluent arrangements')}
    </div></details>
    <details className={group}><summary className="cursor-pointer font-semibold"><T k="land.charges">Additional land charges</T></summary><div className={columns}>
      {cost('upfront', 'One-time buyer charges')}{cost('recurring', 'Recurring charges')}{cost('brokerage', 'Brokerage')}
      {cost('deposit', 'Refundable deposit')}{type !== 'sale' && cost('premium', 'Lease premium')}{text('unresolvedCosts', 'Unresolved costs')}
    </div></details>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={confirmed}
      onChange={(e) => onConfirm(e.target.checked)} /><T k="land.confirm-availability">I checked the plot availability today.</T></label>
  </section>;
}
