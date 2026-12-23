'use client';
import React, { useEffect, useRef, useState } from 'react';
import type { Listing } from '../types';
import { listingTransactionLabel } from '@/lib/marketplace';
import type { SearchMapResult, SearchViewport } from '@/lib/search-query';

// Approximate hub coordinates for the demo listings, keyed by a fragment of the slug.
const COORDS: [string, [number, number]][] = [
  ['hinjawadi', [18.5912, 73.7389]], ['lonavala', [18.7481, 73.4072]], ['chakan', [18.76, 73.863]],
  ['sanand', [22.992, 72.381]], ['bhiwandi', [19.2813, 73.0483]], ['devanahalli', [13.247, 77.713]],
  ['alibaug', [18.8073, 72.8998]], ['sriperumbudur', [12.967, 79.942]], ['hosur', [12.7409, 77.8253]],
  ['noida', [28.5355, 77.391]], ['ghaziabad', [28.6692, 77.4538]], ['raj-nagar', [28.6789, 77.4390]], ['delhi', [28.6139, 77.209]],
];
export const coordsFor = (slug: string): [number, number] | null =>
  COORDS.find(([k]) => slug.includes(k))?.[1] ?? null;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** OpenStreetMap (Leaflet) view of the current result set. Leaflet is loaded lazily, client-side only. */
