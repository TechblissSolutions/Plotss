import type { Metadata } from "next";
import Link from "next/link";
import { buildMetadata } from "@/lib/seo";
import { SearchRoute } from "@/ui/routes";
import { getLiveListings } from "@/lib/db/listings";
import { getMarketplaceSearch } from "@/lib/db/marketplace-search";
import { getSiteData } from "@/lib/site-data";
import { DataProvider } from "@/ui/data/DataProvider";
import { EnquiryReturn } from "@/ui/components/EnquiryReturn";
import { workspaceEnabled } from "@/lib/local-continuation";
import { normalizeSearch } from "@/lib/search-query";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const filters = await searchParams;
  return buildMetadata({ path: "/search", title: "Warehouse and industrial property search in Delhi NCR",
    description: "Filter warehouses and industrial plots by location, transaction, area and asking terms. Compare actual offers and check reported availability before a visit.",
    noindex: Object.keys(filters).length > 0 });
}

export default async function SearchPage({ searchParams }: Props) {
  const params = await searchParams;
  const { q } = params;
  const filters = Object.fromEntries(Object.entries(params).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const [result, market] = await Promise.all([getMarketplaceSearch(filters), getSiteData()]);
  const data = result ? market : await getSiteData(await getLiveListings());
  const areaFilters = Object.entries(normalizeSearch(filters)).flatMap(([key, value]) =>
    value === undefined || value === false ? [] : [[key, value === true ? "1" : String(value)]]);
  return <DataProvider value={data}>
    <EnquiryReturn />
    {workspaceEnabled() && <div className="container-site flex flex-wrap gap-4 pt-3 text-sm">
      <Link className="market-link" href={`/search/area?${new URLSearchParams(areaFilters)}`}>Search a selected area</Link>
      <Link className="market-link" href={filters.city ? `/search/sponsored?${new URLSearchParams({ city: filters.city })}` : "/search/sponsored"}>Sponsored placement preview</Link>
    </div>}
    <SearchRoute key={JSON.stringify(filters)} q={typeof q === "string" ? q : undefined} filters={filters} result={result} />
  </DataProvider>;
}
