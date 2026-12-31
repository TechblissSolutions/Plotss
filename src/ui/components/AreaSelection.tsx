"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { readCataloguePolygon, readCatalogueRadius } from "@/modules/catalogue/map-preview";
import type { Point } from "@/lib/geo";
import type { SearchMapResult, SearchViewport } from "@/lib/search-query";
import { useHydrated } from "@/lib/use-hydrated";
import { ListingsMap } from "./ListingsMap";

type Shape = { polygon: Point[] } | { radius: Point & { km: number } };
type Result = { total: number; catalogueTotal: number; page: number; pageSize: number; items: { id: string; slug: string; title: string; lat: number; lng: number }[] };
const noListings: [] = [];

async function readSelection<T>(filters: Record<string, string>, shape: Shape, viewport?: SearchViewport) {
  const response = await fetch("/api/marketplace/map-preview", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filters, ...shape, ...(viewport && { viewport }) }) });
  if (!response.ok) throw new Error("Area selection unavailable");
  return response.json() as Promise<T>;
}

export function AreaSelection({ filters }: { filters: Record<string, string> }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [mode, setMode] = useState<"radius" | "polygon">("radius");
  const [selected, setSelected] = useState<{ shape: Shape; result: Result }>();
  const [map, setMap] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");

  async function search(shape: Shape, page: number) {
    setPending(true);
    setNotice("");
    try { setSelected({ shape, result: await readSelection<Result>({ ...filters, page: String(page) }, shape) }); }
    catch { setNotice("Could not load this area. Check the coordinates and try again."); }
    finally { setPending(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (mode === "radius") {
      const radius = readCatalogueRadius({ lat: Number(data.get("lat")), lng: Number(data.get("lng")), km: Number(data.get("km")) });
      if (radius) { void search({ radius }, 1); return; }
    } else {
      const rows = String(data.get("vertices") ?? "").trim().split(/\r?\n/).map(row => {
        const pair = row.split(",").map(value => value.trim());
        return pair.length === 2 && pair.every(Boolean) ? { lat: Number(pair[0]), lng: Number(pair[1]) } : null;
      });
      const polygon = readCataloguePolygon(rows);
      if (polygon) { void search({ polygon }, 1); return; }
    }
    setNotice("Enter a valid radius or a simple polygon with three to 120 different points.");
  }

  const item = selected?.result.items[0];
  const center = useMemo(() => item ? { lat: item.lat, lng: item.lng } : null, [item]);
  return <div className="space-y-4">
    <form className="max-w-2xl rounded-xl border border-line bg-white p-4" onSubmit={submit}>
      <fieldset disabled={!hydrated || pending} className="min-w-0 space-y-3">
      <label className="market-label">Area method<select value={mode} className="market-field" onChange={event => setMode(event.target.value === "polygon" ? "polygon" : "radius")}>
        <option value="radius">Distance from a point</option><option value="polygon">Polygon from coordinates</option>
      </select></label>
      {mode === "radius" ? <div className="grid gap-3 sm:grid-cols-3">
        <label className="market-label">Latitude<input type="number" required name="lat" min={-90} max={90} step="any" className="market-field" /></label>
        <label className="market-label">Longitude<input type="number" required name="lng" min={-180} max={180} step="any" className="market-field" /></label>
        <label className="market-label">Radius (km)<input type="number" required name="km" min={0.001} max={500} step="any" className="market-field" /></label>
      </div> : <label className="market-label">Polygon vertices (one latitude, longitude pair per line)
        <textarea className="market-field" required rows={6} name="vertices" maxLength={5500} />
      </label>}
      <button className="market-primary" disabled={pending}>Find listings in this area</button>
      </fieldset>
    </form>
    {notice && <p role="alert" className="text-sm">{notice}</p>}
    {selected && <section className="space-y-3" aria-label="Selected area results" aria-busy={pending}>
      <p role="status" className="text-sm">{selected.result.total} in this area · {selected.result.catalogueTotal} in the filtered catalogue</p>
      <button className="market-secondary" type="button" aria-pressed={map} disabled={!selected.result.total} onClick={() => setMap(!map)}>{map ? "Hide area map" : "Show area map"}</button>
      {map && <ListingsMap baseTiles={false} listings={noListings} searchKey={JSON.stringify(selected.shape)} focus={center}
        onSelect={slug => router.push(`/listing/${slug}`)} loadPoints={viewport => readSelection<SearchMapResult>(filters, selected.shape, viewport)} />}
      {selected.result.items.length ? <ul className="divide-y divide-line rounded-md border border-line bg-white px-4">
        {selected.result.items.map(row => <li key={row.id} className="py-3"><Link className="market-link break-words" href={`/listing/${row.slug}`}>{row.title}</Link></li>)}
      </ul> : <p>No listings have a public location in this area.</p>}
      {selected.result.total > selected.result.pageSize && <nav className="flex flex-wrap items-center gap-3" aria-label="Area results pages">
        <button type="button" className="market-secondary" disabled={pending || selected.result.page <= 1} onClick={() => void search(selected.shape, selected.result.page - 1)}>Previous page</button>
        <span>Page {selected.result.page} of {Math.ceil(selected.result.total / selected.result.pageSize)}</span>
        <button type="button" className="market-secondary" disabled={pending || selected.result.page * selected.result.pageSize >= selected.result.total} onClick={() => void search(selected.shape, selected.result.page + 1)}>Next page</button>
      </nav>}
    </section>}
  </div>;
}
