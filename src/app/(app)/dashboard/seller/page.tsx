import { sellerData } from "@/lib/db/dashboards";
import { requireCapability } from "@/lib/session";
import { SellerDashboard } from "@/ui/dashboards/SellerDashboard";
import { Shell } from "@/ui/dashboards/Shell";
import { getAvailabilityWorkspace } from "@/lib/db/verification";
import { AvailabilityWorkspace } from "@/ui/dashboards/AvailabilityWorkspace";

export const metadata = { title: "Seller dashboard" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const s = await requireCapability("can_sell");
  const [d, availability] = await Promise.all([sellerData(s), getAvailabilityWorkspace()]);
  return <Shell title="Seller dashboard" sub="See how your land is doing, and reply to buyers quickly." session={s}>
    <AvailabilityWorkspace rows={availability} listings={d.listings} />
    <SellerDashboard listings={d.listings} leads={d.leads} />
  </Shell>;
}
