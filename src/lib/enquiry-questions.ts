import type { IndustrialLand } from './industrial-land';
import { landAreaLabel } from './industrial-land';
import type { AskingTerms } from './marketplace';
import type { MatchCriterion, MatchReason } from './matching';
import type { AvailabilitySummary, FactReview } from './verification';
import { expenseLabel, type WarehouseFacts } from './warehouse';

const questions = {
  area: ['Usable and billed area', 'Can you confirm the usable area and the area used to calculate the asking price?', 'measure'],
  height: ['Clear height', 'What is the lowest clear internal height under fixed obstructions?', 'measure'],
  docks: ['Loading docks', 'How many loading docks are usable, and what loading arrangements are available?', 'access'],
  vehicles: ['Truck and container access', 'Which vehicles are permitted, and where do they wait, unload and turn?', 'access'],
  approach: ['Approach road and gate', 'What are the narrowest approach and clear gate widths, and are there route restrictions?', 'access'],
  gate: ['Gate clearance', 'What are the clear width and height of the entrance gate?', 'access'],
  groundLoading: ['Ground-level loading', 'Where can a vehicle load or unload at ground level?', 'access'],
  power: ['Electricity and load', 'What electricity is connected or sanctioned, and is the capacity stated in kW or kVA?', 'services'],
  fire: ['Fire safety documents', 'Which current fire-safety records and systems can be inspected?', 'documents'],
  backup: ['Power backup', 'What equipment is connected to backup power, and what load can it support?', 'services'],
  flooring: ['Flooring and load', 'What are the floor condition and documented floor load capacity?', 'measure'],
  parking: ['Parking', 'What parking is available, and are there separate charges or restrictions?', 'access'],
  charges: ['Maintenance and charges', 'What maintenance and mandatory additional charges apply, and what is included in the stated price?', 'money'],
  deposit: ['Security deposit', 'What deposit is required, and when and under what conditions is it refundable?', 'money'],
  brokerage: ['Brokerage', 'What brokerage is payable, by whom and when?', 'money'],
  terms: ['Terms and conditions', 'Can you confirm the term, escalation, lock-in and notice conditions that apply?', 'money'],
  hours: ['Operating hours', 'What operating, loading and gate hours are allowed?', 'access'],
  availability: ['Possession and availability', 'Is the property still available, and what is the earliest possession date?', 'services'],
  tenure: ['Ownership and tenure', 'What is the ownership or tenure basis, and what documents can confirm it?', 'documents'],
  activity: ['Permitted activities', 'Which activities are permitted, and which authority or record establishes that?', 'documents'],
  landUse: ['Land use', 'What use is currently recorded for the land, and when was it confirmed?', 'documents'],
  frontage: ['Frontage and depth', 'Can you confirm the measured frontage and depth of the offered portion?', 'measure'],
  contiguous: ['Contiguous area', 'What is the area of the largest contiguous parcel, and how are separate parcels identified?', 'measure'],
  water: ['Water and drainage', 'What water and drainage are available now, and which services are planned?', 'services'],
  approvals: ['Applicable approvals', 'What approvals apply to this property, and which remain pending?', 'documents'],
  conversion: ['Land conversion', 'Has the land use been converted for the offered industrial activity, and what record confirms it?', 'documents'],
  sitePlan: ['Boundaries and evidence', 'Can the boundary and measured area be checked against current supporting documents?', 'documents'],
  purchase: ['Additional purchase charges', 'What compulsory purchase charges and one-time costs are payable beyond the asking price?', 'money'],
  negotiation: ['Negotiation and possession', 'Are the asking terms negotiable, and what conditions affect possession?', 'money'],
  specifications: ['Property specification', 'Can you confirm the dimensions and specifications relevant to this listing?', 'measure'],
  visit: ['Site visit arrangements', 'What dates and access arrangements are available for a site visit?', 'access'],
} as const;

export type QuestionId = keyof typeof questions;
export const questionText = (id: QuestionId) => questions[id][1];
export const questionEntry = (value: string | string[] | undefined) => typeof value === 'string' && Object.hasOwn(questions, value) ? value as QuestionId : undefined;
export const questionCategories = { measure: 'Space and dimensions', access: 'Access and visits', services: 'Services and availability', documents: 'Documents', money: 'Costs and terms' } as const;
type Kind = 'warehouse' | 'land' | 'other';
export type QuestionContext = {
  kind: Kind; terms?: AskingTerms; warehouse?: WarehouseFacts; land?: IndustrialLand;
  availability?: AvailabilitySummary; review?: FactReview | null; reasons?: MatchReason[]; suggested?: QuestionId;
};

const library: Record<Kind, QuestionId[]> = {
  warehouse: ['area', 'height', 'docks', 'groundLoading', 'vehicles', 'approach', 'gate', 'power', 'backup', 'fire', 'flooring', 'parking', 'charges', 'deposit', 'terms', 'brokerage', 'hours', 'availability', 'sitePlan', 'visit'],
  land: ['tenure', 'activity', 'landUse', 'conversion', 'frontage', 'approach', 'gate', 'contiguous', 'power', 'water', 'approvals', 'sitePlan', 'purchase', 'negotiation', 'availability', 'deposit', 'brokerage', 'visit'],
  other: ['specifications', 'area', 'approach', 'gate', 'parking', 'power', 'water', 'charges', 'deposit', 'terms', 'approvals', 'sitePlan', 'availability', 'visit'],
};

