import { notFound } from "next/navigation";
import { isDbReady } from "@/lib/db/listings";
import { canManageListing } from "@/lib/listing-access";
import { requireRole } from "@/lib/session";
import { createServiceClient } from "@/lib/supabase/service";
import { EditListingForm } from "@/ui/dashboards/EditListingForm";
import { Shell } from "@/ui/dashboards/Shell";
import { isWarehouseRental, readWarehouseFacts } from "@/lib/warehouse";
import { readIndustrialLand } from "@/lib/industrial-land";
import { getEditableAreaEvidence } from "@/lib/db/verification";
import { AreaEvidenceEditor } from "@/ui/dashboards/AreaEvidenceEditor";

export const metadata = { title: "Edit listing" };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireRole("seller", "broker");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(await isDbReady())) notFound();
  const svc = createServiceClient();
  const { data: p } = await svc
    .from("properties").select("*,city:cities(slug,name),category:categories(slug)").eq("id", id).maybeSingle();
  if (!p || !canManageListing(s, p) || p.status === "sold") notFound();
  const [{ data: c }, evidence] = await Promise.all([
    svc.from("listing_contacts").select("phone").eq("property_id", id).maybeSingle(),
    getEditableAreaEvidence(id),
  ]);
  const city = (Array.isArray(p.city) ? p.city[0] : p.city) as { slug: string; name: string } | null;
  const d = (p.details ?? {}) as { roadWidth?: string; powerSanction?: string; warehouse_spec?: unknown; land_spec?: unknown; review_note?: string };
  const category = Array.isArray(p.category) ? p.category[0] : p.category;
  return (
    <Shell title="Edit listing" sub="Update the details buyers see. Saving sends the listing back for a quick review.">
      {p.status === "rejected" && <section aria-label="Reviewer feedback" className="market-alert mx-auto mb-4 max-w-3xl">
        <h2 className="font-bold">Reviewer feedback</h2>
        <p className="mt-1 whitespace-pre-line break-words">{d.review_note || "Check the listing details and submit the correction for review."}</p>
      </section>}
      <EditListingForm
        initial={{
          id: p.id, title: p.title, status: p.status, cityName: city?.name ?? "", citySlug: city?.slug ?? "",
          description: p.description ?? "", priceCr: String(Number(p.price) / (p.listing_type === "sale" ? 1e7 : 1)), area: String(p.area_value ?? ""),
          rental: p.listing_type !== "sale", areaUnit: p.area_unit,
          askingBasis: p.asking_basis === "total" || p.asking_basis === "per_sqft" ? p.asking_basis : "",
          billingPeriod: p.billing_period ?? "", chargeableAreaSqft: String(p.chargeable_area_sqft ?? ""),
          microMarket: p.micro_market ?? "", roadWidth: d.roadWidth ?? "", powerLoad: d.powerSanction ?? "",
          contactPhone: (c?.phone ?? "").replace(/^\+91/, ""), lat: p.lat != null ? Number(p.lat) : null, lng: p.lng != null ? Number(p.lng) : null,
        }}
        transaction={p.listing_type}
        warehouse={isWarehouseRental(category?.slug ?? "", p.listing_type) ? readWarehouseFacts(d.warehouse_spec) ?? {} : undefined}
        industrialLand={category?.slug === "industrial" && d.land_spec ? readIndustrialLand(d.land_spec, p.listing_type) ?? undefined : undefined}
        returnTo={p.broker_id ? "/dashboard/broker" : "/dashboard/seller"}
      />
      {evidence.length > 0 && <AreaEvidenceEditor listing={id} account={s.id} evidence={evidence} />}
    </Shell>
  );
}
