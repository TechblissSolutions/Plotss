import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import { getHomeSiteData } from "@/lib/site-data";
import { DataProvider } from "@/ui/data/DataProvider";
import { bay04Presentation } from "@/lib/bay04-preview";
import { getContent } from "@/lib/content/store";
import { Bay04Hero } from "@/ui/bay04/Hero";
import { V2Home } from "@/ui/v2/Home";

export async function generateMetadata(): Promise<Metadata> {
  return buildMetadata({ path: "/", title: "Warehouses and industrial plots in Delhi NCR",
    description: "Explore warehouses and industrial land in Delhi NCR. Compare asking terms, usable area and access, and ask about availability before visiting.",
    ...(bay04Presentation() && { image: "/bay04-v2/wide-exterior.webp" }) });
}

export default function Home() {
  const bay04 = bay04Presentation();
  return <>
    {bay04 ? <>
      <link rel="preload" as="image" href="/bay04-v2/portrait-exterior.webp" media="(max-aspect-ratio: 5/4)" fetchPriority="high" />
      <link rel="preload" as="image" href="/bay04-v2/wide-exterior.webp" media="(aspect-ratio > 5/4)" fetchPriority="high" />
    </> : <>
      <link rel="preload" as="image" href="/corridor/corridor-small.webp" media="(max-width: 760px)" fetchPriority="high" />
      <link rel="preload" as="image" href="/corridor/corridor.webp" media="(width > 760px)" fetchPriority="high" />
    </>}
    <HomeContent bay04={bay04} />
  </>;
}

async function HomeContent({ bay04 }: { bay04: boolean }) {
  const [data, content] = await Promise.all([getHomeSiteData(bay04), bay04 ? getContent() : null]);
  if (!bay04) {
    const { HomeRoute } = await import("@/ui/HomeRoute");
    return <DataProvider value={data}><HomeRoute /></DataProvider>;
  }
  const opening = <Bay04Hero approved title={content?.texts["home.hero-title"]} description={content?.texts["home.hero-subtitle"]} />;
  return <DataProvider value={data}><V2Home data={data} hero={opening} /></DataProvider>;
}
