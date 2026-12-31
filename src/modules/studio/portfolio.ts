import type { Subtype } from '../catalogue/taxonomy';
import type { Money } from '../catalogue/regions';

const aed = (units: number): Money => ({ minor: BigInt(units) * BigInt(100), currency: 'AED' });
export const studioPackages = [
  { id: 'essentials', name: 'Essentials', setup: aed(799), monthly: aed(99), includedRevisions: 1 },
  { id: 'showcase', name: 'Showcase', setup: aed(2499), monthly: aed(149), includedRevisions: 2 },
  { id: 'signature', name: 'Signature', setup: aed(5999), monthly: aed(249), includedRevisions: 3 },
] as const;

export type StudioDemo = Readonly<{ slug: string; title: string; subtype: Subtype; focus: string; chapters: readonly string[] }>;
export const studioDemos = [
  { slug: 'warehouse', title: 'Warehouse logistics brief', subtype: 'warehouse', focus: 'Access route, loading court and working area.', chapters: ['Approach road', 'Loading court', 'Clear working area'] },
  { slug: 'villa', title: 'Villa architectural brief', subtype: 'villa', focus: 'Arrival, shared living spaces and outdoor connection.', chapters: ['Arrival', 'Living plan', 'Outdoor space'] },
  { slug: 'apartment', title: 'Apartment layout brief', subtype: 'apartment', focus: 'A floor-plan story for light, usable space and circulation.', chapters: ['Entry', 'Daylight', 'Rooms and circulation'] },
] as const satisfies readonly StudioDemo[];

export const pilotScope = Object.freeze({
  steps: ['Confirm scope', 'Capture or receive assets', 'Build the first review', 'Review and revise', 'Deliver the approved project'],
  separateCosts: ['Site capture', 'Custom domain', 'Extra revisions'],
  enterprise: 'Quote only',
});
