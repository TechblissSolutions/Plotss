import type { CapabilitySubject, Rollout } from '../catalogue/rollout';
import { allowsCapability } from '../catalogue/rollout';

export type SandboxCampaign = Readonly<{
  id: string; offerId: string; context: string; approved: boolean; from: number; until: number;
  budgetMinor: number; impressionMinor: number; perSessionLimit: number;
}>;
export type PlacementOffer = CapabilitySubject & {id:string;expiresAt:number;available:boolean};
export type PlacementEvent = {id:string;campaignId:string;session:string};

export function reviewPlacement<T extends PlacementOffer>(rollout: Rollout, organic: readonly T[], campaign: SandboxCampaign,
  context: string, close: number, session: string, eventId: string, history: readonly PlacementEvent[]) {
  const offer = organic.find(row => row.id === campaign.offerId);
  const events = history.filter(row => row.campaignId === campaign.id);
  if (!offer || !offer.available || !(offer.expiresAt > close) || !allowsCapability(rollout,offer,'results') || !campaign.approved || campaign.context !== context ||
      !(close >= campaign.from && close < campaign.until) || !session || !eventId || history.some(row => row.id === eventId) ||
      !Number.isSafeInteger(campaign.budgetMinor) || !Number.isSafeInteger(campaign.impressionMinor) || !Number.isSafeInteger(campaign.perSessionLimit) ||
      campaign.impressionMinor <= 0 || (events.length+1) * campaign.impressionMinor > campaign.budgetMinor ||
      events.filter(row => row.session === session).length >= campaign.perSessionLimit) return {organic,sponsored:null,event:null};
  return {organic,sponsored:{label:'Sponsored placement' as const,offer},event:{id:eventId,campaignId:campaign.id,session}};
}
