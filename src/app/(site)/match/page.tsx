import Link from "next/link";
import { getSession } from "@/lib/session";
import { matchingResults, matchingWorkspace } from "@/lib/db/matching";
import { bay04Presentation } from "@/lib/bay04-preview";
import { buyerRequirement } from "@/lib/db/requirements";
import type { MatchSpec } from "@/lib/matching";
import { T } from "@/ui/content";
import { MatchingWorkspace } from "@/ui/matching/MatchingWorkspace";
import { workspaceEnabled } from "@/lib/db/local-workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Property matching", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ legacy?: string; requirement?: string; group?: string }> }) {
  const [session, params] = await Promise.all([getSession(), searchParams]);
  const canSave = Boolean(session?.canBuy);
  const workspace = await matchingWorkspace(canSave);
  const selected = bay04Presentation() ? workspace.saved.find(item => item.id === params.requirement && item.active) : undefined;
  const initialQuery = selected ? { requirement: selected.id, group: params.group === "confirm" ? "confirm" as const : "meets" as const } : undefined;
  const initialResults = initialQuery ? await matchingResults(initialQuery) : null;
  let legacy: MatchSpec | null = null;
  if (workspace.enabled && session?.canBuy && params.legacy === "1") {
    const { requirement } = await buyerRequirement(session.id);
    const city = workspace.locations.find((place) => place.name === requirement.city);
    const kind = requirement.category === "Warehousing" ? "warehouse" : requirement.category === "Industrial" ? "land" : null;
    if (kind && city && requirement.transaction && (kind === "land" || requirement.transaction !== "sale")) {
      const criteria: MatchSpec["criteria"] = {};
      if (requirement.minAreaSqft != null) criteria.offered = { value: String(requirement.minAreaSqft), unit: "sqft", priority: "required" };
      if (requirement.maxAreaSqft != null) criteria.maxOffered = { value: String(requirement.maxAreaSqft), unit: "sqft", priority: "required" };
      const period = requirement.transaction === "sale" ? "once" : requirement.period;
      if (requirement.maxBudgetCr != null && period) criteria.baseBudget = {
        value: (requirement.maxBudgetCr * 1e7).toFixed(6), unit: period, priority: "required",
      };
      legacy = { kind, deal: requirement.transaction, cities: [city.slug], localities: [], criteria };
    }
  }
  return <main id="top" className="container-site space-y-5 py-6 sm:py-9">
    <div className="space-y-1.5 border-b border-line pb-4">
      <Link href={canSave ? "/dashboard/buyer" : "/search"} className="text-sm text-clay underline">
        {canSave ? <T k="match.buyer-dashboard">Buyer dashboard</T> : <T k="match.browse">Browse property search</T>}</Link>
      <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl"><T k="match.title">Find a property that fits</T></h1>
      <p className="text-sm text-stone"><T k="match.intro">Choose the location, space and budget. See where the reported facts fit and what to check before travelling.</T></p>
    </div>
    {workspace.enabled ? <MatchingWorkspace key={`${session?.id ?? "guest"}-${selected?.id ?? "new"}-${initialQuery?.group ?? "meets"}`} locations={workspace.locations} initialSaved={workspace.saved} legacy={legacy} canSave={canSave} assistance={workspaceEnabled()}
      initial={selected && initialQuery ? { selected, query: initialQuery, results: initialResults && "listings" in initialResults ? initialResults : undefined } : undefined} />
      : <p role="status"><T k="match.unavailable">Property matching is available with a connected marketplace database.</T></p>}
  </main>;
}
