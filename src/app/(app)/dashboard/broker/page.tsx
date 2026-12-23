import { brokerData } from "@/lib/db/dashboards";
import { getAgencyWorkspace } from "@/lib/db/agency";
import { redirect } from "next/navigation";
import { getFeatures } from "@/lib/features";
import { requireCapability } from "@/lib/session";
import { BrokerDashboard } from "@/ui/dashboards/Dashboards";
import { Shell } from "@/ui/dashboards/Shell";
import { getAvailabilityWorkspace } from "@/lib/db/verification";
import { AvailabilityWorkspace } from "@/ui/dashboards/AvailabilityWorkspace";

export const metadata = { title: "Broker dashboard" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const s = await requireCapability("is_broker_staff");
  if (!s.agencyPermissions && !(await getFeatures()).brokers) redirect(s.canSell ? "/dashboard/seller" : "/dashboard/buyer");
  const [d, workspace, availability] = await Promise.all([brokerData(s), s.agencyPermissions ? getAgencyWorkspace() : undefined, getAvailabilityWorkspace()]);
  return <Shell title="Broker console" sub="Listings, enquiries and agency team." session={s}>
    <BrokerDashboard name={s.name} listings={d.listings} leads={d.leads} profile={d.profile} workspace={workspace}
      canPost={s.canSell || Boolean(s.agencyPermissions && s.agencyInventory)} />
    <div className="mt-5"><AvailabilityWorkspace rows={availability} listings={d.listings} /></div>
  </Shell>;
}
