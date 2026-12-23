import type { TransactionType } from "./marketplace";
import type { AvailabilitySummary, FactReview } from "./verification";
import type { SearchMapResult, SearchViewport } from "./search-query";

export const matchCriteria = [
  ["usable", "Minimum usable area", "ware", "area"], ["billed", "Minimum billed area", "ware", "area"],
  ["offered", "Minimum advertised area", "both", "area"], ["maxOffered", "Maximum advertised area", "both", "area"],
  ["contiguous", "Minimum contiguous area", "land", "area"], ["baseBudget", "Base asking budget", "both", "budget"],
  ["costBudget", "Budget including declared charges", "both", "budget"],
  ["deposit", "Refundable deposit limit", "both", "once"], ["upfrontBudget", "One-time charges limit (excluding deposit)", "both", "once"],
  ["approach", "Minimum narrowest approach", "both", "distance"], ["gate", "Minimum gate width", "both", "distance"],
  ["height", "Minimum clear height", "ware", "distance"], ["docks", "Minimum loading docks", "ware", "count"],
  ["ground", "Ground-level loading", "ware", "yes"], ["frontage", "Minimum frontage", "land", "distance"],
  ["depth", "Minimum depth", "land", "distance"], ["power", "Minimum power", "both", "power"],
  ["tenure", "Land tenure", "land", "tenure"], ["requiredDate", "Required date", "both", "date"],
  ["recent", "Recent lister confirmation", "both", "yes"], ["areaEvidence", "Matching billed-area or plot-area evidence", "both", "yes"],
  ["usableEvidence", "Usable-area evidence", "ware", "yes"],
] as const;

export type MatchCriterion = typeof matchCriteria[number][0];
export type MatchPriority = "required" | "preferred";
export type MatchInput = { value: string; unit: string; priority: MatchPriority };
export type MatchSpec = {
  kind: "warehouse" | "land"; deal: TransactionType; cities: string[]; localities: string[];
  criteria: Partial<Record<MatchCriterion, MatchInput>>;
};
export type SavedMatch = { id: string; name: string; spec: MatchSpec; active: boolean; revision: number };
export type MatchLocation = { slug: string; name: string; localities: string[] };
export type MatchGroup = "meets" | "confirm" | "outside";
export type MatchReason = {
  key: MatchCriterion; status: "met" | "missed" | "unknown"; priority: MatchPriority;
  code: string; observed: string | null; observedUnit: string; requested: string; requestedUnit: string;
  source: "lister" | "availability" | "evidence" | "asking_terms"; difference: number | null; missing: string[];
};
export type MatchOffer = {
  id: string; slug: string; title: string; city: string; group: MatchGroup; termsVersion: number;
  availability: AvailabilitySummary; review: FactReview | null; reasons: MatchReason[];
  preferences: Record<"met" | "missed" | "unknown", number>;
};
export type MatchResults = {
  version: 1; revision: number | null; observedAt: string; nextCheckAt: string | null;
  page: number; pageSize: number; counts: Record<MatchGroup, number>; listings: MatchOffer[];
  suggestion: { criterion: MatchCriterion; unit: string; threshold: number; added: number } | null;
};
export type MatchQuery = {
  requirement?: string; draft?: MatchSpec; page?: number; group?: MatchGroup; ordering?: "recommended" | "newest";
  selected?: string[]; viewport?: SearchViewport;
};
export type MatchMap = Pick<SearchMapResult, "points"> & Pick<MatchResults, "counts">;
export const emptyMatch: MatchSpec = { kind: "warehouse", deal: "rent", cities: [], localities: [], criteria: {} };
export const criterionLabels = Object.fromEntries(matchCriteria.map(([key, label]) => [key, label])) as Record<MatchCriterion, string>;

export const emptyMatchQuery = (spec: MatchSpec) => Object.keys(spec.criteria).length === 0;

const indexOfQuestion: Partial<Record<MatchCriterion, string>> = {
  usable: "What is the usable covered area?", billed: "What area is billed?", offered: "Can you confirm the advertised area?",
  maxOffered: "Can you confirm the advertised area?", contiguous: "What is the area of the largest single contiguous parcel?",
  baseBudget: "Can you confirm the current base asking terms?", costBudget: "Which compulsory charges apply, and what is the total for the stated billing period?",
  deposit: "What is the refundable deposit?", upfrontBudget: "What one-time charges are payable apart from the deposit?",
  approach: "How wide is the narrowest point on the approach?", gate: "What is the clear gate width?", height: "What is the clear internal height?",
  docks: "How many loading docks are usable?", ground: "Is ground-level loading available?", frontage: "What is the measured frontage?",
  depth: "What is the measured depth?", power: "Could you confirm the power capacity and whether it is in kW or kVA?",
  tenure: "What tenure is offered?", requiredDate: "What handover date can you confirm?", recent: "Is the property still available?",
  areaEvidence: "What document states the offered measurement?", usableEvidence: "Is there a measured usable-area schedule?",
};

export function matchQuestions(offer: MatchOffer) {
  const questions = new Set(offer.reasons.filter((reason) => reason.status === "unknown")
    .map(({ key }) => indexOfQuestion[key]).filter((question): question is string => Boolean(question)));
  if (offer.availability.state !== "recent") questions.add("Is the property still available?");
  return [...questions].slice(0, 7).join(" ");
}
