export const frameCount = 121;
const framesPerSheet = 8;
const columns = 4;
const lastSheet = Math.ceil(frameCount / framesPerSheet) - 1;
const sheetLimit = 4;
export const filmProfiles = {
  wide: { width: 768, height: 448 },
  portrait: { width: 384, height: 640 },
} as const;

export type FilmProfile = keyof typeof filmProfiles;

type Sheet = { request: AbortController; image?: ImageBitmap; ready: Promise<ImageBitmap> };

export class FilmFrames {
  private sheets = new Map<number, Sheet>();
  private decoding = new Set<Promise<ImageBitmap>>();
  private readonly size;

  constructor(private readonly profile: FilmProfile, private readonly approved = false) {
    this.size = filmProfiles[profile];
  }

  async preload(index: number) {
    const sheet = Math.floor(index / framesPerSheet);
    const startup = this.load(sheet).ready;
    this.prepare(index, 1);
    await startup;
  }

  prepare(index: number, direction: number) {
    const center = Math.floor(index / framesPerSheet);
    const sign = direction < 0 ? -1 : 1;
    const near = [center, center + sign, center + 2 * sign, center - sign, center - 2 * sign, center - 3 * sign]
      .filter((sheet) => sheet >= 0 && sheet <= lastSheet).slice(0, sheetLimit);
    for (const [key, entry] of this.sheets) {
      if (!near.includes(key)) this.release(key, entry);
    }
    for (const key of near) void this.load(key).ready.catch(() => {});
  }

  draw(canvas: HTMLCanvasElement, index: number): boolean | null {
    const sheet = this.load(Math.floor(index / framesPerSheet));
    if (!sheet.image) return null;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) return false;
    const { width, height } = this.size;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const offset = index % framesPerSheet;
    context.drawImage(sheet.image, (offset % columns) * width, Math.floor(offset / columns) * height, width, height, 0, 0, width, height);
    return true;
  }

  wait(index: number) {
    return this.load(Math.floor(index / framesPerSheet)).ready;
  }

  dispose() {
    for (const [key, entry] of this.sheets) this.release(key, entry);
  }

  private load(sheet: number): Sheet {
    const known = this.sheets.get(sheet);
    if (known) return known;
    const request = new AbortController();
    const suffix = `${this.profile}-${String(sheet).padStart(2, "0")}.webp`;
    const url = this.approved ? `/bay04-v2/sequence-${suffix}` : `/tour/bay04-r1-${suffix}`;
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]);
    const entry: Sheet = { request, ready: fetch(url, { signal }).then(async (response) => {
      if (!response.ok) throw new Error("Walkthrough media unavailable");
      return this.decode(await response.blob(), entry, signal);
    }) };
    this.sheets.set(sheet, entry);
    return entry;
  }

  private async decode(blob: Blob, entry: Sheet, signal: AbortSignal) {
    signal.throwIfAborted();
    while (this.decoding.size && this.decoding.size + [...this.sheets.values()].filter(sheet => sheet.image).length >= sheetLimit) {
      // Browser decodes already in progress still occupy a slot after a seek cancels them.
      await Promise.race([...this.decoding].map(pending => pending.catch(() => undefined)));
      signal.throwIfAborted();
    }
    const pending = createImageBitmap(blob);
    this.decoding.add(pending);
    try {
      const image = await pending;
      if (signal.aborted) {
        image.close();
        signal.throwIfAborted();
      }
      entry.image = image;
      return image;
    } finally {
      this.decoding.delete(pending);
    }
  }

  private release(key: number, entry: Sheet) {
    entry.request.abort();
    entry.image?.close();
    this.sheets.delete(key);
  }
}
