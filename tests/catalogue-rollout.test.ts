import { describe, expect, it } from 'vitest';
import { allowsCapability, changeRollout, defaultRollout, filterSurface, validateDeal, type CapabilitySubject, type Role } from '@/modules/catalogue/rollout';

const warehouse = { region: 'IN', subtype: 'warehouse', product: 'marketplace' } as const;
const land = { region: 'IN', subtype: 'industrial-land', product: 'marketplace' } as const;
const studioVilla = { region: 'AE', subtype: 'villa', product: 'studio' } as const;
const candidates: CapabilitySubject[] = [warehouse, land, { ...warehouse, region: 'AE' }, { ...warehouse, region: 'US' }, { ...warehouse, subtype: 'office' }, { ...warehouse, subtype: 'apartment' }, studioVilla];
const admin = { id: 'synthetic-admin', isAdmin: true };
const now = new Date('2026-12-26T00:00:00Z');

describe('regional capability decision', () => {
  it('applies the same decisions to navigation, results, feed and index adapters', () => {
    for (const surface of ['navigation','results','index','feed'] as const) {
      expect(filterSurface(defaultRollout, candidates, surface)).toEqual([warehouse, land]);
    }
  });

  it('rejects direct disabled and unknown parameters at validation and publication', () => {
    for (const hidden of candidates.slice(2)) {
      expect(allowsCapability(defaultRollout, hidden, 'publication', 'admin')).toBe(false);
      if (hidden.product === 'marketplace') expect(validateDeal(defaultRollout, hidden, 'admin', 'rent')).toBe(false);
    }
    expect(validateDeal(defaultRollout, { ...warehouse, subtype:'toString' }, 'admin', 'rent')).toBe(false);
    expect(validateDeal(defaultRollout, warehouse, 'guest', 'rent')).toBe(false);
    expect(validateDeal(defaultRollout, warehouse, 'seller', 'rent')).toBe(true);
    expect(validateDeal(defaultRollout, warehouse, 'seller', 'sale')).toBe(false);
    expect(allowsCapability(defaultRollout, warehouse, 'publication', 'broker')).toBe(false);
    expect(allowsCapability(defaultRollout, warehouse, 'publication', 'admin')).toBe(true);
  });

  it('accepts a private Studio villa request without any Marketplace privilege', () => {
    expect(validateDeal(defaultRollout, studioVilla, 'buyer', '')).toBe(true);
    expect(validateDeal(defaultRollout, studioVilla, 'guest', '')).toBe(false);
    expect(validateDeal(defaultRollout, studioVilla, 'unknown' as Role, '')).toBe(false);
    expect(validateDeal(defaultRollout, { ...studioVilla, product:'marketplace' }, 'admin', 'sale')).toBe(false);
  });

  it('uses revisioned admin records and immediate kill switch and rollback', () => {
    const input = { expectedRevision: 0, marketplacePaused: true, blockedRegions: [] };
    expect(changeRollout(defaultRollout, { id:'staff', isAdmin:false }, input, now)).toEqual({ ok:false, error:'denied' });
    expect(changeRollout(defaultRollout, { id:'staff', isAdmin:'false' as unknown as boolean }, input, now)).toEqual({ ok:false, error:'denied' });
    expect(changeRollout(defaultRollout, admin, { ...input, blockedRegions:['NO'] }, now)).toEqual({ ok:false, error:'invalid' });
    const stop = changeRollout(defaultRollout, admin, input, now);
    if (!stop.ok) throw new Error('Expected synthetic pause');
    expect(stop.record.changedBy).toBe(admin.id);
    expect(filterSurface(stop.snapshot, candidates, 'results')).toEqual([]);
    expect(validateDeal(stop.snapshot, studioVilla, 'buyer', '')).toBe(true);
    expect(changeRollout(stop.snapshot, admin, input, now)).toEqual({ ok:false, error:'conflict' });
    const restore = changeRollout(stop.snapshot, admin, { ...input, expectedRevision:1, marketplacePaused:false }, now);
    if (!restore.ok) throw new Error('Expected synthetic restore');
    expect(restore.snapshot.revision).toBe(2);
    expect(filterSurface(restore.snapshot, candidates, 'feed')).toEqual([warehouse, land]);
    expect(filterSurface(stop.snapshot, candidates, 'feed')).toEqual([]);
  });
});
