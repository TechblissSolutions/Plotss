'use client';

import { useState } from 'react';
import type { TransactionType } from '@/lib/marketplace';
import { emptyLandCriteria, formatLandMoney, landAreaLabel, landAreaM2, landAreaUnits, landCosts, landDocuments, landFit, landQuestions,
  type IndustrialLand, type LandCriteria, type LandDetail } from '@/lib/industrial-land';
import { T } from '@/ui/content';
import type { AvailabilitySummary } from '@/lib/verification';
import { AvailabilityLabel } from './PropertyVerification';
import { loadRequirement } from '@/app/(app)/requirement-actions';
import { compatibleLandCriteria } from '@/lib/industrial-land';

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 8 });
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const indiaDate = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' });
const unknown = 'Needs confirmation';
const measure = (value?: { value: string; unit: string }) => value ? `${number.format(Number(value.value))} ${value.unit}` : unknown;

export function IndustrialLandCosts({ facts, type }: { facts: IndustrialLand; type: TransactionType }) {
  const { asking, base, lines, knownUpfront, knownMonthly, upfrontUnknown, recurringUnknown } = landCosts(facts, type);
  const rate = facts.price.basis === 'per_unit' && facts.price.unit ? `${rupees.format(Number(facts.price.amount))} per ${landAreaUnits[facts.price.unit]}` : '';
  const pricedArea = facts.offered.unit === 'local' ? facts.offered.equivalent : facts.offered;
  return <div className="space-y-2 rounded-sm border border-line bg-white p-3 text-sm" aria-label="Industrial land cost breakdown">
    <p><strong>{type === 'sale' ? 'Total asking price' : 'Asking rent'}</strong> <span>{formatLandMoney(asking)}</span>
      {facts.price.period ? ` per ${facts.price.period}` : ''}</p>
    {rate && pricedArea && <p className="text-xs text-stone">{rate} × {landAreaLabel(pricedArea)}</p>}
    {type !== 'sale' && <p>Monthly rent equivalent <strong>{formatLandMoney(base)}</strong></p>}
    <dl className="space-y-1">
      {lines.map(({ name, current, amount }) => <div key={name} className="flex items-start justify-between gap-2">
        <dt>{name}</dt><dd className="text-right">
          {current?.status === 'included' ? 'Included' : current?.status === 'none' ? 'Not applicable'
            : current?.status !== 'stated' ? unknown : <>
              <span>{rupees.format(Number(current.amount))}{current.period ? ` per ${current.period}` : ''}</span>
              <span className="block text-xs text-stone">{current.payer === 'lister' ? 'Lister pays' : current.payer === 'buyer' ? 'Buyer or tenant pays'
                : current.payer === 'shared' ? 'Buyer share needs confirmation' : 'Payer needs confirmation'}{amount === null && name === 'Recurring charges' && !current.period ? ' · Billing period needs confirmation' : ''}</span>
            </>}
        </dd>
      </div>)}
    </dl>
    <p className="border-t border-line pt-2 font-semibold">{type === 'sale' ? 'Known purchase subtotal' : 'Known nonrefundable upfront charges'} <span>{formatLandMoney(knownUpfront)}</span></p>
    {type !== 'sale' && <p className="font-semibold">Known recurring monthly charges <span>{formatLandMoney(knownMonthly)}</span></p>}
    <p className="text-xs text-stone"><T k="land.upfront-separate">The refundable deposit is separate. A known subtotal covers the explicitly stated buyer charges.</T></p>
    {upfrontUnknown.length + recurringUnknown.length > 0 && <p className="text-xs text-stone">Needs confirmation: {[...upfrontUnknown, ...recurringUnknown].join(', ')}.</p>}
    {facts.unresolvedCosts && <p className="text-xs text-stone">{facts.unresolvedCosts}</p>}
  </div>;
}

