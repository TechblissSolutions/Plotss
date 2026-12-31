import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { workspaceEnabled, workspaceSession } from "@/lib/db/local-workspace";
import { Shell } from "@/ui/dashboards/Shell";

export const metadata = { title: "Sponsored placement preview", robots: { index: false, follow: false } };

export default async function SponsoredPreview({ searchParams }: { searchParams: Promise<{ city?: string | string[] }> }) {
  if (!workspaceEnabled()) notFound();
  const client = await workspaceSession();
  if (!client) redirect("/login");
  const { city } = await searchParams;
  const context = typeof city === "string" && city.trim().length <= 100 ? city.trim() : "";
  const result = context ? await client.rpc("ads_candidate", { city: context }) : null;
  const offer = result?.data;
  return <Shell title="Sponsored placement preview" sub="Local campaigns use public city context and a simulated budget.">
    <form className="mb-6 flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm">City<input name="city" maxLength={100} required defaultValue={context}
        className="rounded border border-line px-3 py-2" /></label>
      <button type="submit" className="market-secondary">Find sponsored placement</button>
    </form>
    {result?.error ? <p role="alert">Sponsored placements are temporarily unavailable.</p> :
      offer?.label === "Sponsored" && typeof offer.title === "string" && typeof offer.slug === "string" ?
        <section aria-label="Sponsored placement" className="max-w-lg border border-line p-4">
          <p className="mb-1 text-sm font-semibold">Sponsored</p>
          <Link className="market-link" href={`/listing/${encodeURIComponent(offer.slug)}`}>{offer.title}</Link>
        </section> : context ? <p role="status">No eligible sponsored placement for this city.</p> : null}
    <Link className="market-link mt-6 inline-block" href={context ? `/search?${new URLSearchParams({ city: context })}` : "/search"}>
      Back to organic search
    </Link>
  </Shell>;
}
