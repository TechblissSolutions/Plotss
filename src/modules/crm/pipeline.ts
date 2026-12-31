export const crmStages = ['open', 'contacted', 'visit', 'negotiation', 'won', 'lost'] as const;
export type CrmStage = typeof crmStages[number];
export type CrmLead = Readonly<{
  id: string; agencyId: string; source: 'marketplace' | 'studio'; assigneeId: string | null; revision: number;
  stage: CrmStage; nextActionAt: string | null; outcomeReason: string | null; recentEvent: { id: string; actorId: string } | null;
}>;
export type AgencyActor = { id: string; agencyId: string; active: boolean; owner: boolean };
const transition = { open:'contacted', contacted:'visit', visit:'negotiation', negotiation:'won' } as const;

export function isCrmStage(value: unknown): value is CrmStage {
  return crmStages.some(stage => stage === value);
}

export function stageChoices(stage: CrmStage): readonly CrmStage[] {
  return stage === 'won' || stage === 'lost' ? [] : [stage, transition[stage], 'lost'];
}

export function advanceCrmLead(lead: CrmLead, actor: AgencyActor, request: {
  id: string; revision: number; stage: CrmStage; nextActionAt: string | null; outcomeReason?: string;
}) {
  if (!actor.active || actor.agencyId !== lead.agencyId || (!actor.owner && actor.id !== lead.assigneeId)) return {ok:false,error:'denied'} as const;
  if (!request.id.trim() || request.id.length > 128) return {ok:false,error:'invalid'} as const;
  if (lead.recentEvent?.id === request.id) return lead.recentEvent.actorId === actor.id && lead.stage === request.stage &&
    lead.revision === request.revision+1 && lead.nextActionAt === request.nextActionAt && lead.outcomeReason === (request.outcomeReason?.trim() || null)
    ? {ok:true,duplicate:true,lead} as const : {ok:false,error:'conflict'} as const;
  if (lead.revision !== request.revision) return {ok:false,error:'conflict'} as const;
  if (lead.stage === 'lost' || lead.stage === 'won') return {ok:false,error:'closed'} as const;
  if (!stageChoices(lead.stage).includes(request.stage)) return {ok:false,error:'transition'} as const;
  const outcomeReason = request.outcomeReason?.trim() || null;
  if ((request.stage === 'lost' && !outcomeReason) || (outcomeReason && outcomeReason.length > 400) ||
      (request.nextActionAt !== null && !Number.isFinite(Date.parse(request.nextActionAt)))) return {ok:false,error:'invalid'} as const;
  // A pipeline stage does not establish attendance. The marketplace appointment remains authoritative.
  return {ok:true,duplicate:false,lead:{...lead,revision:lead.revision+1,stage:request.stage,nextActionAt:request.nextActionAt,
    outcomeReason,recentEvent:{id:request.id,actorId:actor.id}}} as const;
}

export function pipelineSummary(leads: readonly CrmLead[], source: CrmLead['source'], assignee?: string) {
  const counts: Record<CrmStage, number> = {open:0,contacted:0,visit:0,negotiation:0,won:0,lost:0};
  const items = leads.filter(lead=>lead.source===source && (!assignee || lead.assigneeId===assignee));
  for(const row of items) counts[row.stage]++;
  return { total:items.length, counts, items };
}
