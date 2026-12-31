import { studioRole, type StudioActor, type StudioProject } from './projects';

export type MiniSiteBlock = Readonly<{ kind: 'media' | 'floor-plan' | 'brochure' | 'locality' | 'enquiry'; assetId?: string; label: string }>;
export type MiniSite = Readonly<{
  projectId: string;
  slug: string;
  theme: 'architectural' | 'editorial';
  blocks: readonly MiniSiteBlock[];
  revision: number;
  publishedRevision: number | null;
  publicAllowed: boolean;
  domain?: { hostname: string; state: 'pending' | 'verified' | 'revoked' };
}>;

export type StoredStudioSite = {
  revision: number;
  content: {
    brand: string;
    theme: "architectural" | "editorial";
    specs: { label: string; value: string }[];
    sections: {
      kind: MiniSiteBlock["kind"] | "specifications" | "video" | "model";
      label: string;
      text?: string;
      assetRevision?: number;
      assetType?: string;
      fallback?: boolean;
    }[];
  };
};

export function validMiniSiteSlug(slug: string, usedSlugs: readonly string[]) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 72 && !usedSlugs.includes(slug);
}

export function miniSiteAccess(site: MiniSite, project: StudioProject, actor?: StudioActor, previewRevision?: number) {
  if (site.projectId !== project.id || project.stage === 'cancelled') return 'denied';
  if (actor && studioRole(project,actor) && previewRevision === site.revision) return 'private-preview';
  return site.publicAllowed && site.publishedRevision === site.revision && project.stage === 'delivered' &&
    project.approvedAssetRevision === project.assetRevision && project.assetRevision > 0 ? 'published-simulation' : 'denied';
}

export function miniSiteBlocks(site: MiniSite, readyAssets: readonly string[]) {
  return site.blocks.map(block => ({ ...block, fallback: Boolean(block.assetId && !readyAssets.includes(block.assetId)) }));
}
