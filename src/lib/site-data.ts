import "server-only";
import { unstable_cache } from "next/cache";
import { getPublishedPosts } from "@/lib/db/blog";
import { getCities } from "@/lib/db/cities";
import { cityCards, getHomeInventory } from "@/lib/db/listings";
import { getContent } from "@/lib/content/store";
import { getFeatures } from "@/lib/features";
import type { BlogCard, SiteData } from "@/ui/data/DataProvider";
import type { BrokerProfile, Listing } from "@/ui/types";
import { CATEGORY_LIST } from "@/ui/data/taxonomy";

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
const readTime = (body: string) => `${Math.max(1, Math.round(body.split(/\s+/).length / 200))} min read`;

const getSiteReferenceData = unstable_cache(async () => {
  const [content, cityRows, features] = await Promise.all([getContent(), getCities(), getFeatures()]);
  return { content, cityRows, features };
}, ["marketplace-reference-data"], { tags: ["site-data", "content", "features"], revalidate: 120 });

const getHomeEditorial = unstable_cache(async (): Promise<BlogCard[]> => {
  const posts = await getPublishedPosts(3);
  return posts.map((post) => ({
    id: post.id, slug: post.slug, title: post.title, tag: post.tags[0] ?? "Insights", date: fmtDate(post.publishedAt),
    readTime: readTime(post.body), excerpt: post.excerpt,
  }));
}, ["home-editorial-preview"], { tags: ["site-data"], revalidate: 120 });

export async function getHomeSiteData(industrialFocus = false): Promise<SiteData> {
  const editorial = getHomeEditorial().catch(() => {
    console.warn("Homepage editorial preview is unavailable.");
    return [];
  });
  const references = await getSiteReferenceData();
  const { content, cityRows } = references;
  const regionalPreviews = cityRows.slice(0, 8);
  const [inventory, blog] = await Promise.all([
    getHomeInventory(industrialFocus ? [] : regionalPreviews.map(({ name }) => name),
      industrialFocus ? [] : CATEGORY_LIST.map(({ name }) => name), industrialFocus),
    editorial,
  ]);
  const data = buildSiteData(references, inventory.listings, []);
  return { ...data, blog, cities: data.cities.slice(0, 8), categoryCounts: inventory.categoryCounts,
    homeInventory: { previewsAvailable: inventory.previewsAvailable, total: inventory.total, cityCounts: inventory.cityCounts },
    stats: { ...data.stats, plots: content.texts['home.stats.plots'] || (inventory.total === null ? '' : String(inventory.total)) } };
}

export async function getSiteData(listings: Listing[] = [], brokers: BrokerProfile[] = []): Promise<SiteData> {
  return buildSiteData(await getSiteReferenceData(), listings, brokers);
}

function buildSiteData({ content, cityRows, features }: Awaited<ReturnType<typeof getSiteReferenceData>>,
  listings: Listing[], brokers: BrokerProfile[]): SiteData {
  const cities = cityCards(listings, cityRows);
  const categoryCounts: Record<string, number> = {};
  for (const l of listings) categoryCounts[l.category] = (categoryCounts[l.category] ?? 0) + 1;

  // Stats are computed from live data. The admin can override each one with custom text (Content > home.stats.*).
  const t = content.texts;
  const stats = {
    // "Verified" only counts when staff verification is switched on; otherwise show all live listings.
    plots: t["home.stats.plots"] || String(features.humanReview ? listings.filter((l) => l.verified).length : listings.length),
    cities: t["home.stats.cities"] || String(cities.length),
    deals: t["home.stats.deals"] || String(0),
  };
  return {
    listings, brokers: features.brokers ? brokers : [], cities, blog: [], stats, categoryCounts, features,
    cityList: cityRows.map((c) => ({ slug: c.slug, name: c.name })),
  };
}
