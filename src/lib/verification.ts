import type { AskingTerms } from "./marketplace";

export type AvailabilitySummary = {
  state: "recent" | "due" | "unknown" | "paused" | "closed" | "unavailable";
  reportedAt: string | null;
  source: "seller" | "agency" | "historical" | null;
  until: string | null;
  priceConfirmed: boolean;
};

export type AvailabilityRequest = {
  state: "pending" | "answered" | "expired" | "closed";
  requestedAt: string;
  answeredAt: string | null;
  responseTerms: AskingTerms | null;
};

export type ReviewableFact = {
  kind: "warehouse_chargeable_area" | "industrial_plot_area";
  value: string;
  unit: "sqm" | "sqft" | "sqyd" | "acre" | "hectare";
};

export type FactReview = { state: "reported" | "supplied" | "clarification" | "outdated" }
  | { state: "matched"; fact: ReviewableFact; document: string; reviewedAt: string };

export type ListingVerification = { id: string; availability: AvailabilitySummary; fact: FactReview | null; checkAt?: string | null };

export type AvailabilityWorkspace = {
  id: string; slug: string; title: string; revision: number; event: string | null;
  eligible: boolean; paused: boolean; availability: AvailabilitySummary; terms: AskingTerms; pending: number;
};

export type FactReviewWorkspace = {
  fact: ReviewableFact;
  revision: number;
  documents: { id: string; kind: string; version: Record<string, string | null> }[];
  history: { id: string; fact: ReviewableFact; decision: "matched" | "clarify" | "withdrawn";
    document_kind: string; reviewed_at: string; expires_at: string | null; reason: string | null }[];
};

export type EditableAreaEvidence = {
  kind: string; id: string | null; attached: boolean; version: Record<string, string | null> | null;
};

const units = { sqm: "m²", sqft: "sq ft", sqyd: "sq yd", acre: "acre", hectare: "hectare" } as const;
export const factLabels = { warehouse_chargeable_area: "Warehouse billed area", industrial_plot_area: "Plot area" } as const;
export const factMeasurement = (fact: ReviewableFact) => `${fact.value} ${units[fact.unit]}`;
