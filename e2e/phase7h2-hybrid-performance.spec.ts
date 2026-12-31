import { expect, test } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { LIVE_ENABLED, restrictLiveBrowser } from "./support/live-db";

const enabled = process.env.PLOTSS_PHASE7_HYBRID_PROFILE === "1";
test.skip(!LIVE_ENABLED || !enabled, "Requires the guarded hybrid profiling candidate.");

const widths = [390, 1280, 1366, 1280];
const p95 = (values: number[]) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * .95) - 1];
const media = /\/tour\/(?:bay04-r1-.*\.webp|.*\.js|(?:floor|metal|wall|qwantani)[^/]*)$/;

type Frame = { index: number; at: number; sample: number | null };
type HybridProbe = {
  frames: Frame[];
  bitmaps: { active: number; peak: number };
};

test("hybrid measures 20 independent forward and reverse production runs", async ({ browser, baseURL }, info) => {
  test.setTimeout(330_000);
  const result = { browser: browser.version(), runs: [] as object[] };
  const path = info.outputPath("hybrid-playback.json");
  const misses: string[] = [];
  for (const [batch, width] of widths.entries()) {
    for (let run = 0; run < 5; run++) {
      const viewport = { width, height: width === 390 ? 844 : 768 };
      const context = await browser.newContext({ baseURL, viewport, hasTouch: width === 390, reducedMotion: "no-preference" });
      await restrictLiveBrowser(context);
      await context.addInitScript(() => {
        localStorage.setItem("plotss_consent", "denied");
        const probe: HybridProbe = { frames: [], bitmaps: { active: 0, peak: 0 } };
        Object.defineProperty(window, "hybridProbe", { value: probe });
        const tracked = new WeakSet<ImageBitmap>();
        const decode = window.createImageBitmap;
        window.createImageBitmap = (async (...args: Parameters<typeof window.createImageBitmap>) => {
          const bitmap = await decode(...args);
          tracked.add(bitmap);
          probe.bitmaps.active++;
          probe.bitmaps.peak = Math.max(probe.bitmaps.active, probe.bitmaps.peak);
          return bitmap;
        }) as typeof window.createImageBitmap;
        const close = ImageBitmap.prototype.close;
        ImageBitmap.prototype.close = function () {
          if (tracked.delete(this)) probe.bitmaps.active--;
          return close.call(this);
        };
        new MutationObserver(records => {
          for (const record of records) {
            const node = record.target;
            if (!(node instanceof HTMLCanvasElement) || !node.matches(".bay04-film")) continue;
            const index = Number(node.dataset.frame);
            const at = performance.now();
            if (probe.frames.at(-1)?.index === index) continue;
            const sample = index % 30 === 0 ? node.getContext("2d")!.getImageData(node.width >> 2, node.height >> 2, 15, 15).data
              .reduce((sum, item, i) => sum + item * (i % 13), 0) : null;
            probe.frames.push({ index, at, sample });
          }
        }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-frame"] });
      });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      let failure: unknown;
      try {
        expect((await page.goto("/"))?.ok()).toBe(true);
        const tour = page.getByRole("region", { name: "Bay 04 warehouse walkthrough" });
        const canvas = tour.locator("canvas");
        const activate = tour.getByRole("button", { name: "Explore walkthrough" });
        await expect(activate).toBeEnabled();
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(460);
        const opening = await page.evaluate(() => performance.getEntriesByType("resource").map(resource => {
          const entry = resource as PerformanceResourceTiming;
          return { path: new URL(entry.name).pathname, bytes: entry.transferSize };
        }));
        const click = await page.evaluate(() => performance.now());
        await activate.click();
        await expect(canvas).toHaveAttribute("data-frame", "0", { timeout: 12_000 });
        const report = await tour.evaluate(async (node, { small, click }) => {
          const probe = (window as unknown as { hybridProbe: HybridProbe }).hybridProbe;
          const sticky = node.querySelector<HTMLElement>(".bay04-opening")!;
          const slider = node.querySelector<HTMLInputElement>("input[type=range]")!;
          const canvas = node.querySelector<HTMLCanvasElement>("canvas")!;
          const start = window.scrollY + node.getBoundingClientRect().top - (parseFloat(getComputedStyle(sticky).top) || 0);
          const distance = node.clientHeight - sticky.clientHeight;
          const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
          const target = (value: number) => {
            if (small) {
              slider.value = String(value);
              slider.dispatchEvent(new Event("input", { bubbles: true }));
            } else window.scrollTo({ top: start + distance * (value / 120), behavior: "instant" });
          };
          const reaches = async (value: number) => {
            const until = performance.now() + 2500;
            while (Number(canvas.dataset.frame) !== value && performance.now() < until) await nextFrame();
            if (Number(canvas.dataset.frame) !== value) throw new Error(`Did not draw frame ${value}`);
          };
          const sweep = async (last: number, end: number, step: number) => {
            const offset = probe.frames.length;
            const since = performance.now();
            for (let i = last + step; i !== end + step; i += step) {
              await nextFrame();
              target(i);
            }
            await reaches(end);
            const frames = probe.frames.slice(offset);
            return { duration: performance.now() - since, frames, gaps: frames.slice(1).map((frame, i) => frame.at - frames[i].at),
              dropped: Math.abs(end - last) - frames.length };
          };
          const activation = probe.frames[0].at - click;
          const forward = await sweep(0, 120, 1);
          const reverse = await sweep(120, 0, -1);
          const jumps = [];
          const coldJump = [];
          for (const index of [14, 7, 19, 12, 106, 114, 102, 120, 109, 101, 119, 116]) {
            const now = performance.now();
            target(index);
            await reaches(index);
            const metric = { index, elapsed: probe.frames.at(-1)!.at - now };
            if (index === 106) coldJump.push(metric);
            else jumps.push(metric);
          }
          return { activation, forward, reverse, jumps, coldJump, bitmaps: { ...probe.bitmaps }, buffer: [canvas.width, canvas.height] };
        }, { small: width === 390, click });
        const imageBytes = opening.filter(item => /\.(?:webp|avif|png|jpe?g|svg)$|\/_next\/image/.test(item.path)).reduce((sum, item) => sum + item.bytes, 0);
        const posters = opening.filter(item => /\/tour\/exterior(?:-mobile)?\.webp$/.test(item.path));
        const beforeOptIn = opening.filter(item => media.test(item.path));
        const transferred = await page.evaluate(() => performance.getEntriesByType("resource").filter(item => /\/tour\/bay04-r1-/.test(item.name))
          .map(item => ({ path: new URL(item.name).pathname, bytes: (item as PerformanceResourceTiming).transferSize })));
        const budget = width === 390 ? 75_865 : 254_063;
        const timing = [report.forward, report.reverse].map(direction => ({
          p95: p95(direction.gaps), worst: Math.max(...direction.gaps), intervals: direction.gaps.length,
          distinctPixels: new Set(direction.frames.flatMap(item => item.sample === null ? [] : [item.sample])).size,
        }));
        const seekP95 = p95(report.jumps.map(item => item.elapsed));
        const passed = imageBytes <= budget && posters.length === 1 && !beforeOptIn.length &&
          timing.every(item => item.intervals >= 50 && item.p95 <= 33.3 && item.worst <= 150 && item.distinctPixels >= 3) &&
          seekP95 <= 200 && report.bitmaps.peak <= 4 && !errors.length;
        result.runs.push({ batch, run, viewport, opening, imageBytes, beforeOptIn, posters, transferred, timing, seekP95, passed, ...report });
        if (!passed) misses.push(`${width}px batch ${batch + 1} run ${run + 1}`);
      } catch (error) {
        failure = error;
        misses.push(`${width}px batch ${batch + 1} run ${run + 1} interrupted`);
      } finally {
        if (failure) result.runs.push({ batch, run, viewport, failure: String(failure).slice(0, 300), errors });
        await context.close();
        await writeFile(path, JSON.stringify(result, null, 2));
      }
    }
  }
  expect(result.runs).toHaveLength(20);
  expect(misses).toEqual([]);
});

test("hybrid cancels a slow start, survives a blocked seek and retries", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "no-preference" });
  await restrictLiveBrowser(context);
  await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
  const page = await context.newPage();
  try {
    await page.goto("/");
    const tour = page.getByRole("region", { name: "Bay 04 warehouse walkthrough" });
    const initial = "**/tour/bay04-r1-portrait-00.webp";
    let releaseRequest!: () => void;
    const held = new Promise<void>(resolve => { releaseRequest = resolve; });
    await page.route(initial, async route => {
      await held;
      await route.abort().catch(() => {});
    }, { times: 1 });
    await tour.getByRole("button", { name: "Explore walkthrough" }).click();
    await expect(tour.getByRole("status")).toContainText("Preparing the walkthrough");
    await tour.getByRole("button", { name: "Cancel loading" }).click();
    releaseRequest();
    await expect(tour.locator("canvas")).toHaveCount(0);

    await tour.getByRole("button", { name: "Explore walkthrough" }).click();
    await expect(tour.locator("canvas")).toHaveAttribute("data-frame", "0");
    await page.route("**/tour/bay04-r1-portrait-15.webp", route => route.abort(), { times: 1 });
    await tour.getByRole("slider", { name: "Camera position" }).press("End");
    await expect(tour.getByRole("status")).toContainText("Photo chapters are available");
    await tour.getByRole("button", { name: "Retry walkthrough" }).click();
    await expect(tour.locator("canvas")).toHaveAttribute("data-frame", "0");
    await tour.getByRole("slider", { name: "Camera position" }).press("End");
    await expect(tour.locator("canvas")).toHaveAttribute("data-frame", "120");
    await page.evaluate(() => { const busyUntil = performance.now() + 230; while (performance.now() < busyUntil) { /* Intentional local long task. */ } });
    await tour.getByRole("slider", { name: "Camera position" }).press("Home");
    await expect(tour.locator("canvas")).toHaveAttribute("data-frame", "0");
    await tour.getByRole("button", { name: "Exit walkthrough" }).click();
    await expect(tour.locator("canvas")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("hybrid releases resources over twenty exit and revisit cycles", async ({ browser, baseURL }) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "no-preference" });
  await restrictLiveBrowser(context);
  await context.addInitScript(() => {
    localStorage.setItem("plotss_consent", "denied");
    const context = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
      if (kind.startsWith("webgl")) throw new Error("WebGL unavailable");
      return Reflect.apply(context, this, [kind, ...args]);
    } as typeof context;
    let open = 0;
    const active = new WeakSet<ImageBitmap>();
    const decoder = window.createImageBitmap;
    window.createImageBitmap = (async (...args: Parameters<typeof window.createImageBitmap>) => {
      const bitmap = await decoder(...args);
      active.add(bitmap);
      open++;
      return bitmap;
    }) as typeof window.createImageBitmap;
    const close = ImageBitmap.prototype.close;
    ImageBitmap.prototype.close = function () {
      if (active.delete(this)) open--;
      return close.call(this);
    };
    Object.defineProperty(window, "openHybridBitmaps", { get: () => open });
  });
  const page = await context.newPage();
  const openBitmaps = () => page.evaluate(() => (window as unknown as { openHybridBitmaps: number }).openHybridBitmaps);
  try {
    await page.goto("/");
    const tour = page.getByRole("region", { name: "Bay 04 warehouse walkthrough" });
    for (let cycle = 0; cycle < 20; cycle++) {
      await tour.getByRole("button", { name: "Explore walkthrough" }).click();
      await expect(tour.locator("canvas")).toHaveAttribute("data-frame", "0");
      await tour.getByRole("button", { name: "Exit walkthrough" }).click();
      await expect(tour.locator("canvas")).toHaveCount(0);
      await expect.poll(openBitmaps).toBe(0);
      if (cycle % 5 === 4) {
        await page.goto("/search");
        await page.goBack();
        await expect(tour).toHaveAttribute("data-mode", "poster");
      }
    }
    await expect(page.getByRole("form", { name: "Find a property" })).toBeAttached();
  } finally {
    await context.close();
  }
});

