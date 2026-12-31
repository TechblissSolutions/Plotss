import { expect, it } from 'vitest';
import { draftMatchFollowUp, suggestRequirement } from '@/lib/ai/local-assistance';
import { proposeRequirementChanges } from '@/lib/ai/requirement-diff';
import { parseQueryRules } from '@/lib/search';
import { emptyMatch, type MatchOffer, type MatchSpec } from '@/lib/matching';

it('uses the existing Warehousing category and proposes only stated editable criteria',()=>{
  expect(parseQueryRules('industrial warehouse to lease in noida')).toMatchObject({ category:'warehousing',listing_type:'lease',city:'noida' });
  expect(suggestRequirement('warehouse for rent in Noida with 20,000 sqft')).toMatchObject({kind:'warehouse',deal:'rent',city:'noida',
    criteria:{offered:{value:'20000',unit:'sqft',priority:'preferred'}},requiresConfirmation:true});
  expect(suggestRequirement('warehouse for lease with 483.28 square meters').criteria.offered)
    .toEqual({value:'483.28',unit:'sqm',priority:'preferred'});
});

it('surfaces conflicting units and terms without retaining source text or inventing prices',()=>{
  const out=suggestRequirement('warehouse or industrial land for lease or sale with 20,000 sqft or 1 acre, under 2Cr. Contact synthetic@example.test');
  expect(out.kind).toBeNull();
  expect(out.deal).toBeNull();
  expect(out.criteria.offered).toBeUndefined();
  expect(out.cautions.join(' ')).toMatch(/area values.*currency/);
  expect(JSON.stringify(out)).not.toContain('example.test');
  const mixed = suggestRequirement('warehouse, 20,000 square feet or 1,000 square metres, budget AED 50,000');
  expect(mixed.criteria.offered).toBeUndefined();
  expect(mixed.cautions.join(' ')).toMatch(/area values.*currency/);
});

it('cites observed sources and asks about unknown fees instead of inventing them',()=>{
  const reason = {key:'costBudget',status:'unknown',observed:null,observedUnit:'month',source:'asking_terms'} as const;
  const fixture = {termsVersion:3,availability:{state:'recent'},reasons:[reason]} as MatchOffer;
  const draft=draftMatchFollowUp(fixture);
  expect(draft.facts[0]).toMatchObject({observed:null,source:'asking_terms',termsVersion:3});
  expect(draft.questions).toMatch(/compulsory charges/);
  expect(draft.confirmationRequired).toBe(true);
});

it('distinguishes usable and billed area and preserves existing buyer edits', () => {
  const usable = suggestRequirement('Warehouse to lease in Noida with 20,000 sqft usable, budget 40 lakh.');
  const billed = suggestRequirement('Warehouse to lease, billed area 24,000 sqft. Contact noida@example.invalid');
  expect(usable.criteria).toEqual({ usable: { value: '20000', unit: 'sqft', priority: 'preferred' } });
  expect(usable.cautions.join(' ')).toContain('maintenance');
  expect(billed.criteria).toEqual({ billed: { value: '24000', unit: 'sqft', priority: 'preferred' } });
  expect(billed.city).toBeNull();
  const original: MatchSpec = { ...emptyMatch, criteria: { usable: { value: '22000', unit: 'sqft', priority: 'required' } } };
  const proposal = proposeRequirementChanges(original, usable, [{ name: 'Noida', slug: 'noida', localities: [] }]);
  expect(proposal.next).toMatchObject({ deal: 'lease', cities: ['noida'], criteria: original.criteria });
  expect(proposal.changes.map(change => change.label)).toEqual(['Transaction', 'Cities']);
  expect(proposal.cautions.join(' ')).toContain('Your value for Minimum usable area is kept.');
  expect(original).toMatchObject({ deal: 'rent', cities: [] });
  expect(proposeRequirementChanges(original, suggestRequirement('Buy an industrial plot'), []).next.kind).toBe('warehouse');
});
