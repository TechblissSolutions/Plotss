import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import { HomeRoute } from "@/ui/routes";
import { getHomeSiteData } from "@/lib/site-data";
import { DataProvider } from "@/ui/data/DataProvider";
import { bay04Presentation } from "@/lib/bay04-preview";
import { getContent } from "@/lib/content/store";
import { Bay04Hero } from "@/ui/bay04/Hero";

export async function generateMetadata(): Promise<Metadata> {
  return buildMetadata({ path: "/", title: "Warehouses and industrial plots in Delhi NCR" });
}

export default function Home() {
  const bay04 = bay04Presentation();
  return <>
    {bay04 ? <>
      <link rel="preload" as="image" href="/tour/exterior-mobile.webp" media="(max-width: 819px)" fetchPriority="high" />
      <link rel="preload" as="image" href="/tour/exterior.webp" media="(min-width: 820px)" fetchPriority="high" />
    </> : <>
      <link rel="preload" as="image" href="/corridor/corridor-small.webp" media="(max-width: 760px)" fetchPriority="high" />
      <link rel="preload" as="image" href="/corridor/corridor.webp" media="(width > 760px)" fetchPriority="high" />
    </>}
    <HomeContent bay04={bay04} />
  </>;
}

async function HomeContent({ bay04 }: { bay04: boolean }) {
  const [data, content] = await Promise.all([getHomeSiteData(), bay04 ? getContent() : null]);
  const opening = bay04 ? <Bay04Hero title={content?.texts["home.hero-title"]} description={content?.texts["home.hero-subtitle"]} /> : undefined;
  return <DataProvider value={data}><HomeRoute opening={opening} /></DataProvider>;
}
