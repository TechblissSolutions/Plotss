import type { Subtype } from '../catalogue/taxonomy';

export type ProjectStage = 'brief' | 'quoted' | 'accepted' | 'funded' | 'assets' | 'review' | 'approved' | 'delivered' | 'cancelled';
export type StudioActor = { accountId: string; tenantId: string };
export type ProjectAction = 'quote' | 'accept' | 'record-test-deposit' | 'attach-assets' | 'request-review' | 'request-revision' | 'approve' | 'deliver' | 'renew' | 'cancel';
export type ProjectEvent = Readonly<{ id: string; action: ProjectAction; accountId: string; expectedRevision: number; nextRevision: number; assetRevision: number; at: string }>;
export type StudioProject = Readonly<{
  id: string;
  tenantId: string;
  subtype: Subtype;
  client: string;
  producer: string;
  reviewer: string;
  stage: ProjectStage;
  revision: number;
  assetRevision: number;
  approvedAssetRevision: number | null;
  renewals: number;
  events: readonly ProjectEvent[];
}>;

export function studioRole(project: StudioProject, actor: StudioActor) {
  if (actor.tenantId !== project.tenantId || !actor.accountId) return null;
  if (actor.accountId === project.client) return 'client';
  if (actor.accountId === project.producer) return 'producer';
  if (actor.accountId === project.reviewer) return 'reviewer';
  return null;
}

const transitions = {
  quote: { from:['brief'], to:'quoted', role:'producer' },
  accept: { from:['quoted'], to:'accepted', role:'client' },
  'record-test-deposit': { from:['accepted'], to:'funded', role:'producer' },
  'attach-assets': { from:['funded','assets'], to:'assets', role:'producer' },
  'request-review': { from:['assets'], to:'review', role:'producer' },
  'request-revision': { from:['review'], to:'assets', role:'reviewer' },
  approve: { from:['review'], to:'approved', role:'reviewer' },
  deliver: { from:['approved'], to:'delivered', role:'producer' },
  renew: { from:['delivered'], to:'delivered', role:'client' },
  cancel: { from:['brief','quoted','accepted','funded','assets','review'], to:'cancelled', role:'client' },
} as const satisfies Record<ProjectAction, { from: readonly ProjectStage[]; to: ProjectStage; role: 'client' | 'producer' | 'reviewer' }>;

export type StudioCommand = Readonly<{ id: string; action: ProjectAction; revision: number; assetRevision?: number }>;

/** The caller must commit the returned revision and event together under the current revision. */
export function changeStudioProject(project: StudioProject, actor: StudioActor, command: StudioCommand, at: Date) {
  const role = studioRole(project, actor);
  const transition = Object.hasOwn(transitions, command.action) ? transitions[command.action] : undefined;
  if (!role || !transition || role !== transition.role) return { ok:false, error:'denied' } as const;
  if (!command.id.trim() || command.id.length > 128) return { ok:false, error:'invalid' } as const;
  const repeated = project.events.find(event => event.id === command.id);
  if (repeated) return repeated.accountId === actor.accountId && repeated.action === command.action && repeated.expectedRevision === command.revision &&
    (command.action !== 'approve' || command.assetRevision === repeated.assetRevision)
    ? { ok:true, duplicate:true, project } as const : { ok:false, error:'conflict' } as const;
  if (command.revision !== project.revision) return { ok:false, error:'conflict' } as const;
  if (!transition.from.some(from => from === project.stage)) return { ok:false, error:'invalid-stage' } as const;
  if (command.action === 'approve' && (project.assetRevision === 0 || command.assetRevision !== project.assetRevision)) return { ok:false, error:'stale-asset' } as const;
  if (command.action === 'request-review' && project.assetRevision === 0) return { ok:false, error:'missing-assets' } as const;
  if (command.action === 'deliver' && project.approvedAssetRevision !== project.assetRevision) return { ok:false, error:'stale-asset' } as const;
  const assetRevision = project.assetRevision + (command.action === 'attach-assets' ? 1 : 0);
  const event = { id:command.id, action:command.action, accountId:actor.accountId, expectedRevision:command.revision,
    nextRevision:project.revision+1, assetRevision, at:at.toISOString() };
  const next: StudioProject = { ...project, stage:transition.to, revision:event.nextRevision, assetRevision,
    approvedAssetRevision:command.action === 'approve' ? assetRevision : project.approvedAssetRevision,
    renewals:project.renewals + (command.action === 'renew' ? 1 : 0), events:[...project.events,event] };
  return { ok:true, duplicate:false, project:next } as const;
}
