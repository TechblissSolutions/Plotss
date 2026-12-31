import type { FilmProfile } from "./film-frames";

// The build packs the original sequence into a bounded 11 x 11 bitmap.
// Scrubbing, including reverse scroll, never waits for a new network request.
export class ReviewFilm {
  private request = new AbortController();
  private bitmap?: ImageBitmap;
  constructor(private profile: FilmProfile) {}
  async preload() {
    const signal = this.request.signal;
    const response = await fetch('/bay04-v2/scroll-' + this.profile + '.webp', { signal });
    if (!response.ok) throw Error('Film unavailable');
    const bitmap = await createImageBitmap(await response.blob());
    if (signal.aborted) { bitmap.close(); signal.throwIfAborted(); }
    this.bitmap = bitmap;
  }
  draw(canvas: HTMLCanvasElement, index: number) {
    if (!this.bitmap) return false;
    const w = this.bitmap.width / 11, h = this.bitmap.height / 11;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const context = canvas.getContext('2d', {alpha: false});
    if (!context) return false;
    context.drawImage(this.bitmap, index % 11 * w, Math.floor(index / 11) * h, w, h, 0, 0, w, h);
    return true;
  }
  dispose() { this.request.abort(); this.bitmap?.close(); }
}
