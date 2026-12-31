import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListingLanding } from "@/components/ListingLanding";
import { getLiveListings } from "@/lib/db/listings";
import { breadcrumbLd, buildMetadata, faqLd, getSeoGlobal, getSeoRow, jsonLd } from "@/lib/seo";
import { getCities } from "@/lib/db/cities";
import { CATEGORY_LIST, listingsInCity } from "@/ui/data/taxonomy";
import { inventoryTransactions } from "@/lib/market-landing";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const c = (await getCities()).find((x) => x.slug === slug);
  if (!c) return {};
  return buildMetadata({
    path: `/city/${c.slug}`, title: `Property listings in ${c.name}`,
    description: `Compare published property listings in ${c.name}, ${c.state}. Check asking terms, reported area and availability before an enquiry.`,
  });
}

export default async function CityPage({ params }: Props) {
  const { slug } = await params;
  const cityRows = await getCities();
  const city = cityRows.find((c) => c.slug === slug);
  if (!city) notFound();
  const [all, row, g] = await Promise.all([getLiveListings(), getSeoRow(`/city/${slug}`), getSeoGlobal()]);
  const listings = listingsInCity(all, city.name);
  const faq = row?.faq ?? [];
  const ld = [breadcrumbLd(g, [{ name: "Home", path: "/" }, { name: `Land in ${city.name}`, path: `/city/${slug}` }]), ...(faq.length ? [faqLd(faq)] : [])];
  return (
    <>
      {ld.map((o, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(o) }} />)}
      <ListingLanding
        title={row?.h1 || `Land in ${city.name}`}
        intro={row?.intro || `${listings.length} published listing${listings.length === 1 ? "" : "s"} in ${city.name}, ${city.state}.`}
        listings={listings}
        faq={faq}
        eyebrow={`Land · ${city.name}`}
        crumbs={[{ href: "/city", label: "Cities" }, { href: `/city/${slug}`, label: city.name }]}
        orgPhone={g.orgPhone}
        related={[
          ...inventoryTransactions(listings).map((transaction) => ({ href: `/city/${slug}/${transaction}`, label: `For ${transaction} in ${city.name}` })),
          ...CATEGORY_LIST.map((c) => ({ href: `/category/${c.slug}`, label: `${c.name} land` })),
          ...cityRows.filter((c) => c.slug !== slug).slice(0, 4).map((c) => ({ href: `/city/${c.slug}`, label: c.name })),
        ]}
      />
    </>
  );
}
