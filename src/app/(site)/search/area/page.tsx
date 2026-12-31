import { notFound } from "next/navigation";
import { workspaceEnabled } from "@/lib/local-continuation";
import { AreaSelection } from "@/ui/components/AreaSelection";
import { Shell } from "@/ui/dashboards/Shell";

export const metadata = { title: "Search a selected area", robots: { index: false, follow: false } };

export default async function SearchArea({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!workspaceEnabled()) notFound();
  const filters = Object.fromEntries(Object.entries(await searchParams).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  return <Shell title="Search a selected area" sub="Filter eligible listings using their approximate public locations.">
    <AreaSelection filters={filters} />
  </Shell>;
}
