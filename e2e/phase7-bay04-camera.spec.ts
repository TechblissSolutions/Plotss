import { writeFile } from "node:fs/promises";
import { chromium, expect, test } from "@playwright/test";
import { LIVE_ENABLED, restrictLiveBrowser } from "./support/live-db";

test.skip(!LIVE_ENABLED || process.env.PLOTSS_PHASE7_BAY04_CAMERA !== "1", "Requires the owned Bay 04 camera timing tier.");

const budget = 33.3;
const profiles = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 720 },
  { name: "desktop confirmation", width: 1366, height: 768 },
];

function stats(intervals: number[]) {
  const sorted = [...intervals].sort((a, b) => a - b);
  return { count: sorted.length, p50: sorted[Math.ceil(sorted.length * .5) - 1] ?? null,
    p95: sorted[Math.ceil(sorted.length * .95) - 1] ?? null, worst: sorted.at(-1) ?? null,
    overBudget: intervals.filter(value => value > budget).length };
}

for (const { name, width, height } of profiles) {
  test(`actual Bay 04 camera stays inside the software frame budget at ${name}`, async ({ baseURL, browserName }, info) => {
    test.skip(browserName !== "chromium", "The matched camera profile uses Chromium SwiftShader.");
    test.setTimeout(300_000);
    const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
    const runs = [];
    const failures: string[] = [];
    try {
      for (let trial = 1; trial <= 5; trial++) {
        const context = await browser.newContext({ baseURL, viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: "no-preference" });
        try {
          await restrictLiveBrowser(context);
          await context.addInitScript(() => {
            localStorage.setItem("plotss_consent", "denied");
            const counters = { drawCalls: 0 };
            const draw = WebGL2RenderingContext.prototype.drawElementsInstanced;
            WebGL2RenderingContext.prototype.drawElementsInstanced = function (...args) {
              if ((this.canvas as HTMLCanvasElement).classList.contains("bay04-canvas")) counters.drawCalls++;
              return draw.apply(this, args);
            };
            Object.defineProperty(window, "bay04CameraCounters", { value: counters });
          });
          const page = await context.newPage();
          await page.goto("/", { waitUntil: "domcontentloaded" });
          const tour = page.getByRole("region", { name: "Bay 04 warehouse walkthrough" });
          const initial = await page.evaluate(() => performance.getEntriesByType("resource").map(item => new URL(item.name).pathname)
            .filter(item => /\/tour\/(?:.*\.js|(?:floor|metal|wall|qwantani).*)$/.test(item)));
          await tour.getByRole("button", { name: "View in 3D", exact: true }).click();
          await expect(tour).toHaveAttribute("data-mode", /^(webgl|fallback)$/, { timeout: 15_000 });
          const metadata = await page.evaluate(() => {
            const canvas = document.querySelector<HTMLCanvasElement>(".bay04-canvas");
            const gl = canvas?.getContext("webgl2");
            const extension = gl?.getExtension("WEBGL_debug_renderer_info");
            return { backend: extension && gl?.getParameter(extension.UNMASKED_RENDERER_WEBGL) as string | undefined,
              buffer: canvas ? [canvas.width, canvas.height] : null };
          });
          const directions = [];
          for (const reversed of [false, true]) {
            const timing = await tour.evaluate(async (opening, reverse) => {
              const counts = (window as unknown as { bay04CameraCounters: { drawCalls: number } }).bay04CameraCounters;
              const intervals: number[] = [];
              const chapters = new Set<string>();
              const slider = opening.querySelector<HTMLInputElement>('input[type="range"]');
              const distance = opening.clientHeight - opening.firstElementChild!.clientHeight;
              const origin = opening.getBoundingClientRect().top + scrollY;
              let lastDrawAt: number | undefined;
              let lastCount = counts.drawCalls;
              let index = 0;
              const first = counts.drawCalls;
              await new Promise<void>(resolve => {
                function frame(now: number) {
                  if (opening.getAttribute("data-mode") !== "webgl") { resolve(); return; }
                  if (counts.drawCalls !== lastCount) {
                    if (lastDrawAt !== undefined) intervals.push(now - lastDrawAt);
                    lastDrawAt = now;
                    lastCount = counts.drawCalls;
                    chapters.add(opening.getAttribute("data-chapter") ?? "unknown");
                  }
                  if (index <= 32) {
                    const fraction = (reverse ? 1 - index / 32 : index / 32) * .79;
                    if (slider) {
                      slider.value = String(Math.round(fraction * 100));
                      slider.dispatchEvent(new Event("input", { bubbles: true }));
                    } else window.scrollTo({ top: origin + distance * fraction, behavior: "instant" });
                  }
                  if (++index <= 34) requestAnimationFrame(frame);
                  else resolve();
                }
                requestAnimationFrame(frame);
              });
              return { intervals, chapters: [...chapters], drawCalls: counts.drawCalls - first, mode: opening.getAttribute("data-mode") };
            }, reversed);
            directions.push({ reversed, ...timing, stats: stats(timing.intervals) });
            if (trial === 1) await page.screenshot({ path: info.outputPath(reversed ? "reverse.png" : "forward.png"), timeout: 10_000 })
              .catch(error => failures.push(`trial ${trial} screenshot: ${String(error)}`));
          }
          const aggregate = stats(directions.flatMap(direction => direction.intervals));
          const requests = await page.evaluate(() => (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
            .filter(item => /\/tour\/(?:.*\.js|(?:floor|metal|wall|qwantani).*)$/.test(new URL(item.name).pathname))
            .map(item => ({ asset: new URL(item.name).pathname, bytes: item.transferSize })));
          runs.push({ trial, ...metadata, initial, requests, directions, aggregate });
          if (initial.length || !metadata.backend?.includes("SwiftShader") || aggregate.count < 25 || aggregate.p95 === null || aggregate.p95 > budget ||
              directions.some(item => item.mode !== "webgl") || !directions[0].chapters.includes("aisle") || !directions[1].chapters.includes("exterior")) {
            failures.push(`trial ${trial}: ${aggregate.count} active intervals, p95 ${aggregate.p95} ms, ${directions.map(item => item.mode).join(" / ")}`);
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          runs.push({ trial, error: message });
          failures.push(`trial ${trial}: ${message}`);
        } finally {
          await context.close();
          await writeFile(info.outputPath("camera-intervals.json"), JSON.stringify({ name, width, height, browser: browser.version(), runs, failures }, null, 2));
        }
      }
      expect(failures).toEqual([]);
    } finally {
      await browser.close();
    }
  });
}
