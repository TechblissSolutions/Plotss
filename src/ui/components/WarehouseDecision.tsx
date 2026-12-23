'use client';

import { useState } from 'react';
import { askingLabel, type AskingTerms } from '@/lib/marketplace';
import type { AvailabilitySummary } from '@/lib/verification';
import { AvailabilityLabel } from './PropertyVerification';
import { expenseLabel, formatWarehouseMoney, warehouseCosts, warehouseFit, warehouseQuestions, type WarehouseDetails, type WarehouseFacts } from '@/lib/warehouse';

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const formatDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
const measure = (item?: { value: string; unit: string }) => item ? `${number.format(Number(item.value))} ${item.unit === 'sqft' ? 'sq ft' : item.unit === 'sqm' ? 'sq m' : item.unit}` : 'Needs confirmation';

export function WarehouseCosts({ terms, facts }: { terms: AskingTerms; facts: WarehouseFacts }) {
  const costs = warehouseCosts(terms, facts);
  return <div aria-label="Warehouse cost breakdown" className="space-y-2 rounded-md border border-line bg-white p-3 text-sm">
    <p className="font-semibold">Monthly charges</p>
    <p className="text-xs text-stone">{askingLabel(terms)}. Annual charges are divided by 12 for comparison.</p>
    <dl className="space-y-1">
      {costs.lines.map((line) => <div key={line.name} className="flex justify-between gap-3">
        <dt>{line.name}</dt><dd className="text-right font-tabular">{line.expense && line.expense.status !== 'stated' ? expenseLabel(line.expense) :
          line.amount !== null ? formatWarehouseMoney(line.amount) : 'Needs confirmation'}
          {line.expense?.status === 'stated' && <span className="block text-xs text-stone">{expenseLabel(line.expense, true)}</span>}
        </dd>
      </div>)}
      {costs.hasKnown && <div className="flex justify-between gap-3 border-t border-line pt-2 font-semibold">
        <dt>Known monthly charges</dt><dd className="font-tabular">{formatWarehouseMoney(costs.known)}</dd>
      </div>}
    </dl>
    {costs.exclusions.length > 0 && <p className="text-xs text-stone">Excluded until confirmed: {costs.exclusions.join(', ')}.</p>}
    {terms.chargeable_sqft === null && <p className="text-xs text-stone">Billed area is unknown. A per-square-foot charge needs this area and its billing period.</p>}
    <p className="text-xs text-stone">Upfront, separate from rent. Refundable deposit {expenseLabel(facts.deposit)}. Brokerage {expenseLabel(facts.brokerage)}.</p>
  </div>;
}

export function WarehouseFitInputs({ minArea, maxMonthly, setArea, setMonthly }: {
  minArea: string; maxMonthly: string; setArea: (value: string) => void; setMonthly: (value: string) => void;
}) {
  const field = 'mt-1 block w-full rounded-sm border border-line px-2.5 py-2 text-sm';
  return <div className="grid gap-2 text-sm sm:grid-cols-2">
    <label>Minimum usable area (sq ft)<input className={field} type="number" min="0.01" step="0.01" value={minArea}
      onChange={(event) => setArea(event.target.value)} /></label>
    <label>Maximum monthly charges (₹)<input className={field} type="number" min="0" step="0.01" value={maxMonthly}
      onChange={(event) => setMonthly(event.target.value)} /></label>
  </div>;
}

export function WarehouseFitResult({ terms, facts, minArea, maxMonthly }: { terms: AskingTerms; facts: WarehouseFacts; minArea: string; maxMonthly: string }) {
  const result = warehouseFit(terms, facts, minArea, maxMonthly);
  return <div aria-live="polite" className="space-y-1 text-sm font-semibold">
    {result.area && <p>{result.area}</p>}
    {result.budget && <p>{result.budget}</p>}
  </div>;
}

export function WarehouseDecision({ terms, warehouse, availability, onDraft }: {
  terms: AskingTerms;
  warehouse: WarehouseDetails;
  availability?: AvailabilitySummary;
  onDraft: (message: string) => void;
}) {
  const [minArea, setArea] = useState('');
  const [maxMonthly, setMonthly] = useState('');
  const { facts, reportedAt, availableUntil } = warehouse;
  const questions = warehouseQuestions(terms, facts, availability ? availability.state === 'recent' ? availability.reportedAt : null : reportedAt);
  return <section aria-labelledby="warehouse-decision-title" className="space-y-3 rounded-md border border-line bg-white p-5">
    <h3 id="warehouse-decision-title" className="font-serif-headline text-lg font-bold">Warehouse visit details</h3>
    <p className="text-xs text-stone">The lister reported these details. Confirm the dimensions, access and charges before visiting.</p>
    <div className="grid grid-cols-2 gap-2 text-sm">
      <p>Usable covered area <strong className="block">{measure(facts.usable)}</strong></p>
      <p>Billed area <strong className="block">{terms.chargeable_sqft === null ? 'Needs confirmation' : `${number.format(terms.chargeable_sqft)} sq ft`}</strong></p>
    </div>
    <WarehouseCosts terms={terms} facts={facts} />
    {availability ? <AvailabilityLabel value={availability} /> : <p className="text-sm"><strong>Availability:</strong> {reportedAt ? `Lister confirmed on ${formatDate.format(new Date(reportedAt))}` : 'Last check needs confirmation'}
      {availableUntil ? ` · available until ${formatDate.format(new Date(availableUntil))}` : ''}</p>}
    <div className="space-y-1 text-sm">
      <p><strong>Truck access needs confirmation for your vehicle.</strong></p>
      <p>Reported approach {measure(facts.approach)} · clear gate {measure(facts.gate)}</p>
      <p>{facts.vehicles?.length ? `Reported vehicles: ${facts.vehicles.join(', ')}.` : 'Vehicle types have not been reported.'}</p>
      {facts.restrictions && <p>{facts.restrictions}</p>}
      {(facts.accessSource || facts.accessDate) && <p>{facts.accessSource ?? 'Source not given'}{facts.accessDate ? ` · ${facts.accessDate}` : ''}</p>}
      <p>Clear height {measure(facts.height)} · loading docks {facts.docks ?? 'needs confirmation'}</p>
      <p>Ground-level loading {facts.ground === undefined ? 'needs confirmation' : facts.ground ? 'reported' : 'reported unavailable'} · power {measure(facts.power)}</p>
    </div>
    <WarehouseFitInputs {...{ minArea, maxMonthly, setArea, setMonthly }} />
    <WarehouseFitResult {...{ terms, facts, minArea, maxMonthly }} />
    {questions.length > 0 && <button type="button" onClick={() => onDraft(questions.join('\n'))}
      className="rounded-sm border border-line px-3 py-2 text-sm font-semibold text-clay">Questions before visiting</button>}
  </section>;
}
