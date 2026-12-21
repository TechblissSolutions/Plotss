import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBrokers, getLiveListings } from "@/lib/db/listings";
import { getFeatures } from "@/lib/features";
import { getSiteData } from "@/lib/site-data";
import { buildMetadata } from "@/lib/seo";
import { BrokerRoute } from "@/ui/routes";
import { DataProvider } from "@/ui/data/DataProvider";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const [features, brokers] = await Promise.all([getFeatures(), getBrokers()]);
  const b = features.brokers ? brokers.find((x) => x.id === id) : null;
  return b ? buildMetadata({ path: `/broker/${b.id}`, title: `${b.name} — verified land broker`, description: b.bio || `${b.name}, ${b.firmName}. Verified listings on PLOTSS.` })
    : { title: "Broker not found", robots: { index: false, follow: false } };
}

export default async function BrokerPage({ params }: Props) {
  const { id } = await params;
  const [features, brokers] = await Promise.all([getFeatures(), getBrokers()]);
  const broker = brokers.find((candidate) => candidate.id === id);
  if (!features.brokers || !broker) notFound();
  const data = await getSiteData(await getLiveListings(id), [broker]);
  return <DataProvider value={data}><BrokerRoute id={id} /></DataProvider>;
}