export function IndustrialLandFitInputs({ criteria, onChange }: { criteria: LandCriteria; onChange: (next: LandCriteria) => void }) {
  const field = 'mt-1 block w-full rounded-sm border border-line px-2 py-2 text-sm';
  const inputs = [['area', 'Minimum contiguous area (m²)'], ['frontage', 'Minimum frontage (m)'], ['approach', 'Minimum approach width (m)'],
    ['power', 'Required power'], ['budget', 'Maximum budget (₹)']] as const;
  return <div className="grid gap-2 text-sm sm:grid-cols-2">
    {inputs.map(([key, title]) => <label key={key} className="min-w-0">{title}<input className={field} inputMode="decimal" value={criteria[key]}
      onChange={(e) => onChange({ ...criteria, [key]: e.target.value })} /></label>)}
    <label>Required power unit<select className={field} aria-label="Required power unit" value={criteria.powerUnit}
      onChange={(e) => onChange({ ...criteria, powerUnit: e.target.value as LandCriteria['powerUnit'] })}>
      <option>kVA</option><option>kW</option>
    </select></label>
    <label>Budget basis<select className={field} aria-label="Budget basis" value={criteria.budgetBasis}
      onChange={(e) => onChange({ ...criteria, budgetBasis: e.target.value as LandCriteria['budgetBasis'] })}>
      <option value="purchase">Purchase with known upfront charges</option><option value="monthly">Recurring monthly charges</option>
      <option value="upfront">Lease upfront charges, excluding refundable deposit</option>
    </select></label>
  </div>;
}

export function IndustrialLandFit({ facts, type, criteria }: { facts: IndustrialLand; type: TransactionType; criteria: LandCriteria }) {
  return <div aria-live="polite" className="space-y-1 text-sm font-semibold">
    {landFit(facts, type, criteria).map((line) => <p key={line}>{line}</p>)}
  </div>;
}

export function IndustrialLandSummary({ facts, type }: { facts: IndustrialLand; type: TransactionType }) {
  const sqm = landAreaM2(facts.offered);
  return <div className="space-y-2 text-sm">
    <p><strong>Offered area</strong> {landAreaLabel(facts.offered)}{facts.offered.unit !== 'sqm' && (sqm === null
      ? ' · standard-unit equivalent needs confirmation' : ` · ${number.format(sqm)} m²`)}</p>
    <p>{facts.layout ?? 'Contiguous area needs confirmation'}{facts.largest && ` · largest parcel ${landAreaLabel(facts.largest)}`}{facts.portion && ` · ${facts.portion}`}</p>
    <p>Frontage {measure(facts.frontage)} · narrowest approach {measure(facts.approach)}</p>
    <p>Tenure {facts.tenure ?? unknown}{facts.offer && ` · ${facts.offer}`}</p>
    <IndustrialLandCosts facts={facts} type={type} />
  </div>;
}

