import type { MetadataRoute } from "next";
import { getPublishedPosts } from "@/lib/db/blog";
import { getLiveListings } from "@/lib/db/listings";
import { getSeoGlobal } from "@/lib/seo";
import { getCities } from "@/lib/db/cities";
import { CATEGORY_LIST, listingsInCity } from "@/ui/data/taxonomy";
import { inventoryTransactions } from "@/lib/market-landing";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const g = await getSeoGlobal();
  if (g.noindexAll) return [];
  const [listings, posts, cityRows] = await Promise.all([getLiveListings(), getPublishedPosts(), getCities()]);
  const u = (p: string) => `${g.siteUrl}${p}`;
  return [
    { url: u("/"), priority: 1 }, { url: u("/search"), priority: 0.8 }, { url: u("/blog"), priority: 0.6 },
    ...["about", "contact", "faq", "terms", "privacy", "rera-disclaimer"].map((p) => ({ url: u(`/${p}`), priority: 0.4 })),
    ...cityRows.flatMap((city) => {
      const transactions = inventoryTransactions(listingsInCity(listings, city.name));
      return transactions.length ? [{ url: u(`/city/${city.slug}`), priority: 0.8 },
        ...transactions.map((transaction) => ({ url: u(`/city/${city.slug}/${transaction}`), priority: 0.7 }))] : [];
    }),
    ...CATEGORY_LIST.filter(category => listings.some(listing => listing.category === category.name)).map((category) => ({ url: u(`/category/${category.slug}`), priority: 0.8 })),
    ...listings.map((l) => ({ url: u(`/listing/${l.slug}`), lastModified: l.createdAt, priority: 0.7 })),
    ...posts.map((p) => ({ url: u(`/blog/${p.slug}`), lastModified: p.updatedAt, priority: 0.5 })),
  ];
}
