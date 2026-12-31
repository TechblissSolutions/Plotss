import { distanceKm, type Point } from '@/lib/geo';
import type { SearchViewport } from '@/lib/search-query';

export type MapEvidence = { id: string; publicPoint: Point | null; precisePoint?: Point };
export type MapFilter = { viewport?: SearchViewport; radius?: { center: Point; km: number }; polygon?: readonly Point[] };

const valid = (point: Point) => Number.isFinite(point.lat) && Number.isFinite(point.lng) && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180;

function readPoint(value: unknown): Point | null {
  if (!value || typeof value !== 'object' || !('lat' in value) || !('lng' in value) ||
      typeof value.lat !== 'number' || typeof value.lng !== 'number') return null;
  const point = { lat: value.lat, lng: value.lng };
  return valid(point) ? point : null;
}

const cross = (a: Point, b: Point, c: Point) => (b.lng - a.lng) * (c.lat - a.lat) - (b.lat - a.lat) * (c.lng - a.lng);
const between = (value: number, a: number, b: number) => Math.min(a, b) <= value && value <= Math.max(a, b);

function intersects(a: Point, b: Point, c: Point, d: Point) {
  const abc = cross(a, b, c), abd = cross(a, b, d), cda = cross(c, d, a), cdb = cross(c, d, b);
  const on = (x: Point, y: Point, p: Point, offset: number) =>
    Math.abs(offset) < 1e-12 && between(p.lat, x.lat, y.lat) && between(p.lng, x.lng, y.lng);
  return on(a, b, c, abc) || on(a, b, d, abd) || on(c, d, a, cda) || on(c, d, b, cdb) ||
    (abc * abd < 0 && cda * cdb < 0);
}

export function readCataloguePolygon(value: unknown): Point[] | null {
  if (!Array.isArray(value) || value.length < 3 || value.length > 120) return null;
  const polygon: Point[] = [];
  for (const vertex of value) {
    const point = readPoint(vertex);
    if (!point) return null;
    polygon.push(point);
  }
  const lons = polygon.map(point => point.lng);
  if (Math.max(...lons) - Math.min(...lons) > 180 || new Set(polygon.map(point => `${point.lat},${point.lng}`)).size !== polygon.length) return null;
  const edges = polygon.map((point, index) => [point, polygon[(index + 1) % polygon.length]] as const);
  if (Math.abs(edges.reduce((total, [a, b]) => total + cross(polygon[0], a, b), 0)) < 1e-10) return null;
  for (const [index, [a, b]] of edges.entries()) {
    for (let next = index + 2; next < edges.length; next++) {
      if (index === 0 && next === edges.length - 1) continue;
      if (intersects(a, b, ...edges[next])) return null;
    }
  }
  return polygon;
}

export function readCatalogueRadius(value: unknown): { lat: number; lng: number; km: number } | null {
  if (!value || typeof value !== 'object' || !('km' in value) || typeof value.km !== 'number' ||
      !Number.isFinite(value.km) || value.km <= 0 || value.km > 500) return null;
  const point = readPoint(value);
  return point && { ...point, km: value.km };
}

/** Local candidate polygons use an ordinary longitude range and do not span the date line. */
export function pointInside(point: Point, polygon: readonly Point[]): boolean {
  if (!valid(point) || polygon.length < 3 || polygon.length > 200 || polygon.some(p => !valid(p))) return false;
  if (Math.max(...polygon.map(p => p.lng)) - Math.min(...polygon.map(p => p.lng)) > 180) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j], b = polygon[i];
    const cross = (point.lat - a.lat) * (b.lng - a.lng) - (point.lng - a.lng) * (b.lat - a.lat);
    const boundary = Math.abs(cross) < 1e-10 && point.lat >= Math.min(a.lat,b.lat) && point.lat <= Math.max(a.lat,b.lat) &&
      point.lng >= Math.min(a.lng,b.lng) && point.lng <= Math.max(a.lng,b.lng);
    if (boundary) return true;
    if ((a.lat > point.lat) !== (b.lat > point.lat) && point.lng < (b.lng - a.lng) * (point.lat - a.lat) / (b.lat - a.lat) + a.lng) inside = !inside;
  }
  return inside;
}

export function previewLocations(records: readonly MapEvidence[], filter: MapFilter) {
  const { viewport, radius, polygon } = filter;
  const matches = records.flatMap(({ id, publicPoint: point }) => point && valid(point) &&
    (!radius || (valid(radius.center) && Number.isFinite(radius.km) && radius.km >= 0 && distanceKm(point,radius.center) <= radius.km)) &&
    (!polygon || pointInside(point,polygon)) ? [{ id, point }] : []);
  const inside = matches.filter(({point}) => !viewport || (point.lat >= viewport.south && point.lat <= viewport.north && point.lng >= viewport.west && point.lng <= viewport.east));
  return { catalogueTotal:records.length, locatedTotal:matches.length, viewportTotal:inside.length, points:inside };
}
