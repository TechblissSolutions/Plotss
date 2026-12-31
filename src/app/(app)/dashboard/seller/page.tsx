import { sellerData } from "@/lib/db/dashboards";
import { requireCapability } from "@/lib/session";
import { SellerDashboard } from "@/ui/dashboards/SellerDashboard";
import { Shell } from "@/ui/dashboards/Shell";
import { getAvailabilityWorkspace } from "@/lib/db/verification";
import { AvailabilityWorkspace } from "@/ui/dashboards/AvailabilityWorkspace";
import Link from "next/link";
import { bay04Presentation } from "@/lib/bay04-preview";

export const metadata = { title: "Seller dashboard" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const s = await requireCapability("can_sell");
  const [d, availability] = await Promise.all([sellerData(s), getAvailabilityWorkspace()]);
  const preview = bay04Presentation();
  const correction = d.listings.find(item => item.statusRaw === "rejected" && item.reviewNote);
  const draft = d.listings.find(item => item.statusRaw === "draft");
  const due = availability.filter(item => item.eligible && item.availability.state === "due");
  const unanswered = d.leads.filter(item => item.status === "open").length;
  const inventory = <SellerDashboard listings={d.listings} leads={d.leads} availability={preview ? availability : undefined} />;
  return <Shell title="Seller dashboard" sub="See how your land is doing, and reply to buyers quickly." session={s}>
    {preview && <section className="bay04-task" aria-labelledby="owner-next-heading">
      <div><h2 id="owner-next-heading">{correction ? "Review requested changes" : due.length ? "Confirm current availability" : "Manage your properties"}</h2>
        {correction && <><p className="font-semibold">{correction.title}</p><p className="whitespace-pre-wrap break-words">{correction.reviewNote}</p></>}
        {correction ? <Link className="market-primary" href={`/dashboard/edit/${correction.id}`}>Open listing correction</Link> : <a className="market-primary" href="#owner-availability">Open availability workspace</a>}
        {draft && <p><Link className="market-link" href={`/dashboard/edit/${draft.id}`}>Reopen draft</Link> · {draft.title}</p>}
      </div>
      <dl><dt>Availability due</dt><dd>{due.length}</dd><dt>Enquiries to reply to</dt><dd>{unanswered}</dd></dl>
    </section>}
    {preview && inventory}
    <div id="owner-availability" className={preview ? "mt-6" : undefined}><AvailabilityWorkspace rows={availability} listings={d.listings} /></div>
    {!preview && inventory}
  </Shell>;
}
