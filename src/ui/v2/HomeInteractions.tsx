"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Bookmark, GitCompareArrows } from "lucide-react";
import { listingTransactionLabel } from "@/lib/marketplace";
import { useApp } from "@/ui/AppProvider";
import { ListingPhoto } from "@/ui/components/ListingPhoto";
import type { Listing } from "@/ui/types";

type Study = { label: string; image: string; description: string };

export function V2Gallery({ items, label, illustrative }: { items: Study[]; label: string; illustrative: boolean }) {
  const [selected, select] = useState(0);
  const item = items[selected];
  return <figure className="v2-gallery">
    <div className="v2-image aspect-[16/9]"><Image src={`/v2-editorial/${item.image}`} fill sizes="(min-width: 1320px) 1320px, 92vw" alt={`${item.label}${illustrative ? " illustration" : ""}`} /></div>
    <figcaption><strong>{item.label}</strong><span>{item.description}</span>{illustrative && <small>Illustrative design study</small>}</figcaption>
    <div role="group" aria-label={label} className="v2-gallery-controls">{items.map(({ label }, index) => <button type="button" key={label} aria-pressed={selected === index} onClick={() => select(index)}>{label}</button>)}</div>
  </figure>;
}

export function V2Featured({ listings }: { listings: Listing[] }) {
  const app = useApp();
  return <div className="v2-featured">{listings.map(listing => {
    const saved = app.savedIds.includes(listing.id);
    const compared = app.compared.some(item => item.id === listing.id);
    return <article key={listing.id}>
      <Link href={`/listing/${listing.slug}`} aria-label={`View ${listing.title}`}><ListingPhoto src={listing.realImageUrl} alt={listing.title} sizes="(min-width: 1024px) 31vw, 92vw" className="aspect-[16/10]" /></Link>
      <div className="v2-listing-body"><p className="v2-label">{listingTransactionLabel(listing.listingType)} / {listing.city}</p>
        <h3><Link href={`/listing/${listing.slug}`}>{listing.title}</Link></h3>
        <p>{listing.areaDisplay} <span aria-hidden> / </span> {listing.priceDisplay}</p>
        <div className="v2-listing-actions"><Link href={`/listing/${listing.slug}`}>View property <ArrowUpRight size={15} aria-hidden /></Link>
          <button type="button" aria-pressed={saved} aria-label={`${saved ? "Unsave" : "Save"} ${listing.title}`} onClick={() => app.toggleSave(listing.id)}><Bookmark size={17} aria-hidden /></button>
          <button type="button" aria-pressed={compared} disabled={!compared && app.compared.length >= 3} aria-label={`Compare ${listing.title}`} onClick={() => app.toggleCompare(listing)}><GitCompareArrows size={17} aria-hidden /></button>
        </div>
      </div>
    </article>;
  })}</div>;
}
