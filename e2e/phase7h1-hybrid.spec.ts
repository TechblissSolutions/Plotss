import { expect, test } from "@playwright/test";
import { LIVE_ENABLED, restrictLiveBrowser } from "./support/live-db";

const sequence = /\/tour\/bay04-r1-/;
const experimental = /\/tour\/(?:tour-.*\.js|.*texture)/;
test.describe("guarded hybrid", () => {
test.skip(!LIVE_ENABLED || process.env.PLOTSS_PHASE7_BAY04_CAPTURE !== "1", "Requires the guarded Bay 04 production candidate.");

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`hybrid loads deliberately, recovers and moves at ${width}px`, async ({ browser, baseURL }, info) => {
    const context = await browser.newContext({ baseURL, viewport: { width, height }, reducedMotion: "no-preference",
      hasTouch: width < 800, recordVideo: { dir: info.outputPath("walkthrough"), size: { width, height } } });
    await restrictLiveBrowser(context);
    await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
    const page = await context.newPage();
    const requests: string[] = [];
    const errors: string[] = [];
    page.on("request", request => requests.push(request.url()));
    page.on("pageerror", error => errors.push(error.message));
    const tour = page.getByRole("region", { name: "Bay 04 warehouse walkthrough" });
    const canvas = tour.locator("canvas");
    const activate = tour.getByRole("button", { name: "Explore walkthrough" });
    try {
      expect((await page.goto("/"))?.ok()).toBe(true);
      await expect(activate).toBeEnabled();
      await page.screenshot({ path: info.outputPath("opening.png"), animations: "disabled" });
      expect(requests.filter(url => sequence.test(url) || experimental.test(url))).toEqual([]);
      const poster = await tour.locator("picture img").evaluate((image: HTMLImageElement) => new URL(image.currentSrc).pathname);
      expect(requests.filter(url => /\/tour\/exterior(?:-mobile)?\.webp$/.test(url)).map(url => new URL(url).pathname)).toEqual([poster]);
      const resources = await page.request.get("/tour/tour-BI5FjodD.js");
      expect(resources.status()).toBe(404);
      await page.route("**/tour/bay04-r1-*-00.webp", route => route.abort(), { times: 1 });
      await activate.click();
      await expect(tour.getByRole("status")).toContainText("Photo chapters are available");
      await expect(canvas).toHaveCount(0);
      await page.screenshot({ path: info.outputPath("fallback.png") });
      await tour.getByRole("button", { name: "Retry walkthrough" }).click();
      await expect(canvas).toHaveAttribute("data-frame", "0");
      await expect.poll(() => requests.some(url => url.includes(width < 800 ? "bay04-r1-portrait-" : "bay04-r1-wide-"))).toBe(true);

      const checksum = () => canvas.evaluate((node: HTMLCanvasElement) => {
        const data = node.getContext("2d")!.getImageData(node.width >> 2, node.height >> 2, 48, 48).data;
        return data.reduce((total, value, index) => (total + value * (index % 251)) >>> 0, 0);
      });
      const start = await checksum();
      const position = tour.getByRole("slider", { name: "Camera position" });
      await position.focus();
      await position.press("End");
      await expect(canvas).toHaveAttribute("data-frame", "120");
      expect(await checksum()).not.toBe(start);
      await page.screenshot({ path: info.outputPath("aisle.png") });
      await position.press("Home");
      await expect(canvas).toHaveAttribute("data-frame", "0");
      expect(await checksum()).toBe(start);
      if (width > 800) {
        await tour.evaluate(node => {
          const sticky = node.querySelector<HTMLElement>(".bay04-opening")!;
          window.scrollTo(0, window.scrollY + node.getBoundingClientRect().top + (node.clientHeight - sticky.clientHeight) * .45);
        });
        await expect(tour).toHaveAttribute("data-chapter", "entry");
        await expect.poll(async () => Number(await position.inputValue())).toBeGreaterThan(30);
        await page.screenshot({ path: info.outputPath("threshold.png") });
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(canvas).toHaveAttribute("data-frame", "0");
        await expect(position).toHaveValue("0");
      }
      await tour.getByRole("button", { name: "Exit walkthrough" }).click();
      await expect(canvas).toHaveCount(0);
      await expect(page.getByRole("form", { name: "Find a property" })).toBeAttached();
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });
}

test("hybrid respects reduced motion and leaves image chapters usable", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await restrictLiveBrowser(context);
  const page = await context.newPage();
  const requests: string[] = [];
  page.on("request", request => requests.push(request.url()));
  try {
    await page.goto("/");
    const tour = page.getByRole("region", { name: "Bay 04 warehouse walkthrough" });
    await expect(tour.getByRole("status")).toContainText("Photo chapters are available");
    await expect(tour.getByRole("button", { name: "Explore walkthrough" })).toBeDisabled();
    await tour.getByRole("button", { name: "Along the aisle" }).click();
    await expect(tour).toHaveAttribute("data-chapter", "aisle");
    expect(requests.filter(url => sequence.test(url) || experimental.test(url))).toEqual([]);
    await expect(tour.locator("canvas")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("hybrid public sections reflow without clipping content", async ({ browser, baseURL }, info) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 768, height: 1024 }, reducedMotion: "reduce" });
  await restrictLiveBrowser(context);
  await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
  const page = await context.newPage();
  try {
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 768, 844, 1024, 1440]) {
      await page.setViewportSize({ width, height: width === 844 ? 390 : 900 });
      const overflow = await page.evaluate(() => {
        const viewport = document.documentElement.clientWidth;
        return {
          actual: document.documentElement.scrollWidth,
          nodes: Array.from(document.querySelectorAll("main *")).filter(node => {
            const box = node.getBoundingClientRect();
            return box.width && box.right > viewport + 1 && getComputedStyle(node).position !== "absolute";
          }).slice(0, 12).map(node => ({ tag: node.tagName, classes: node.getAttribute("class"), right: node.getBoundingClientRect().right })),
        };
      });
      expect(overflow.actual, JSON.stringify(overflow.nodes)).toBeLessThanOrEqual(width + 1);
    }
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      const inspection = page.getByRole("region", { name: "Sample site inspection" });
      await inspection.scrollIntoViewIfNeeded();
      await expect(inspection.getByRole("img", { name: /Illustrative warehouse entrance/ })).toBeInViewport();
      await inspection.screenshot({ path: info.outputPath(`inspection-${width}.png`) });
    }
  } finally {
    await context.close();
  }
});
});

test("explicit Bay 04 flag-off keeps the incumbent marketplace and blocks preview media", async ({ page }) => {
  test.skip(!LIVE_ENABLED || process.env.PLOTSS_PHASE7_BAY04 !== "0", "Requires the guarded flag-off candidate.");
  await restrictLiveBrowser(page.context());
  expect((await page.goto("/"))?.ok()).toBe(true);
  await expect(page.locator(".bay04-tour")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const asset of ["bay04-r1-wide-00.webp", "tour-BI5FjodD.js", "exterior.webp"]) {
    expect((await page.request.get(`/tour/${asset}`)).status()).toBe(404);
  }
  expect((await page.goto("/search"))?.ok()).toBe(true);
});
