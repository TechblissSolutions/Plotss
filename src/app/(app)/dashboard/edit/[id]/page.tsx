import { notFound } from "next/navigation";
import { isDbReady } from "@/lib/db/listings";
import { canManageListing } from "@/lib/listing-access";
import { requireRole } from "@/lib/session";
import { createServiceClient } from "@/lib/supabase/service";
import { EditListingForm } from "@/ui/dashboards/EditListingForm";
import { Shell } from "@/ui/dashboards/Shell";

export const metadata = { title: "Edit listing" };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireRole("seller", "broker");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(await isDbReady())) notFound();
  const svc = createServiceClient();
  const { data: p } = await svc
    .from("properties").select("*,city:cities(slug,name)").eq("id", id).maybeSingle();
  if (!p || !canManageListing(s, p) || p.status === "sold") notFound();
  const { data: c } = await svc.from("listing_contacts").select("phone").eq("property_id", id).maybeSingle();
  const city = (Array.isArray(p.city) ? p.city[0] : p.city) as { slug: string; name: string } | null;
  const d = (p.details ?? {}) as { roadWidth?: string; powerSanction?: string };
  return (
    <Shell title="Edit listing" sub="Update the details buyers see. Saving sends the listing back for a quick review.">
      <EditListingForm
        initial={{
          id: p.id, title: p.title, status: p.status, cityName: city?.name ?? "", citySlug: city?.slug ?? "",
          description: p.description ?? "", priceCr: String(Number(p.price) / (p.listing_type === "sale" ? 1e7 : 1)), area: String(p.area_value ?? ""),
          rental: p.listing_type !== "sale", areaUnit: p.area_unit, askingBasis: p.asking_basis ?? "",
          billingPeriod: p.billing_period ?? "", chargeableAreaSqft: String(p.chargeable_area_sqft ?? ""),
          microMarket: p.micro_market ?? "", roadWidth: d.roadWidth ?? "", powerLoad: d.powerSanction ?? "",
          contactPhone: (c?.phone ?? "").replace(/^\+91/, ""), lat: p.lat != null ? Number(p.lat) : null, lng: p.lng != null ? Number(p.lng) : null,
        }}
      />
    </Shell>
  );
}