const questionForReason: Record<MatchCriterion, QuestionId> = {
  usable: 'area', billed: 'area', offered: 'sitePlan', maxOffered: 'sitePlan', contiguous: 'contiguous', baseBudget: 'terms',
  costBudget: 'charges', deposit: 'deposit', upfrontBudget: 'purchase', approach: 'approach', gate: 'approach', height: 'height',
  docks: 'docks', ground: 'docks', frontage: 'frontage', depth: 'frontage', power: 'power', tenure: 'tenure',
  requiredDate: 'availability', recent: 'availability', areaEvidence: 'sitePlan', usableEvidence: 'sitePlan',
};

const measured = (value?: { value: string; unit: string }) => value && `${value.value} ${value.unit === 'sqft' ? 'sq ft' : value.unit === 'sqm' ? 'm²' : value.unit}`;
const combine = (...values: (string | undefined)[]) => values.filter(Boolean).join('; ') || undefined;

export function guidedQuestions({ kind, terms, warehouse, land, availability, review, reasons, suggested }: QuestionContext) {
  const warehouseFacts = warehouse ?? terms?.warehouse;
  const landFacts = land ?? terms?.land;
  const reported: Partial<Record<QuestionId, string>> = {
    area: combine(warehouseFacts?.usable && `${measured(warehouseFacts.usable)} usable`,
      terms?.chargeable_sqft == null ? undefined : `${terms.chargeable_sqft.toLocaleString('en-IN')} sq ft billed`),
    height: measured(warehouseFacts?.height), docks: warehouseFacts?.docks?.toString(),
    groundLoading: warehouseFacts?.ground === undefined ? undefined : warehouseFacts.ground ? 'Ground loading is stated as available' : 'Ground loading is stated as unavailable',
    vehicles: (warehouseFacts?.vehicles ?? landFacts?.vehicles)?.join(', '),
    approach: combine(measured(warehouseFacts?.approach ?? landFacts?.approach),
      (warehouseFacts?.gate ?? landFacts?.gate) && `${measured(warehouseFacts?.gate ?? landFacts?.gate)} gate`),
    gate: measured(warehouseFacts?.gate ?? landFacts?.gate), power: combine(measured(warehouseFacts?.power ?? landFacts?.power), landFacts?.powerStatus),
    charges: warehouseFacts?.maintenance ? expenseLabel(warehouseFacts.maintenance, true) : undefined,
    deposit: warehouseFacts?.deposit ? expenseLabel(warehouseFacts.deposit) : undefined,
    brokerage: warehouseFacts?.brokerage ? expenseLabel(warehouseFacts.brokerage) : undefined,
    availability: availability?.reportedAt && availability.source
      ? `${availability.state === 'recent' ? 'Confirmed' : 'Last reported'} by ${availability.source === 'agency' ? 'the agency' : availability.source === 'historical' ? 'the earlier listing record' : 'the seller'} on ${availability.reportedAt.slice(0, 10)}`
      : landFacts?.availableOn,
    tenure: landFacts?.tenure, activity: landFacts?.activity, landUse: landFacts?.currentUse,
    frontage: combine(landFacts?.frontage && `${measured(landFacts.frontage)} frontage`, landFacts?.depth && `${measured(landFacts.depth)} depth`),
    contiguous: landFacts?.largest ? landAreaLabel(landFacts.largest) : landFacts?.layout === 'Single contiguous parcel' ? landAreaLabel(landFacts.offered) : undefined,
    water: combine(landFacts?.water, landFacts?.drainage), sitePlan: review?.state === 'matched' ? 'Area evidence matches the reported measurement' : undefined,
  };
  const priorities = new Map<QuestionId, string>();
  const recommend = (id: QuestionId, why: string) => { if (!priorities.has(id)) priorities.set(id, why); };
  if (suggested && library[kind].includes(suggested)) recommend(suggested, 'Selected from the inspection');
  for (const reason of reasons ?? []) {
    if (reason.status === 'unknown' && reason.priority === 'required') recommend(questionForReason[reason.key], 'A required fact needs confirmation');
  }
  if (kind === 'warehouse' && (!warehouseFacts?.maintenance || !warehouseFacts.other)) recommend('charges', 'Recurring charges are incomplete');
  if (kind === 'land' && (!landFacts?.upfront || landFacts.unresolvedCosts)) recommend('purchase', 'Some upfront costs need confirmation');
  if (kind === 'warehouse' && (!warehouseFacts?.usable || !terms?.chargeable_sqft)) recommend('area', 'Usable or billed area is missing');
  if (!reported.approach) recommend('approach', 'The approach width needs confirmation');
  if (availability?.state !== 'recent') recommend('availability', 'Availability has not been confirmed recently');
  if (kind !== 'other' && !reported.power) recommend('power', 'Connected capacity is unconfirmed');
  if (!reported.sitePlan && kind !== 'other') recommend('sitePlan', 'Matching area evidence is unavailable');
  return [...new Set([...priorities.keys(), ...library[kind]])].map(id => {
    const [title, text, icon] = questions[id];
    return { id, title, text, icon, answer: reported[id], recommended: priorities.has(id), why: priorities.get(id) };
  });
}

export function mergeQuestions(note: string, selected: QuestionId[], previous: QuestionId[] = []) {
  const removed = new Set(previous.filter(id => !selected.includes(id)).map(id => String(questions[id][1])));
  const lines = new Set(note.split(/\r?\n/).map(line => line.trim()).filter(line => line && !removed.has(line)));
  for (const id of selected) lines.add(questions[id][1]);
  return Array.from(lines).join('\n');
}
