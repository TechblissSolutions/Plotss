import { regionFor, type Region } from './regions';
import { propertyFor } from './taxonomy';

export type Role = 'guest' | 'buyer' | 'seller' | 'broker' | 'admin';
export type Product = 'marketplace' | 'studio';
export type Surface = 'navigation' | 'validator' | 'results' | 'publication' | 'index' | 'feed';
export type CapabilitySubject = { region: string; subtype: string; product: Product };
export type Rollout = Readonly<{ revision: number; marketplacePaused: boolean; blockedRegions: readonly Region[] }>;
export type RolloutActor = { id: string; isAdmin: boolean };

export const defaultRollout: Rollout = Object.freeze({ revision: 0, marketplacePaused: false, blockedRegions: Object.freeze([]) });
const studioRequestRoles = new Set<Role>(['buyer', 'seller', 'broker', 'admin']);

export function allowsCapability(rollout: Rollout, item: CapabilitySubject, surface: Surface, role: Role = 'guest'): boolean {
  const region = regionFor(item.region);
  const subtype = propertyFor(item.subtype);
  if (!region || !subtype || rollout.blockedRegions.some(code => code === item.region)) return false;

  if (item.product === 'studio') {
    // The Studio project writer owns client and reviewer authorization. This gate covers only private request eligibility.
    return surface === 'validator' && studioRequestRoles.has(role);
  }
  if (item.product !== 'marketplace' || rollout.marketplacePaused || region.marketplace !== 'existing' || !subtype.publicMarket) return false;
  if (surface === 'validator') return role === 'seller' || role === 'broker' || role === 'admin';
  if (surface === 'publication') return role === 'admin';
  return surface === 'navigation' || surface === 'results' || surface === 'index' || surface === 'feed';
}

export function filterSurface<T extends CapabilitySubject>(rollout: Rollout, items: readonly T[], surface: 'navigation' | 'results' | 'index' | 'feed') {
  return items.filter(item => allowsCapability(rollout, item, surface));
}

export function validateDeal(rollout: Rollout, item: CapabilitySubject, role: Role, deal: string) {
  return allowsCapability(rollout, item, 'validator', role) && (item.product === 'studio' ||
    (propertyFor(item.subtype)?.deals.some(allowed => allowed === deal) ?? false));
}

export function changeRollout(current: Rollout, actor: RolloutActor, input: {
  expectedRevision: number;
  marketplacePaused: boolean;
  blockedRegions: readonly string[];
}, now: Date) {
  if (actor.isAdmin !== true || !actor.id.trim()) return { ok: false, error: 'denied' } as const;
  if (input.expectedRevision !== current.revision) return { ok: false, error: 'conflict' } as const;
  if (typeof input.marketplacePaused !== 'boolean' || input.blockedRegions.some(region => !regionFor(region))) return { ok: false, error: 'invalid' } as const;
  const next: Rollout = Object.freeze({
    revision: current.revision + 1,
    marketplacePaused: input.marketplacePaused,
    blockedRegions: Object.freeze([...new Set(input.blockedRegions)] as Region[]),
  });
  return { ok: true, snapshot: next, record: Object.freeze({ changedBy: actor.id, changedAt: now.toISOString(), previous: current, next }) } as const;
}
