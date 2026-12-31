import { buyerData } from "@/lib/db/dashboards";
import { requireCapability } from "@/lib/session";
import { BuyerDashboard } from "@/ui/dashboards/BuyerDashboard";
import { Shell } from "@/ui/dashboards/Shell";
import Link from "next/link";
import { bay04Presentation } from "@/lib/bay04-preview";
import { matchingResults, savedMatchRequirements } from "@/lib/db/matching";
import { getLiveListings } from "@/lib/db/listings";
import { criterionLabels } from "@/lib/matching";
import { formatIndiaTime } from "@/lib/marketplace";

export const metadata = { title: "Buyer dashboard" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const s = await requireCapability("can_buy");
  const preview = bay04Presentation();
  const [d, { requirements, active, shortlist, detail }] = await Promise.all([
    buyerData(s),
    buyerMatching(preview),
  ]);
  const confirm = detail && "listings" in detail ? detail.listings[0] : undefined;
  const gap = confirm?.reasons.find(item => item.priority === "required" && item.status === "unknown") ?? confirm?.reasons.find(item => item.status === "unknown");
  const nextVisit = d.enquiries?.filter(item => item.state === "confirmed" && !item.elapsed && item.start)
    .sort((a, b) => Date.parse(a.start!) - Date.parse(b.start!))[0];
  return <Shell title="Buyer dashboard" sub="Decide which property is worth the next visit." session={s}>
    {preview && <section className="bay04-task" aria-labelledby="buyer-next-heading">
      <div><h2 id="buyer-next-heading">{active?.name ?? "Your next property decision"}</h2>
        <p>{!requirements ? "Saved requirements temporarily unavailable." : active ? "Active saved requirement" : "Save a requirement to see which reported facts fit."}</p>
        <Link className="market-primary" href={active ? `/match?requirement=${active.id}` : "/match"}>{active ? "Review matching offers" : "Build a requirement"}</Link>
        <div className="bay04-task-links">
          <a className="market-link" href="#saved-h">Shortlist</a>
          <a className="market-link" href="#enquiries">Enquiry and visit history</a>
        </div>
      </div>
      <dl>
        <dt>Next confirmed visit</dt>
        <dd>{nextVisit ? <a className="market-link" href={`#enquiry-${nextVisit.id}`}>{nextVisit.title} · {formatIndiaTime(nextVisit.start!, nextVisit.end ?? undefined)} IST</a>
          : d.enquiries === null ? "Visit history temporarily unavailable" : "No upcoming confirmation"}</dd>
        <dt>Needs confirmation</dt>
        <dd>{confirm && active ? <Link className="market-link" href={`/match?requirement=${active.id}&group=confirm`}>{confirm.title}{gap && ` · ${criterionLabels[gap.key]}`}</Link>
          : active && !detail ? "Matching results temporarily unavailable" : "No offer awaiting clarification in this requirement"}</dd>
      </dl>
    </section>}
    <BuyerDashboard d={d} showTaskLinks={!preview} shortlist={active ? shortlist : undefined} />
  </Shell>;
}

async function buyerMatching(preview: boolean) {
  const requirements = preview ? await savedMatchRequirements().catch(() => null) : null;
  const active = requirements?.find(item => item.active);
  if (!active) return { requirements, active, shortlist: null, detail: null };
  const [matches, detail] = await Promise.all([
    matchingResults({ requirement: active.id, group: "meets" }),
    matchingResults({ requirement: active.id, group: "confirm" }),
  ]);
  if (!matches || !("listings" in matches)) return { requirements, active, shortlist: null, detail };
  const offers = matches.listings.slice(0, 3);
  const listings = offers.length ? await getLiveListings(undefined, offers.map(offer => offer.id)).catch(() => []) : [];
  const byId = new Map(listings.map(listing => [listing.id, listing]));
  const shortlist = offers.map(offer => ({ offer, listing: byId.get(offer.id) ?? null }));
  return { requirements, active, shortlist, detail };
}
