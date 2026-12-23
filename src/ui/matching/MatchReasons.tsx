import { criterionLabels, type MatchOffer, type MatchReason } from "@/lib/matching";
import { T } from "@/ui/content";

const units: Record<string, string> = { sqm: "m²", sqft: "sq ft", sqyd: "sq yd", once: "INR", month: "INR/month", year: "INR/year", count: "" };
const number = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 6 });
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const sources = { lister: "Lister-reported fact", availability: "Availability report", evidence: "Specific area review", asking_terms: "Current asking terms" };
const facts: Record<string, string> = { base: "base ask", other: "other recurring charges", maintenance: "maintenance", recurring: "recurring charges",
  upfront: "one-time buyer charges", brokerage: "brokerage", premium: "lease premium", deposit: "deposit", unresolvedCosts: "unresolved charges" };

export function matchValue(value: string | number | null, unit: string) {
  if (value === null) return "—";
  if (unit === "date" || unit === "tenure") return String(value);
  if (unit === "yes") return ({ yes: "Yes", true: "Yes", false: "No", recent: "Recent", due: "Due for reconfirmation",
    unknown: "No report", matched: "Matched to evidence", outdated: "Previous review outdated", supplied: "Evidence supplied",
    clarification: "Clarification required", reported: "Lister-reported", unsupported: "Review unavailable" } as Record<string, string>)[value] ?? String(value);
  if (["once", "month", "year"].includes(unit)) return `${money.format(Number(value))}${unit === "once" ? "" : `/${unit}`}`;
  return `${number.format(Number(value))} ${units[unit] ?? unit}`.trim();
}

const uncertainty: Record<string, string> = {
  units_differ: "The power units differ.", power_unconfirmed: "Power connection or sanction needs confirmation.",
  stale_availability: "Ask the lister for a new availability report.", date_needs_confirmation: "Ask about the actual handover date.",
  unsupported_evidence: "Usable area has no supported review in PLOTSS.", review_needed: "A current match for this area evidence is unavailable.",
  largest_unknown: "The largest contiguous portion needs confirmation.", offered_upper_bound: "Even the entire offered area falls short.",
  local_unit: "The local area unit has no stated equivalent.",
};

export function reasonSummary(reason: MatchReason) {
  const label = criterionLabels[reason.key];
  if (reason.status === "unknown") return `${label} needs confirmation`;
  if (reason.difference === null || reason.difference === 0) return `${label} ${reason.status === "met" ? "meets the requirement" : "falls outside the requirement"}`;
  const margin = matchValue(Math.abs(reason.difference), reason.requestedUnit);
  if (reason.status === "met") return `${label}: ${margin} margin`;
  const maximum = ["baseBudget", "costBudget", "upfrontBudget", "deposit", "maxOffered"].includes(reason.key);
  return `${label}: ${reason.code === "incomplete_cost" || reason.code === "offered_upper_bound" ? "at least " : ""}${margin} ${maximum ? "over the limit" : "short"}`;
}

function MatchStatus({ reason }: { reason: MatchReason }) {
  return <div className="space-y-1">
    <strong className={reason.status === "met" ? "text-moss" : reason.status === "missed" ? "text-clay" : "text-graphite"}>{reason.status === "met" ? <T k="match.reason-met">Meets</T> : reason.status === "missed" ? <T k="match.reason-missed">Outside</T>
      : <T k="match.reason-unknown">Needs confirmation</T>}</strong>
    <div>{matchValue(reason.observed, reason.observedUnit)}</div>
    {reason.difference !== null && reason.difference !== 0 && <div className="text-stone">{reasonSummary(reason)}</div>}
    {reason.missing.length > 0 && <div className="text-stone"><T k="match.cost-exclusions">Subtotal excludes unresolved items</T>{" · "}{reason.missing.map((key) => facts[key] ?? key).join(", ")}</div>}
    {uncertainty[reason.code] && <div className="text-stone">{uncertainty[reason.code]}</div>}
    <div className="text-xs text-stone">{sources[reason.source]}</div>
  </div>;
}

export function MatchReasons({ offers }: { offers: MatchOffer[] }) {
  const reasons = offers[0]?.reasons ?? [];
  if (!reasons.length) return <p className="text-sm text-stone"><T k="match.location-transaction-only">Eligible options for the selected locations and transaction.</T></p>;
  return <><p className="px-2 pb-1 text-xs text-stone lg:hidden">Scroll sideways to read the comparison.</p>
  <div className="max-h-[58dvh] max-w-full overflow-auto rounded-sm border border-line focus-visible:outline-2" tabIndex={0} role="region" aria-label="Requirement comparisons">
    <table className="w-full min-w-[370px] border-collapse text-left text-sm leading-snug tabular-nums">
      <thead className="sticky top-0 bg-ivory"><tr><th className="p-2" scope="col"><T k="match.criterion">Criterion</T></th>
        <th className="p-2" scope="col"><T k="match.requested">Requested</T></th>
        {offers.map((offer) => <th key={offer.id} className="p-2" scope="col">{offer.title}</th>)}</tr></thead>
      <tbody>{reasons.map((reason) => <tr className="border-t border-line align-top" key={reason.key}>
        <th scope="row" className="p-2 font-semibold">{criterionLabels[reason.key]}</th>
        <td className="p-2">{matchValue(reason.requested, reason.requestedUnit)}<div className="text-xs text-stone">
          {reason.priority === "required" ? <T k="match.required">Required</T> : <T k="match.preferred">Preferred</T>}</div></td>
        {offers.map((offer) => {
          const observed = offer.reasons.find((item) => item.key === reason.key);
          return <td key={offer.id} className="min-w-32 p-2">{observed && <MatchStatus reason={observed} />}</td>;
        })}
      </tr>)}</tbody>
    </table>
  </div></>;
}
