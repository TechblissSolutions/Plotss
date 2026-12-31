import { Button, cn } from "./controls";
import { Bookmark } from "lucide-react";
import { useState } from "react";

import { LISTINGS, formatAed, formatArea, locationName } from "./demo-data";
import { evaluateMatch, type Requirement } from "./match";
import { matchesQuery } from "./review-data";

import { Block, Empty, FilterTabs, Metrics, PageHead, Thumb, type ViewProps } from "./ui";

const BRIEF: Requirement = { areaSqFt: 20_000, clearHeightM: 10, docks: 4, locations: ["jebel-ali", "dubai-south"], powerKva: 300, annualBudget: 1_900_000 };
const RANKED = LISTINGS.filter((l) => l.transaction === "rent")
  .map((l) => {
    const rows = evaluateMatch(BRIEF, l);
    return { l, rows, score: rows.filter((r) => r.status === "match").length };
  })
  .sort((a, b) => b.score - a.score);
const names = (rows: { label: string; gap?: string }[]) => rows.map((r) => (r.gap ? `${r.label} (${r.gap})` : r.label)).join(", ");

export function BuyerView({ query, resetQuery }: ViewProps) {
  const [saved, setSaved] = useState(["marsa-unit-4"]);
  const [show, setShow] = useState<"all" | "saved">("all");
  const rows = RANKED.filter((r) => (show === "all" || saved.includes(r.l.id)) && matchesQuery(query, r.l.name, locationName(r.l.location)));
  const visit = RANKED.find((r) => saved.includes(r.l.id));
  const unknown = RANKED.reduce((n, r) => n + r.rows.filter((x) => x.status === "unknown").length, 0);

  return (
    <>
      <PageHead eyebrow="Northline Trading · Active brief" title="Warehouse for regional distribution" />
      <Metrics
        items={[
          { label: "Shortlisted", value: RANKED.length },
          { label: "Saved", value: saved.length },
          { label: "Meet every need", value: RANKED.filter((r) => r.score === r.rows.length).length },
          { label: "Facts not stated", value: unknown, note: "Never assumed to match" },
        ]}
      />
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Block
          id="shortlist"
          title="Ranked shortlist"
          aside={
            <FilterTabs label="Show" value={show} onChange={setShow} options={[{ id: "all", label: "All", count: RANKED.length }, { id: "saved", label: "Saved", count: saved.length }]} />
          }
        >
          {rows.length === 0 ? (
            <Empty action={query ? "Clear search" : "Show all"} onAction={query ? resetQuery : () => setShow("all")}>
              No properties in this view.
            </Empty>
          ) : (
            <ol>
              {rows.map((r) => {
                const isSaved = saved.includes(r.l.id);
                const by = (s: string) => r.rows.filter((x) => x.status === s);
                return (
                  <li key={r.l.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 border-b border-line py-5 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
                    <Thumb src={r.l.image} className="h-20 w-28" />
                    <div className="min-w-0">
                      <p className="num text-xs text-muted-foreground">
                        {String(RANKED.indexOf(r) + 1).padStart(2, "0")} · {r.score} of {r.rows.length} needs met
                      </p>
                      <h3 className="mt-1 truncate font-medium">{r.l.name}</h3>
                      <p className="text-sm text-muted-foreground">
                        {locationName(r.l.location)} · {formatArea(r.l.areaSqFt)}
                      </p>
                    </div>
                    <div className="col-span-2 flex items-start justify-between gap-4 sm:col-span-1 sm:flex-col sm:items-end">
                      <p className="sm:text-right">
                        <span className="num block">{r.l.annualCost ? formatAed(r.l.annualCost) : "Cost not stated"}</span>
                        <span className="text-xs text-muted-foreground">per year, rent and known charges</span>
                      </p>
                      <Button variant="outline" size="sm" aria-pressed={isSaved} onClick={() => setSaved((s) => (isSaved ? s.filter((x) => x !== r.l.id) : [...s, r.l.id]))}>
                        <Bookmark className={cn("size-3.5", isSaved && "fill-current")} aria-hidden />
                        {isSaved ? "Saved" : "Save"}
                      </Button>
                    </div>
                    <dl className="col-span-2 grid gap-1 text-sm sm:col-span-3 sm:grid-cols-[7rem_minmax(0,1fr)]">
                      {by("match").length ? (
                        <>
                          <dt className="text-verified">Matches</dt>
                          <dd>{names(by("match"))}</dd>
                        </>
                      ) : null}
                      {by("shortfall").length ? (
                        <>
                          <dt className="text-destructive">Falls short</dt>
                          <dd>{names(by("shortfall"))}</dd>
                        </>
                      ) : null}
                      {by("unknown").length ? (
                        <>
                          <dt className="text-caution">Not stated</dt>
                          <dd>{names(by("unknown"))}</dd>
                        </>
                      ) : null}
                    </dl>
                  </li>
                );
              })}
            </ol>
          )}
        </Block>

        <div className="grid content-start gap-10">
          <Block id="brief" title="Your brief">
            <dl className="text-sm">
              {[
                ["Usable area", `${formatArea(BRIEF.areaSqFt)} or more`],
                ["Clear height", `${BRIEF.clearHeightM} m or more`],
                ["Loading docks", `${BRIEF.docks} or more`],
                ["Power", `${BRIEF.powerKva} kVA or more`],
                ["Locations", BRIEF.locations.map(locationName).join(", ")],
                ["Yearly budget", `Up to ${formatAed(BRIEF.annualBudget)}`],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-line py-2.5">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right">{v}</dd>
                </div>
              ))}
            </dl>
          </Block>
          <Block id="visit" title="Next visit">
            {visit ? (
              <div className="pt-4 text-sm">
                <p className="num text-xs text-muted-foreground">Tue 29 Dec · 10:30</p>
                <p className="mt-1 font-medium">{visit.l.name}</p>
                <p className="text-muted-foreground">{locationName(visit.l.location)}, with Layla Haddad of Meridian Industrial.</p>
              </div>
            ) : (
              <Empty>Save a property to plan a visit.</Empty>
            )}
          </Block>
        </div>
      </div>
    </>
  );
}