test("Studio art waits for its section and both selected studies render", async ({ browser, baseURL }, info) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 768 }, reducedMotion: "reduce" });
  await restrictLiveBrowser(context);
  await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
  const page = await context.newPage();
  const photos: string[] = [];
  page.on("request", request => {
    const route = new URL(request.url()).pathname;
    if (route.startsWith("/tour/studio-")) photos.push(route);
  });
  try {
    await page.goto("/");
    const studio = page.getByRole("region", { name: "Plotss Studio" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(photos).toEqual([]);
    const figure = studio.getByRole("figure");
    await figure.scrollIntoViewIfNeeded();
    const warehouse = figure.getByRole("img", { name: "Loading bays and industrial frontage" });
    await expect(warehouse).toBeInViewport();
    await warehouse.evaluate((node: HTMLImageElement) => node.decode());
    await expect(figure).toContainText("Warehouse design study");
    await studio.getByRole("button", { name: "Villa", exact: true }).click();
    const villa = figure.getByRole("img", { name: "Exterior composition and arrival" });
    await expect(villa).toBeInViewport();
    await villa.evaluate((node: HTMLImageElement) => node.decode());
    expect(photos).toEqual(["/tour/studio-warehouse.webp", "/tour/studio-villa.webp"]);
    await studio.screenshot({ path: info.outputPath("studio-deferred-media-1280.png") });
  } finally {
    await context.close();
  }
});
