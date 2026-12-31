export const mediaTypes = {
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', webm: 'video/webm', mp4: 'video/mp4', avif: 'image/avif', webp: 'image/webp',
} as const;
export type MediaFormat = keyof typeof mediaTypes;
export type Quality = 'low' | 'standard' | 'high';
export type Rendition = Readonly<{ format: MediaFormat; quality: Quality; path: string; bytes: number; width?: number; height?: number }>;
export type MediaPoint = readonly [number, number, number];
export type MediaManifest = Readonly<{
  id: string;
  version: string;
  propertyRef: string;
  visibility: 'public' | 'private';
  rights: string;
  alt: string;
  kind: 'model' | 'film' | 'panorama' | 'floor-plan';
  poster: Rendition;
  renditions: readonly Rendition[];
  coordinates?: { axis: 'Y-up'; units: 'm'; origin: MediaPoint };
  views?: readonly { name: string; position: MediaPoint; target: MediaPoint }[];
  hotspots?: readonly { id: string; label: string; at: MediaPoint; measure?: { value: number; unit: 'm' | 'm²' | 'ft' | 'sq ft'; source: 'illustrative' | 'reported' | 'document' } }[];
}>;
const slug = /^[a-z0-9][a-z0-9-]{0,79}$/;
const formats: Record<MediaManifest['kind'], readonly MediaFormat[]> = {
  model: ['glb', 'gltf'], film: ['mp4', 'webm'], panorama: ['avif', 'webp'], 'floor-plan': ['avif', 'webp'],
};

export function validateManifest(asset: MediaManifest): boolean {
  if (!slug.test(asset.id) || !slug.test(asset.version) || !slug.test(asset.propertyRef) || !asset.rights.trim() || !asset.alt.trim() ||
      !['public','private'].includes(asset.visibility) || !Object.hasOwn(formats, asset.kind) || !asset.renditions.length) return false;
  const prefix = `/media/${asset.id}/${asset.version}/`;
  const path = (file: Rendition) => file.path.startsWith(prefix) && /^[a-z0-9][a-z0-9-]*\.[a-z0-9]+$/.test(file.path.slice(prefix.length)) &&
    file.path.endsWith(`.${file.format}`) && Number.isSafeInteger(file.bytes) && file.bytes > 0 && ['low','standard','high'].includes(file.quality);
  if (!['avif','webp'].includes(asset.poster.format) || !path(asset.poster) || !asset.renditions.every(file => path(file) && formats[asset.kind].includes(file.format))) return false;
  for(const file of [asset.poster, ...asset.renditions]) if (['avif','webp','mp4','webm'].includes(file.format) &&
    !(Number.isSafeInteger(file.width) && Number.isSafeInteger(file.height) && (file.width ?? 0) > 0 && (file.height ?? 0) > 0)) return false;
  const point = (value: MediaPoint) => value.length === 3 && value.every(Number.isFinite);
  const hotspots = asset.hotspots ?? [];
  return (asset.kind !== 'model' || (asset.coordinates?.axis === 'Y-up' && asset.coordinates.units === 'm' && point(asset.coordinates.origin))) &&
    (asset.views ?? []).every(view => Boolean(view.name.trim()) && point(view.position) && point(view.target)) &&
    new Set(hotspots.map(hotspot => hotspot.id)).size === hotspots.length && hotspots.every(hotspot => slug.test(hotspot.id) && hotspot.label.trim() &&
      point(hotspot.at) && (!hotspot.measure || (Number.isFinite(hotspot.measure.value) && hotspot.measure.value >= 0)));
}

export function chooseMedia(asset: MediaManifest, options: { activated: boolean; authorized: boolean; reducedMotion: boolean; constrained: boolean; supported: readonly MediaFormat[] }): Rendition | null {
  if (!validateManifest(asset) || (asset.visibility === 'private' && !options.authorized)) return null;
  if (!options.activated || (options.reducedMotion && (asset.kind === 'film' || asset.kind === 'model'))) return asset.poster;
  const quality = options.constrained ? ['low'] : ['standard','low','high'];
  return quality.flatMap(level => asset.renditions.filter(rendition => rendition.quality === level && options.supported.includes(rendition.format)))[0] ?? asset.poster;
}

export function mediaLifetime<T extends { dispose: () => void }>() {
  let owned: T | undefined;
  let current: AbortController | undefined;
  function release() {
    current?.abort();
    current = undefined;
    const previous = owned;
    owned = undefined;
    previous?.dispose();
  }
  async function activate(load: (signal: AbortSignal) => Promise<T>) {
    release();
    const attempt = new AbortController();
    current = attempt;
    try {
      const next = await load(attempt.signal);
      if (attempt.signal.aborted) { next.dispose(); return null; }
      owned = next;
      return next;
    } catch (error) {
      if (attempt.signal.aborted) return null;
      current = undefined;
      throw error;
    }
  }
  return { activate, release };
}
