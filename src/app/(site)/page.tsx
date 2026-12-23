import type { Metadata } from "next";
import { buildMetadata, getSeoGlobal, jsonLd, orgLd, websiteLd } from "@/lib/seo";
import { HomeRoute } from "@/ui/routes";
import { getHomeSiteData } from "@/lib/site-data";
import { DataProvider } from "@/ui/data/DataProvider";

export async function generateMetadata(): Promise<Metadata> {
  return buildMetadata({ path: "/", title: "Industrial & commercial land in Ghaziabad, Noida and New Delhi" });
}

export default function Home() {
  return <>
    <link rel="preload" as="image" href="/corridor/corridor-small.webp" media="(max-width: 760px)" fetchPriority="high" />
    <link rel="preload" as="image" href="/corridor/corridor.webp" media="(width > 760px)" fetchPriority="high" />
    <HomeContent />
  </>;
}

async function HomeContent() {
  const [g, data] = await Promise.all([getSeoGlobal(), getHomeSiteData()]);
  return (
    <>
      {[orgLd(g), websiteLd(g)].map((o, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(o) }} />
      ))}
      <DataProvider value={data}><HomeRoute /></DataProvider>
    </>
  );
}
