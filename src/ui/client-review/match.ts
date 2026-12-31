import type { Listing, LocationId } from "./demo-data";

export type Requirement = {
  areaSqFt: number;
  clearHeightM: number;
  docks: number;
  locations: LocationId[];
  powerKva: number;
  annualBudget: number;
};

export type MatchStatus = "match" | "shortfall" | "unknown";

export type MatchRow = {
  key: "area" | "height" | "docks" | "location" | "power" | "cost";
  label: string;
  status: MatchStatus;
  /** How far the property falls short, as a short phrase. */
  gap?: string;
};

const compare = (have: number | null, need: number): MatchStatus =>
  have === null ? "unknown" : have >= need ? "match" : "shortfall";

/** Compares a buyer requirement with what a listing states. Missing facts stay "unknown" — never assumed. */
export function evaluateMatch(req: Requirement, l: Listing): MatchRow[] {
  const rows: MatchRow[] = [];

  const area = compare(l.areaSqFt, req.areaSqFt);
  rows.push({
    key: "area",
    label: "Usable area",
    status: area,
    ...(area === "shortfall"
      ? { gap: `${(req.areaSqFt - l.areaSqFt).toLocaleString("en-US")} sq ft short` }
      : {}),
  });

  const height = compare(l.clearHeightM, req.clearHeightM);
  rows.push({
    key: "height",
    label: "Clear height",
    status: height,
    ...(height === "shortfall" && l.clearHeightM !== null
      ? { gap: `${req.clearHeightM - l.clearHeightM} m short` }
      : {}),
  });

  const docks = compare(l.docks, req.docks);
  rows.push({
    key: "docks",
    label: "Loading docks",
    status: docks,
    ...(docks === "shortfall" && l.docks !== null ? { gap: `${req.docks - l.docks} fewer` } : {}),
  });

  rows.push({
    key: "location",
    label: "Location",
    status: req.locations.includes(l.location) ? "match" : "shortfall",
    ...(req.locations.includes(l.location) ? {} : { gap: "Outside preferred areas" }),
  });

  const power = compare(l.powerKva, req.powerKva);
  rows.push({
    key: "power",
    label: "Connected power",
    status: power,
    ...(power === "shortfall" && l.powerKva !== null
      ? { gap: `${req.powerKva - l.powerKva} kVA short` }
      : {}),
  });

  const cost: MatchStatus =
    l.annualCost === null ? "unknown" : l.annualCost <= req.annualBudget ? "match" : "shortfall";
  rows.push({
    key: "cost",
    label: "Yearly cost",
    status: cost,
    ...(cost === "shortfall" && l.annualCost !== null
      ? { gap: `AED ${(l.annualCost - req.annualBudget).toLocaleString("en-US")} over budget` }
      : {}),
  });

  return rows;
}

export const summarise = (rows: MatchRow[]) => ({
  match: rows.filter((r) => r.status === "match").length,
  shortfall: rows.filter((r) => r.status === "shortfall").length,
  unknown: rows.filter((r) => r.status === "unknown").length,
});

const QUESTIONS: Record<MatchRow["key"], Record<Exclude<MatchStatus, "match">, string>> = {
  area: {
    shortfall: "Is adjoining space or a mezzanine available to make up the area?",
    unknown: "What is the measured usable area, and how was it measured?",
  },
  height: {
    shortfall: "Is the clear height the same across the whole floor, or lower at the eaves?",
    unknown: "What is the clear height to the underside of the lowest obstruction?",
  },
  docks: {
    shortfall: "Can additional dock doors be added, and who pays for them?",
    unknown: "How many dock doors are there, and do they have levellers?",
  },
  location: {
    shortfall: "How long is the truck route from here to your main destinations?",
    unknown: "Where exactly is the property?",
  },
  power: {
    shortfall: "Can the power connection be upgraded, and how long does approval take?",
    unknown: "How much power is connected today, and is it in the landlord's name?",
  },
  cost: {
    shortfall: "Which charges are included in the quoted figure, and is the rate negotiable?",
    unknown: "What is the total yearly cost including service charge and fees?",
  },
};

export const recommendedQuestions = (rows: MatchRow[]) =>
  rows
    .filter((r): r is MatchRow & { status: "shortfall" | "unknown" } => r.status !== "match")
    .map((r) => QUESTIONS[r.key][r.status]);