export function ListingsMap({ listings, onSelect, origin, searchKey, loadPoints, viewMemory, focus }: {
  listings: Listing[]; onSelect: (slug: string) => void;
  origin?: { lat: number; lng: number; label: string } | null;
  searchKey?: string;
  loadPoints?: (viewport: SearchViewport) => Promise<SearchMapResult>;
  viewMemory?: React.RefObject<{ center: [number, number]; zoom: number } | null>;
  focus?: { lat: number; lng: number } | null;
}) {
  const el = useRef<HTMLDivElement>(null);
  const onSelectRef = useRef(onSelect);
  const loadRef = useRef(loadPoints);
  const refresh = useRef<(filters: string) => void>(null);
  const activeMap = useRef<import('leaflet').Map>(null);
  const focusRef = useRef(focus);
  const live = searchKey !== undefined;
  const keyRef = useRef(searchKey);
  const [summary, setSummary] = useState('');
  useEffect(() => { onSelectRef.current = onSelect; loadRef.current = loadPoints; });
  useEffect(() => {
    focusRef.current = focus;
    if (focus && activeMap.current) activeMap.current.setView([focus.lat, focus.lng], 12, { animate: false });
  }, [focus]);
  useEffect(() => {
    keyRef.current = searchKey;
    if (searchKey !== undefined) refresh.current?.(searchKey);
  }, [searchKey]);

  useEffect(() => {
    let map: import('leaflet').Map | undefined;
    let request: AbortController | undefined;
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !el.current) return;
      const instance = L.map(el.current, { scrollWheelZoom: false, minZoom: 4 });
      const remembered = origin ? null : viewMemory?.current;
      const target = focusRef.current;
      map = instance.setView(remembered?.center ?? (target ? [target.lat, target.lng] : origin ? [origin.lat, origin.lng] : [21, 78]), remembered?.zoom ?? (target ? 12 : origin ? 10 : 5));
      activeMap.current = map;
      if (viewMemory && !origin) instance.on('moveend', () => {
        const center = instance.getCenter();
        viewMemory.current = { center: [center.lat, center.lng], zoom: instance.getZoom() };
      });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);

      const style = getComputedStyle(document.documentElement);
      const clay = style.getPropertyValue('--c-clay').trim() || '#B5502C';
      const graphite = style.getPropertyValue('--c-graphite').trim() || '#16181B';
      if (live) {
        const markers = L.layerGroup().addTo(instance);
        if (origin) L.circleMarker([origin.lat, origin.lng], { radius: 7, color: '#2563eb' }).addTo(instance).bindTooltip(`Start: ${esc(origin.label)}`);
        const fetchPoints = async (filters: string) => {
          request?.abort();
          const controller = new AbortController();
          request = controller;
          const bounds = instance.getBounds();
          const west = Math.max(-180, bounds.getWest()), east = Math.min(180, bounds.getEast());
          const viewport = { south: Math.max(-90, bounds.getSouth()), north: Math.min(90, bounds.getNorth()), west, east };
          markers.clearLayers();
          setSummary('Loading locations in the map…');
          try {
            const result = loadRef.current ? await loadRef.current(viewport) : await fetch('/api/marketplace-search', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
              body: JSON.stringify({ filters: JSON.parse(filters), viewport }),
            }).then((response) => {
              if (!response.ok) throw new Error('Map unavailable');
              return response.json() as Promise<SearchMapResult>;
            });
            const { points, total } = result;
            if (controller.signal.aborted) return;
            for (const point of points) {
              const marker = L.circleMarker([point.lat, point.lng], {
                radius: point.count === 1 ? 8 : Math.min(24, 10 + Math.log2(point.count) * 2),
                color: graphite, weight: 2, fillColor: clay, fillOpacity: .9,
              }).addTo(markers);
              const label = document.createElement('button');
              if (point.slug) {
                label.textContent = `View ${point.title ?? 'listing'}`;
                label.onclick = () => onSelectRef.current(point.slug!);
              } else {
                label.textContent = `${point.count} listings in this area. Zoom closer.`;
                label.onclick = () => instance.setView([point.lat, point.lng], instance.getZoom() + 2);
              }
              marker.bindPopup(label);
            }
            const located = points.reduce((sum, point) => sum + point.count, 0);
            setSummary(`${located} of ${total} matching listings located in this map area.`);
          } catch {
            if (!controller.signal.aborted) setSummary('Could not load this map area. Pan or zoom to try again.');
          }
        };
        refresh.current = (filters) => { void fetchPoints(filters); };
        const refreshViewport = () => { if (keyRef.current !== undefined) refresh.current?.(keyRef.current); };
        instance.on('moveend', refreshViewport);
        refreshViewport();
        return;
      }
      const pts: [number, number][] = [];
      for (const l of listings) {
        const c: [number, number] | null = l.lat != null && l.lng != null ? [l.lat, l.lng] : coordsFor(l.slug);
        if (!c) continue;
        pts.push(c);
        const m = L.circleMarker(c, { radius: 9, color: graphite, weight: 2, fillColor: clay, fillOpacity: 0.9 }).addTo(map);
        const box = document.createElement('div');
        box.innerHTML = `<strong>${esc(l.title)}</strong><br/><span>${esc(l.city)} · ${esc(listingTransactionLabel(l.listingType))} · ${esc(l.priceDisplay)}</span><br/>`;
        const btn = document.createElement('button');
        btn.textContent = 'View dossier →';
        btn.style.cssText = 'margin-top:6px;color:' + clay + ';font-weight:600;cursor:pointer';
        btn.onclick = () => onSelectRef.current(l.slug);
        box.appendChild(btn);
        m.bindPopup(box);
      }
      if (origin) {
        const o: [number, number] = [origin.lat, origin.lng];
        L.circleMarker(o, { radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).addTo(map).bindTooltip(`Start: ${esc(origin.label)}`);
        pts.push(o);
      }
      if (pts.length && !remembered) map.fitBounds(pts, { padding: [40, 40], maxZoom: origin ? 12 : 9 });
    })().catch(() => { if (!cancelled) setSummary('Could not load this map area. Switch to the catalogue list.'); });
    return () => { cancelled = true; request?.abort(); refresh.current = null; activeMap.current = null; map?.remove(); };
  }, [listings, origin, live, viewMemory]);

  return (
    <div className="relative">
      <div ref={el} className="h-[clamp(19rem,54dvh,35rem)] w-full rounded-sm border border-line" aria-label="Map of matching listings" />
      {live && <p role="status" className="mt-2 text-sm text-stone">{summary}</p>}
    </div>
  );
}
