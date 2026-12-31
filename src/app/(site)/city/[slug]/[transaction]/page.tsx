import { cache } from "react";
import { notFound } from "next/navigation";
import { ListingLanding } from "@/components/ListingLanding";
import { getCities } from "@/lib/db/cities";
import { getMarketplaceSearch } from "@/lib/db/marketplace-search";
import { isMarketTransaction } from "@/lib/market-landing";
import { breadcrumbLd, buildMetadata, faqLd, getSeoGlobal, getSeoRow, jsonLd } from "@/lib/seo";

type Props = { params: Promise<{ slug: string; transaction: string }> };

const loadMarket = cache(async (slug: string, transaction: string) => {
  if (!isMarketTransaction(transaction)) return null;
  const city = (await getCities()).find(candidate => candidate.slug === slug);
  if (!city) return null;
  const inventory = await getMarketplaceSearch({ city: city.name, type: transaction });
  return {
    city, inventory, path: `/city/${slug}/${transaction}`,
    search: `/search?${new URLSearchParams({ city: city.name, type: transaction })}`,
    title: `Properties for ${transaction} in ${city.name}`,
  };
});

export async function generateMetadata({ params }: Props) {
  const { slug, transaction } = await params;
  const market = await loadMarket(slug, transaction);
  if (!market) return { robots: { index: false, follow: false } };
  return buildMetadata({ path: market.path, title: market.title,
    description: `Browse reported space and asking terms for currently available properties in ${market.city.name}, ${market.city.state}.`,
    noindex: !market.inventory?.total });
}

export default async function TransactionLanding({ params }: Props) {
  const { slug, transaction } = await params;
  const market = await loadMarket(slug, transaction);
  if (!market) notFound();
  const [copy, seo] = await Promise.all([getSeoRow(market.path), getSeoGlobal()]);
  const cityPath = `/city/${market.city.slug}`;
  const structured: object[] = [breadcrumbLd(seo, [{ name: "Home", path: "/" }, { name: market.city.name, path: cityPath }, { name: market.title, path: market.path }])];
  if (copy?.faq.length && market.inventory?.total) structured.push(faqLd(copy.faq));
  const total = market.inventory?.total ?? 0;
  return <>
    {structured.map((item, index) => <script key={index} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(item) }} />)}
    <ListingLanding title={copy?.h1 || market.title} intro={copy?.intro || (total ? `Explore ${total} current listing${total === 1 ? "" : "s"}.` : "This city currently has no public listings for this transaction.")}
      listings={market.inventory?.listings ?? []} listingCount={total} faq={copy?.faq}
      searchHref={market.search} crumbs={[{ href: "/city", label: "Cities" }, { href: cityPath, label: market.city.name }]}
      related={[{ href: cityPath, label: `All listings in ${market.city.name}` }]} />
  </>;
}
