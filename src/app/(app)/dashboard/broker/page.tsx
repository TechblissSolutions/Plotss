import { brokerData } from "@/lib/db/dashboards";
import { getAgencyWorkspace } from "@/lib/db/agency";
import { redirect } from "next/navigation";
import { getFeatures } from "@/lib/features";
import { requireCapability } from "@/lib/session";
import { BrokerDashboard } from "@/ui/dashboards/Dashboards";
import { Shell } from "@/ui/dashboards/Shell";
import { getAvailabilityWorkspace } from "@/lib/db/verification";
import { AvailabilityWorkspace } from "@/ui/dashboards/AvailabilityWorkspace";
import { workspaceEnabled } from "@/lib/db/local-workspace";
import Link from "next/link";
import { bay04Presentation } from "@/lib/bay04-preview";

export const metadata = { title: "Broker dashboard" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const s = await requireCapability("is_broker_staff");
  if (!s.agencyPermissions && !(await getFeatures()).brokers) redirect(s.canSell ? "/dashboard/seller" : "/dashboard/buyer");
  const [d, workspace, availability] = await Promise.all([brokerData(s), s.agencyPermissions ? getAgencyWorkspace() : undefined, getAvailabilityWorkspace()]);
  const preview = bay04Presentation();
  const teamLeads = d.leads.filter(item => item.assignmentVersion !== undefined && item.status !== "closed");
  const unassigned = teamLeads.filter(item => !item.assigneeId);
  const oldest = unassigned.reduce<string | null>((first, item) => !first || Date.parse(item.at) < Date.parse(first) ? item.at : first, null);
  const activeTeam = workspace?.team.filter(member => member.status === "active") ?? [];
  return <Shell title={preview && workspace?.membership ? "Agency dashboard" : "Broker console"} sub="Listings, enquiries and agency team." session={s}>
    {preview && workspace?.membership && <section className="bay04-task" aria-labelledby="agency-next-heading">
      <div><h2 id="agency-next-heading">{workspace.membership.name}</h2>
        <p>{workspace.membership.owner ? "Allocate unassigned enquiries and review current workload." : "Review enquiries shared with your agency seat."}</p>
        <a className="market-primary" href="#agency-enquiries">{workspace.membership.owner ? "Review assignments" : "Open your enquiries"}</a>
        <div className="bay04-task-links">
          {workspace.membership.owner && <a className="market-link" href="#agency-team">Team and invitations</a>}
          <Link className="market-link" href="/settings">Account and agency context</Link>
        </div>
      </div>
      <dl>
        {workspace.membership.owner ? <><dt>Unassigned in this inbox</dt><dd>{unassigned.length}</dd>
          <dt>Oldest unassigned</dt><dd>{oldest ? <time dateTime={oldest}>{new Date(oldest).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" })}</time> : "No enquiries waiting for assignment"}</dd></>
          : <><dt>Assigned enquiries in this inbox</dt><dd>{teamLeads.filter(item => item.assigneeId === s.id).length}</dd></>}
      </dl>
    </section>}
    {preview && workspace?.membership?.owner && <section className="bay04-decision-list" aria-labelledby="agency-workload-heading">
      <h2 id="agency-workload-heading" className="market-heading">Active team workload</h2>
      {activeTeam.length ? <dl className="bay04-workload">
        {activeTeam.map(member => <div key={member.id}><dt>{member.name || "Team member"}</dt><dd>{teamLeads.filter(item => item.assigneeId === member.id).length} active in this inbox</dd></div>)}
      </dl> : <p className="text-sm text-stone">No active teammates are listed in this scope.</p>}
    </section>}
    {workspaceEnabled() && s.brokerId && <Link className="market-link mb-4 inline-block text-sm" href="/dashboard/broker/crm">Lead pipeline</Link>}
    <BrokerDashboard name={s.name} listings={d.listings} leads={d.leads} profile={d.profile} workspace={workspace} showIdentity={!preview || !workspace?.membership} leadsFirst={preview}
      canPost={s.canSell || Boolean(s.agencyPermissions && s.agencyInventory)} />
    <div className="mt-5"><AvailabilityWorkspace rows={availability} listings={d.listings} /></div>
  </Shell>;
}
