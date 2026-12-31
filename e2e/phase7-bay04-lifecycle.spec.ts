import { chromium, expect, test } from "@playwright/test";
import { LIVE_ENABLED, restrictLiveBrowser } from "./support/live-db";

test.skip(!LIVE_ENABLED || process.env.PLOTSS_PHASE7_BAY04_LIFECYCLE !== "1", "Requires the owned Bay 04 lifecycle tier.");

test("Bay 04 releases WebGL contexts across twenty activations and recovers from context loss", async ({ baseURL, browserName }) => {
  test.skip(browserName !== "chromium", "The Bay 04 lifecycle tier uses Chromium SwiftShader.");
  test.setTimeout(240_000);
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });
  try {
    await restrictLiveBrowser(context);
    await context.addInitScript(() => {
      localStorage.setItem("plotss_consent", "denied");
      const active = new Set<WebGL2RenderingContext>();
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...options: unknown[]) {
        const value = Reflect.apply(getContext, this, [type, ...options]);
        if (this.classList.contains("bay04-canvas") && value instanceof WebGL2RenderingContext) active.add(value);
        return value;
      } as typeof getContext;
      Object.defineProperty(window, "bay04Contexts", { value: active });
    });
    const page = await context.newPage();
    await page.goto("/");
    const tour = page.getByRole("region", { name: "Bay 04 warehouse walkthrough" });
    for (let cycle = 0; cycle < 20; cycle++) {
      await tour.getByRole("button", { name: cycle === 1 ? "Retry 3D" : "View in 3D", exact: true }).click();
      await expect(tour).toHaveAttribute("data-mode", "webgl", { timeout: 15_000 });
      const canvas = tour.locator("canvas");
      await expect(canvas).toHaveCount(1);
      if (cycle === 0) {
        const seek = tour.getByRole("slider", { name: "Camera position" });
        await seek.focus();
        await page.keyboard.press("End");
        await expect(tour).toHaveAttribute("data-chapter", "aisle");
        await page.keyboard.press("Home");
        await expect(tour).toHaveAttribute("data-chapter", "exterior");
        const extension = await canvas.evaluate((element: HTMLCanvasElement) => {
          const capability = element.getContext("webgl2")?.getExtension("WEBGL_lose_context");
          capability?.loseContext();
          return Boolean(capability);
        });
        expect(extension).toBe(true);
        await expect(tour.getByRole("status")).toHaveText("Photo walkthrough active. 3D is unavailable right now.");
      } else if (cycle === 19) {
        await page.locator("#featured-properties").scrollIntoViewIfNeeded();
      } else {
        await tour.getByRole("button", { name: "Use photos", exact: true }).click();
      }
      await expect(canvas).toHaveCount(0);
    }
    await expect.poll(() => page.evaluate(() => {
      const contexts = [...(window as unknown as { bay04Contexts: Set<WebGL2RenderingContext> }).bay04Contexts];
      return { created: contexts.length, disposed: contexts.filter(value => value.isContextLost()).length };
    })).toEqual({ created: 20, disposed: 20 });
  } finally {
    await context.close();
    await browser.close();
  }
});
