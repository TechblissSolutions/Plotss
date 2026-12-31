import { criterionLabels, matchQuestions, type MatchOffer, type MatchSpec } from '../matching';
import { parseQueryRules } from '../search';

const areaWithUnit = /\b(\d[\d,]*(?:\.\d+)?)\s*(square (?:metres?|meters?|feet)|sqm|sq\.?\s*ft|sqft|acres?)\b/gi;

export function suggestRequirement(input: string) {
  const text = input.trim().slice(0, 300)
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, " ")
    .replace(/(?:\+\d|\b(?:phone|mobile|call)\s*[:=]?\s*\d)(?:[ ().-]*\d){7,14}\b/gi, " ");
  const rules = parseQueryRules(text);
  const dealWords = [/(?:\brent\b|\brental\b)/i, /\b(?:lease|leasing)\b/i, /\b(?:buy|purchase|sale)\b/i].filter(pattern => pattern.test(text));
  const warehouse = rules.category === 'warehousing';
  const land = /\b(?:land|plot|parcel)\b/i.test(text) && /\bindustrial\b/i.test(text);
  const kind = warehouse && !land ? 'warehouse' : land && !warehouse ? 'land' : null;
  const deal = dealWords.length === 1 && rules.listing_type ? rules.listing_type : null;
  const criteria: MatchSpec['criteria'] = {};
  const cautions: string[] = [];
  if (!kind) cautions.push('Choose the property subtype.');
  if (!deal) cautions.push('Choose one transaction type.');
  const areas = [...text.matchAll(areaWithUnit)];
  if (areas.length > 1) cautions.push('Review the different area values and units.');
  else if (areas.length === 1) {
    const [matched, amount, label] = areas[0];
    const around = text.slice(Math.max(0, areas[0].index - 20), areas[0].index + matched.length + 20);
    const usable = /\busable\b/i.test(around);
    const billed = /\b(?:billed|chargeable)\b/i.test(around);
    const value = amount.replaceAll(',', '');
    const unit = /acre/i.test(label) ? 'acre' : /metr|meter|sqm/i.test(label) ? 'sqm' : 'sqft';
    if ((usable && billed) || ((usable || billed) && kind !== 'warehouse')) cautions.push('Confirm whether this is usable, billed or advertised area.');
    else if (/^\d{1,12}(?:\.\d{1,6})?$/.test(value) && Number(value) > 0) {
      criteria[usable ? 'usable' : billed ? 'billed' : 'offered'] = { value, unit, priority: 'preferred' };
    }
  }
  if (rules.minPrice !== undefined || rules.maxPrice !== undefined || /[₹$]|\b(?:INR|AED|USD|budget)\b/i.test(text)) {
    cautions.push('Confirm the currency, billing period and what the asking price includes.');
    if (!/\bmaintenance\b/i.test(text)) cautions.push('Check maintenance and other compulsory charges separately.');
  }
  return { kind, deal, city: rules.city ?? null, criteria, cautions, requiresConfirmation: true } as const;
}

export type RequirementProposal = ReturnType<typeof suggestRequirement>;

export function draftMatchFollowUp(offer: MatchOffer) {
  return { questions: matchQuestions(offer), confirmationRequired: true,
    facts: offer.reasons.map(reason => ({ label: criterionLabels[reason.key], status: reason.status,
      observed: reason.observed, unit: reason.observedUnit, source: reason.source, termsVersion: offer.termsVersion })) };
}
