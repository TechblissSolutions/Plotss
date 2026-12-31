import Link from "next/link";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { bay04Preview } from "@/lib/bay04-preview";
import { getSession } from "@/lib/session";
import { Shell } from "@/ui/dashboards/Shell";

export const metadata = { title: "Developer design example", robots: { index: false, follow: false } };

const buildings = [
  { id: "a", name: "Building A", handover: "Illustrative first release", units: [{ label: "A-01", area: "2,400", state: "Available" }, { label: "A-02", area: "2,850", state: "Leased" }] },
  { id: "b", name: "Building B", handover: "Illustrative later release", units: [{ label: "B-01", area: "3,100", state: "Planning" }] },
];

export default async function DeveloperPreview({ searchParams }: { searchParams: Promise<{ building?: string }> }) {
  if (!bay04Preview()) notFound();
  if (!(await getSession())) redirect("/login");
  const { building } = await searchParams;
  const selected = buildings.find(item => item.id === building) ?? buildings[0];
  return <Shell title="Developer design example" sub="Illustrative building and handover view for founder review.">
    <section className="bay04-task" aria-labelledby="developer-building">
      <div><h2 id="developer-building">{selected.name}</h2>
        <p>Illustrative inventory and handover. Reservations are unavailable in this preview.</p>
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="market-label">Building<select className="market-field" name="building" defaultValue={selected.id}>
            {buildings.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label><button className="market-secondary">View building</button>
        </form>
      </div>
      <dl><dt>Handover</dt><dd>{selected.handover}</dd><dt>Example units</dt><dd>{selected.units.length}</dd></dl>
    </section>
    <div className="bay04-developer-layout">
      <div className="min-w-0">
        <h3 className="market-heading">Unit availability example</h3>
        <table className="mt-3 w-full border-collapse text-left text-sm">
          <caption className="sr-only">Illustrative units in {selected.name}</caption>
          <thead><tr><th scope="col">Unit</th><th scope="col">Area (sq ft)</th><th scope="col">Example status</th></tr></thead>
          <tbody>{selected.units.map(unit => <tr key={unit.label} className="border-t border-line">
            <th scope="row" className="py-3 font-semibold">{unit.label}</th><td>{unit.area}</td><td>{unit.state}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <figure>
        <Image unoptimized src="/tour/exterior-mobile.webp" alt="Illustrative loading bay and warehouse exterior" width={800} height={661} />
        <figcaption>Bay 04 architectural illustration.</figcaption>
      </figure>
    </div>
    <Link className="market-link" href="/studio/sites">Back to Studio projects</Link>
  </Shell>;
}
