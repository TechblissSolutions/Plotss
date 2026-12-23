import { describe, expect, it } from 'vitest';
import { guidedQuestions, mergeQuestions, questionEntry } from '@/lib/enquiry-questions';
import type { MatchReason } from '@/lib/matching';

describe('guided enquiry text', () => {
  it('recommends one question for two unknown criteria without adding private thresholds', () => {
    const unknown = { status: 'unknown', priority: 'required', code: 'missing', observed: null, observedUnit: 'm',
      requested: '9', requestedUnit: 'm', source: 'lister', difference: null, missing: [] } as const;
    const rows = guidedQuestions({ kind: 'warehouse', reasons: [
      { ...unknown, missing: [], key: 'approach' }, { ...unknown, missing: [], key: 'gate' },
    ] satisfies MatchReason[] });
    const found = rows.filter(row => row.id === 'approach');
    expect(found).toHaveLength(1);
    expect(found[0].recommended).toBe(true);
    expect(found[0].text).not.toMatch(/9 m/);
  });

  it('preserves edited and custom text when selection changes and removes repeated generated lines', () => {
    const first = mergeQuestions('Please confirm timings.', ['approach']);
    expect(mergeQuestions(first, ['approach', 'approach'])).toBe(first);
    expect(mergeQuestions(first, [], ['approach'])).toBe('Please confirm timings.');
    expect(mergeQuestions(`${first.replace('gate widths', 'gate widths after 6 pm')}\nAnother question`, [], ['approach']))
      .toContain('after 6 pm');
  });

  it('keeps reported zero docks visible and offers questions for a generic category', () => {
    expect(guidedQuestions({ kind: 'warehouse', warehouse: { docks: 0 } }).find(row => row.id === 'docks')?.answer).toBe('0');
    expect(guidedQuestions({ kind: 'other' }).some(row => row.id === 'specifications')).toBe(true);
  });

  it('filters public topic links and retains subtype-specific questions with no match requirements', () => {
    const warehouse = guidedQuestions({ kind: 'warehouse', suggested: 'gate' });
    expect(warehouse[0]).toMatchObject({ id: 'gate', why: 'Selected from the inspection' });
    expect(warehouse.map(row => row.id)).toEqual(expect.arrayContaining(['flooring', 'groundLoading', 'backup', 'brokerage', 'visit']));
    expect(guidedQuestions({ kind: 'land', suggested: 'flooring' }).map(row => row.id)).not.toContain('flooring');
    expect(guidedQuestions({ kind: 'land' }).map(row => row.id)).toEqual(expect.arrayContaining(['conversion', 'contiguous', 'water', 'frontage']));
    expect(questionEntry('gate')).toBe('gate');
    expect(questionEntry('__proto__')).toBeUndefined();
    expect(questionEntry(['gate', 'flooring'])).toBeUndefined();
  });

  it('prioritizes missing charges and due availability while preserving reported sources and zero values', () => {
    const facts = { docks: 0, ground: false, accessDate: '2026-12-02', power: { unit: 'kVA', value: '65' } } as const;
    const availability = { state: 'due', source: 'agency', reportedAt: '2026-11-01T00:00:00Z', until: null, priceConfirmed: false } as const;
    const rows = guidedQuestions({ kind: 'warehouse', warehouse: facts, availability });
    expect(rows.find(row => row.id === 'docks')?.answer).toBe('0');
    expect(rows.find(row => row.id === 'power')?.answer).toBe('65 kVA');
    expect(rows.find(row => row.id === 'charges')?.why).toBe('Recurring charges are incomplete');
    expect(rows.find(row => row.id === 'availability')).toMatchObject({ recommended: true, answer: 'Last reported by the agency on 2026-11-01' });
    expect(rows).toEqual(guidedQuestions({ kind: 'warehouse', warehouse: facts, availability }));
  });
});
