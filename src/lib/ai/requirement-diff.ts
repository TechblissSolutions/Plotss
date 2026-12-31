import type { RequirementProposal } from "./local-assistance";
import { criterionLabels, matchCriteria, type MatchCriterion, type MatchLocation, type MatchSpec } from "../matching";

const propertyLabels = { warehouse: "Warehouse", land: "Industrial plot" } as const;
const dealLabels = { rent: "Rent", lease: "Lease", sale: "Sale" } as const;

export function proposeRequirementChanges(current: MatchSpec, proposal: RequirementProposal, locations: MatchLocation[]) {
  const next: MatchSpec = { ...current, criteria: { ...current.criteria } };
  const changes: { label: string; before: string; after: string }[] = [];
  const cautions = [...proposal.cautions];
  const hasScopedCriteria = matchCriteria.some(([key, , scope]) => scope !== "both" && current.criteria[key]);
  if (proposal.kind && proposal.kind !== current.kind) {
    if (hasScopedCriteria || (proposal.kind === "warehouse" && current.deal === "sale")) {
      cautions.push("Your existing property type and criteria are kept. Change them in the editor if needed.");
    } else {
      next.kind = proposal.kind;
      changes.push({ label: "Property type", before: propertyLabels[current.kind], after: propertyLabels[next.kind] });
    }
  }
  if (proposal.deal && proposal.deal !== current.deal) {
    const differentBilling = (proposal.deal === "sale") !== (current.deal === "sale");
    const hasBudget = matchCriteria.some(([key, , , type]) => type === "budget" && current.criteria[key]);
    if ((next.kind === "warehouse" && proposal.deal === "sale") || (differentBilling && hasBudget)) {
      cautions.push("Your existing transaction and budget are kept. Confirm compatible terms in the editor.");
    } else {
      next.deal = proposal.deal;
      changes.push({ label: "Transaction", before: dealLabels[current.deal], after: dealLabels[next.deal] });
    }
  }
  const city = proposal.city && locations.find(place => place.name.toLowerCase() === proposal.city?.toLowerCase() || place.slug === proposal.city?.toLowerCase());
  if (city && !current.cities.includes(city.slug)) {
    if (current.cities.length) cautions.push(`Your selected cities are kept. Add ${city.name} in the editor if needed.`);
    else {
      next.cities = [city.slug];
      changes.push({ label: "Cities", before: "Unspecified", after: city.name });
    }
  }
  for (const [key, criterion] of Object.entries(proposal.criteria) as [MatchCriterion, NonNullable<MatchSpec["criteria"][MatchCriterion]>][]) {
    if (current.criteria[key]) cautions.push(`Your value for ${criterionLabels[key]} is kept.`);
    else if ((key !== "usable" && key !== "billed") || next.kind === "warehouse") {
      next.criteria[key] = criterion;
      changes.push({ label: criterionLabels[key], before: "Unspecified", after: `${criterion.value} ${criterion.unit} · Preferred` });
    }
  }
  return { next, changes, cautions };
}
