import type { Subtype } from "../catalogue/taxonomy";
import type { ProjectAction } from "./projects";

export type StudioWorkspaceRole = "client" | "producer" | "reviewer";
export type StudioWorkspaceStage = "brief" | "quoted" | "accepted" | "funded" | "assets" | "review" |
  "approved" | "paid" | "delivered" | "cancelled";
export type StudioProjectSummary = {
  id: string; title: string; stage: StudioWorkspaceStage; revision: number; role: StudioWorkspaceRole;
};

export type StudioProjectDetail = StudioProjectSummary & {
  brief: string;
  subtype: Subtype;
  assetRevision: number;
  quote: { package: string; version: number; currency: string; setupMinor: string; monthlyMinor: string; acceptedAt: string | null } | null;
  assets: { revision: number; label: string; path: string }[];
  reviewNotes: { assetRevision: number; note: string }[];
  approval: { assetRevision: number; approvedAt: string } | null;
  delivery: { assetRevision: number; deliveredAt: string } | null;
  hosting: { periods: number; renewalAt: string } | null;
  activity: { revision: number; action: ProjectAction | "record-test-final"; at: string }[];
};

export const studioActions = [
  "quote", "accept", "record-test-deposit", "attach-assets", "request-review", "request-revision", "approve",
  "record-test-final", "deliver", "renew", "cancel",
] as const satisfies readonly (ProjectAction | "record-test-final")[];
