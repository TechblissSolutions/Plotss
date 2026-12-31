import { expect, it } from 'vitest';
import { studioDemos, studioPackages, pilotScope } from '@/modules/studio/portfolio';
import { allowsCapability, defaultRollout } from '@/modules/catalogue/rollout';

it('keeps the three fictional Studio concepts and editable pilot hypotheses separate from the marketplace', () => {
  expect(studioDemos.map(({ slug })=>slug)).toEqual(['warehouse','villa','apartment']);
  expect(studioPackages.map(({ setup, monthly })=>[String(setup.minor),String(monthly.minor)])).toEqual([['79900','9900'],['249900','14900'],['599900','24900']]);
  expect(pilotScope.separateCosts).toEqual(['Site capture','Custom domain','Extra revisions']);
  for(const demo of studioDemos) {
    const project = {subtype:demo.subtype,region:'AE',product:'studio'} as const;
    expect(allowsCapability(defaultRollout,project,'validator','buyer')).toBe(true);
    expect(allowsCapability(defaultRollout,project,'publication','admin')).toBe(false);
  }
});
