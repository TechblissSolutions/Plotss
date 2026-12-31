export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getListingBySlug, getRelatedListings } from "@/lib/db/listings";
import { getWarehouseDetails, unknownWarehouse } from "@/lib/db/warehouse";
import { getIndustrialLandDetails } from "@/lib/db/industrial-land";
import { landAreaLabel } from "@/lib/industrial-land";
import { isWarehouseRental } from "@/lib/warehouse";
import { askingLabel } from "@/lib/marketplace";
import { getSiteData } from "@/lib/site-data";
import { DataProvider } from "@/ui/data/DataProvider";
import { breadcrumbLd, buildMetadata, fillTemplate, getSeoGlobal, getSeoRow, jsonLd } from "@/lib/seo";
import { DetailRoute } from "@/ui/routes";
import { getListingNotice, getListingVerification, getMyAvailabilityRequest } from "@/lib/db/verification";
import { getSession } from "@/lib/session";
import Link from "next/link";
import { T } from "@/ui/content";
import { questionEntry } from "@/lib/enquiry-questions";
import { visualReviewOrigin } from "@/lib/visual-review";
import { ReviewQuestions } from "@/ui/bay04/ReviewQuestions";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ ask?: string | string[] }> };

async function vars(slug: string) {
  const l = await getListingBySlug(slug);
  if (!l) return null;
  return { l, v: { title: l.title, city: l.city, area: l.areaDisplay.split("(")[0].trim(), price: l.priceDisplay, category: l.category, zone: l.zoneType } };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const r = await vars(slug);
  if (!r) return { robots: { index: false, follow: false } };
  const tpl = await getSeoRow("tpl:property");
  return buildMetadata({
    path: `/listing/${r.l.slug}`,
    title: fillTemplate(tpl?.title || "{title} — {city}", r.v),
    description: fillTemplate(tpl?.description || (r.l.industrialPlot
      ? "{title}. Review reported parcel size, access and asking terms before visiting."
      : isWarehouseRental(r.l.category, r.l.listingType)
      ? "{title}. Review the available warehouse space, asking terms and truck access before a visit."
      : "{title}. {area} of {category} land in {city} at {price}. See the verification checklist, area insight and price check before you call."), r.v),
    image: r.l.realImageUrl,
  });
}

export default async function PropertyPage({ params, searchParams }: Props) {
  const [{ slug }, { ask }] = await Promise.all([params, searchParams]);
  const [r, g] = await Promise.all([vars(slug), getSeoGlobal()]);
  if (!r) {
    const notice = await getListingNotice(slug);
    if (!notice) notFound();
    return <main className="container-site space-y-4 px-4 py-16">
      <h1 className="font-serif-headline text-2xl font-bold">{notice === "paused"
        ? <T k="availability.listing-paused">Listing temporarily unavailable</T>
        : <T k="availability.listing-closed">Listing closed</T>}</h1>
      <Link className="text-clay underline" href="/search"><T k="availability.back-to-search">Browse available properties</T></Link>
    </main>;
  }
  const listing = r.l;
  const warehouseListing = isWarehouseRental(listing.category, listing.listingType);
  const scoped = warehouseListing || listing.industrialPlot;
  const [data, warehouse, land, verification, buyerRequest] = await Promise.all([
    getRelatedListings(listing).then(getSiteData),
    warehouseListing ? getWarehouseDetails([listing.id]).then((results) => results[listing.id] ?? unknownWarehouse) : undefined,
    listing.industrialPlot ? getIndustrialLandDetails([listing.id]).then((results) => results[listing.id]) : undefined,
    scoped ? getListingVerification([listing.id], true).then((results) => results[listing.id]) : undefined,
    scoped ? getSession().then((session) => session?.canBuy ? getMyAvailabilityRequest(listing.id) : null) : null,
  ]);
  const terms = land?.terms ?? warehouse?.terms;
  const l = { ...listing, verification, ...(terms && { askingTerms: terms, priceDisplay: askingLabel(terms),
    price: terms.amount ?? 0, ...(land && { areaDisplay: landAreaLabel(land.facts.offered) }) }) };
  const abs = (u?: string) => (u ? (u.startsWith("http") ? u : `${g.siteUrl}${u}`) : undefined);
  const ld = [
    {
      "@context": "https://schema.org", "@type": "RealEstateListing", name: l.title, description: l.aiDescription,
      datePosted: l.createdAt, url: `${g.siteUrl}/listing/${l.slug}`,
      image: [l.realImageUrl, ...(l.galleryImages ?? [])].map(abs).filter(Boolean),
      ...(Number.isFinite(l.price) && l.price > 0 && { offers: { "@type": "Offer", price: l.price, priceCurrency: "INR", ...(!scoped && {
        availability: l.status === "live" ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
      }) } }),
      about: { "@type": "Place", name: l.microMarket || l.city, address: { "@type": "PostalAddress", addressLocality: l.city, addressRegion: l.state, addressCountry: "IN" } },
    },
    breadcrumbLd(g, [{ name: "Home", path: "/" }, { name: "Search", path: "/search" }, { name: l.title, path: `/listing/${l.slug}` }]),
  ];
  return (
    <>
      {ld.map((o, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(o) }} />)}
      <DataProvider value={data}><DetailRoute key={l.id} slug={slug} listing={l} warehouse={warehouse} land={land} buyerRequest={buyerRequest?.request}
        ask={ask === 'details' ? 'details' : questionEntry(ask)} /></DataProvider>
      {visualReviewOrigin() && <ReviewQuestions kind={warehouseListing ? "warehouse" : listing.industrialPlot ? "land" : "other"} />}
    </>
  );
}
