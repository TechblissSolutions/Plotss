import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { workspaceEnabled } from "@/lib/db/local-workspace";
import { createPublicClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { validMiniSiteSlug, type StoredStudioSite } from "@/modules/studio/mini-sites";
import { submitSiteEnquiry } from "./actions";
import { SiteContent } from "./SiteContent";

export const dynamic = "force-dynamic";
export const metadata = { title: "Studio property site", robots: { index: false, follow: false } };

export default async function PublishedStudioSite({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ enquiry?: string }>;
}) {
  const { slug } = await params;
  if (!workspaceEnabled() || !validMiniSiteSlug(slug, [])) notFound();
  const [{ data, error }, session, feedback] = await Promise.all([
    createPublicClient().rpc("studio_get_published_site", { site_slug: slug }), getSession(false), searchParams,
  ]);
  if (error) throw new Error("The Studio property site is temporarily unavailable.");
  const site = data as StoredStudioSite | null;
  if (!site) notFound();
  return <SiteContent site={site} sub="Local publication preview" assetUrl={(asset) => `/api/studio/published-asset?slug=${slug}&site=${site.revision}&asset=${asset}`}
    enquiry={session ? <form action={submitSiteEnquiry.bind(null, slug, site.revision, randomUUID())} className="mt-3 space-y-3">
      {feedback.enquiry === "received" && <p role="status" className="text-sm">Enquiry recorded in the local Studio workspace.</p>}
      {feedback.enquiry === "unavailable" && <p role="alert" className="text-sm">The enquiry could not be recorded. Check the current site and try again.</p>}
      <label className="block text-sm font-semibold">Your enquiry
        <textarea name="message" required maxLength={1200} rows={4} className="mt-1 block w-full rounded-md border border-line p-2" />
      </label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="consent" required />Save this enquiry to the local Studio workspace.</label>
      <button className="market-primary" type="submit">Record enquiry</button>
    </form> : <Link href="/login" className="market-link mt-3 inline-block text-sm">Sign in to record an enquiry</Link>} />;
}
