import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import { SearchRoute } from "@/ui/routes";
import { getLiveListings } from "@/lib/db/listings";
import { getMarketplaceSearch } from "@/lib/db/marketplace-search";
import { getSiteData } from "@/lib/site-data";
import { DataProvider } from "@/ui/data/DataProvider";
import { EnquiryReturn } from "@/ui/components/EnquiryReturn";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { q } = await searchParams;
  // Result pages for arbitrary queries are thin/duplicate content: keep them out of the index.
  return buildMetadata({ path: "/search", title: "Search industrial, commercial & residential land", noindex: Boolean(q) });
}

export default async function SearchPage({ searchParams }: Props) {
  const params = await searchParams;
  const { q } = params;
  const filters = Object.fromEntries(Object.entries(params).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const result = await getMarketplaceSearch(filters);
  const data = await getSiteData(result?.listings ?? await getLiveListings());
  return <DataProvider value={data}><EnquiryReturn /><SearchRoute key={JSON.stringify(filters)} q={typeof q === "string" ? q : undefined} filters={filters} result={result} /></DataProvider>;
}