export function IndustrialLandDecision({ detail, type, city, availability, onDraft }: {
  detail: LandDetail; type: TransactionType; city: string; availability?: AvailabilitySummary; onDraft: (note: string) => void;
}) {
  const [criteria, setCriteria] = useState<LandCriteria>({ ...emptyLandCriteria, ...(type !== 'sale' && { budgetBasis: 'monthly' }) });
  const [savedStatus, setSavedStatus] = useState('');
  const [proposedCriteria, setProposedCriteria] = useState<LandCriteria | null>(null);
  const { facts, reportedAt, availableUntil, documents } = detail;
  const questions = landQuestions(facts, type, availability ? availability.state === 'recent' ? availability.reportedAt : null : reportedAt);
  return <section aria-labelledby="industrial-land-decision" className="space-y-3 rounded-md border border-line bg-white p-5">
    <h3 id="industrial-land-decision" className="font-serif-headline text-lg font-bold"><T k="land.before-visit">Before you visit</T></h3>
    <p className="text-xs text-stone"><T k="land.reported">The lister reported these plot details. Confirm measurements, the full access route and activity-specific evidence before relying on the offer.</T></p>
    <IndustrialLandSummary facts={facts} type={type} />
    {availability ? <AvailabilityLabel value={availability} /> : <p className="text-sm"><strong>Availability</strong> {reportedAt
      ? `Lister confirmed on ${indiaDate.format(new Date(reportedAt))}` : 'Last check needs confirmation'}
      {availableUntil && ` · listed until ${indiaDate.format(new Date(availableUntil))}`}</p>}
    {facts.availableOn && <p className="text-sm"><T k="land.reported-available-from">Reported available from</T>{' '}{facts.availableOn}</p>}
    <div className="space-y-1 text-sm">
      {(facts.district || facts.estate || facts.sector) && <p>{[facts.district, facts.estate, facts.sector].filter(Boolean).join(' · ')}</p>}
      <p>Reported authority {facts.authority ?? unknown} · {facts.condition ?? 'Site condition unknown'} · {facts.possession ?? 'Possession unknown'}</p>
      <p>Depth {measure(facts.depth)}{facts.shape && ` · ${facts.shape}`}{facts.corner && ` · ${facts.corner}`}{facts.surveyedOn && ` · measured ${facts.surveyedOn}`}</p>
      <p>Road adjoining the plot {measure(facts.adjoining)} · narrowest approach {measure(facts.approach)}</p>
      {(facts.plannedRoad || facts.gate) && <p>Planned road {measure(facts.plannedRoad)} · clear gate {measure(facts.gate)}</p>}
      {(facts.accessSource || facts.accessDate) && <p>{[facts.accessSource, facts.accessDate].filter(Boolean).join(' · ')}</p>}
      {facts.vehicles?.length ? <p>Reported vehicles {facts.vehicles.join(', ')}. Confirm access for your vehicle.</p> : <p>Vehicle access needs confirmation.</p>}
      {facts.restrictions && <p>{facts.restrictions}</p>}
      <p>Transfer or subletting {facts.transfer ?? unknown} · dues {facts.dues ?? unknown}{facts.tenureExpiry && ` · tenure expires ${facts.tenureExpiry}`}</p>
      <p>Reported use {facts.currentUse ?? unknown}{facts.activity && ` · proposed activity to confirm: ${facts.activity}`}. Activity-specific permission needs confirmation.</p>
      {(facts.useRestrictions || facts.useDate || facts.useSource) && <p>{[facts.useRestrictions, facts.useSource, facts.useDate].filter(Boolean).join(' · ')}</p>}
      <p>Sanctioned power {measure(facts.power)} · {facts.powerStatus ?? 'connection status needs confirmation'}</p>
      <p>Water {facts.water ?? unknown} · drainage {facts.drainage ?? unknown} · sewer or effluent {facts.effluent ?? unknown}</p>
    </div>
    <details className="space-y-2 rounded-sm border border-line p-3 text-sm">
      <summary className="cursor-pointer font-semibold">Document information</summary>
      <p className="text-xs text-stone">Platform review refers to the supplied document. Confirm how it applies to your proposed deal and activity.</p>
      <dl>{landDocuments.map((name) => <div key={name} className="flex justify-between gap-2">
        <dt>{name}</dt><dd className="text-right">{documents[name] ?? facts.documents?.[name] ?? unknown}</dd>
      </div>)}</dl>
    </details>
    <div className="space-y-1">
      <button type="button" className="text-sm font-semibold text-clay underline" onClick={async () => {
        try {
          const saved = await loadRequirement();
          const next = saved && compatibleLandCriteria(saved, type, city, criteria);
          setProposedCriteria(next);
          setSavedStatus(next ? 'Preview the saved values as comparison inputs. This comparison uses contiguous area and known costs.'
            : 'Sign in and save a compatible area or budget on your buyer dashboard to use it here.');
        } catch {
          setProposedCriteria(null);
          setSavedStatus('Could not load the saved requirement. Enter your thresholds below.');
        }
      }}>Use compatible saved requirement</button>
      {savedStatus && <p role="status" className="text-xs text-stone">{savedStatus}</p>}
      {proposedCriteria && <div className="space-y-1 text-sm">
        <p>{proposedCriteria.area && `Contiguous area · ${proposedCriteria.area} m². `}
          {proposedCriteria.budget && `Known ${proposedCriteria.budgetBasis} limit · ₹${proposedCriteria.budget}.`}</p>
        <button type="button" className="text-clay underline" onClick={() => { setCriteria(proposedCriteria); setProposedCriteria(null); setSavedStatus(''); }}>
          <T k="land.apply-preview-values">Apply these comparison inputs</T></button>
      </div>}
    </div>
    <IndustrialLandFitInputs criteria={criteria} onChange={setCriteria} />
    <IndustrialLandFit facts={facts} type={type} criteria={criteria} />
    <button type="button" onClick={() => onDraft(questions.join('\n'))} className="rounded-sm border border-line px-3 py-2 text-sm font-semibold text-clay">
      <T k="land.draft-enquiry">Questions before visiting</T>
    </button>
  </section>;
}
