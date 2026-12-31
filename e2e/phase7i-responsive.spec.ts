import { expect, firefox, test, webkit } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { LIVE_ENABLED, restrictLiveBrowser, signInLiveBrowser } from "./support/live-db";
import { localAgencyAccount, userApi } from "./support/agency";

const enabled = process.env.PLOTSS_PHASE7I_BROWSER === "1";
test.skip(!LIVE_ENABLED || !enabled, "Requires the guarded Phase 7I release candidate.");
const viewports = [[320, 700], [360, 740], [390, 844], [430, 932], [768, 1024], [844, 390], [1024, 768], [1280, 800], [1440, 900]];
type InstrumentedWindow = Window & { plotssScriptFailures: string[] };

function teardownDiagnostic(message: string, origin: string) {
  const match = /^(?:Fetch API cannot load )?(https?:\/\/[^ ]+|\/[^ ]+) due to access control checks\.?$/.exec(message);
  if (!match) return null;
  const value = match[1].startsWith("/") ? `http://${match[1].slice(1)}` : match[1];
  if (!URL.canParse(value)) return null;
  const target = new URL(value);
  return target.origin === origin && target.searchParams.has("_rsc") ? target.pathname : null;
}

for (const engine of ["chromium", "firefox", "webkit"] as const) {
  test(`Phase 7I responsive public workflows on ${engine}`, async ({ browser, baseURL }, info) => {
    test.setTimeout(160_000);
    const driver = engine === "webkit" ? await webkit.launch() : engine === "firefox" ? await firefox.launch() : browser;
    const context = await driver.newContext({ baseURL, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    await restrictLiveBrowser(context);
    await context.addInitScript(() => {
      localStorage.setItem("plotss_consent", "denied");
      const scripted: string[] = [];
      (window as unknown as InstrumentedWindow).plotssScriptFailures = scripted;
      window.addEventListener("error", event => { if (event.error) scripted.push(event.message); });
      window.addEventListener("unhandledrejection", event => {
        scripted.push(event.reason instanceof Error ? event.reason.message : "Unhandled application promise.");
      });
    });
    const page = await context.newPage();
    const errors: string[] = [];
    const browserDiagnostics: string[] = [];
    const origin = new URL(baseURL!).origin;
    page.on("pageerror", error => {
      // WebKit reports aborted same-origin prefetched RSC requests during document replacement as page errors.
      const teardown = engine === "webkit" ? teardownDiagnostic(error.message, origin) : null;
      if (teardown) browserDiagnostics.push(teardown);
      else errors.push(error.message);
    });
    const assertScript = async () => expect(await page.evaluate(() => (window as unknown as InstrumentedWindow).plotssScriptFailures)).toEqual([]);
    const samples = [];
    try {
      for (const [width, height] of viewports) {
        await page.setViewportSize({ width, height });
        for (const path of ["/", "/search?filtered=1", "/match"]) {
          expect((await page.goto(path))?.ok(), `${path} at ${width} × ${height}`).toBe(true);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          await page.waitForLoadState("networkidle");
          const dimensions = await page.evaluate(() => ({
            viewport: document.documentElement.clientWidth,
            document: document.documentElement.scrollWidth,
          }));
          expect(dimensions.document - dimensions.viewport, `${path} at ${width}px`).toBeLessThanOrEqual(1);
          await assertScript();
          samples.push({ path, width, height, ...dimensions });
          if (width === 390 || width === 1440) {
            await page.screenshot({ path: info.outputPath(`${path.split("?")[0].replace("/", "") || "home"}-${width}.png`), animations: "disabled" });
          }
        }
      }
      const zoom = await driver.newContext({ baseURL, viewport: { width: 720, height: 450 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
      await restrictLiveBrowser(zoom);
      try {
        const zoomPage = await zoom.newPage();
        for (const path of ["/", "/search?filtered=1", "/match"]) {
          expect((await zoomPage.goto(path))?.ok()).toBe(true);
          await expect(zoomPage.getByRole("heading", { level: 1 })).toBeVisible();
          await zoomPage.waitForLoadState("networkidle");
          expect(await zoomPage.evaluate(() => ({
            width: window.innerWidth,
            ratio: window.devicePixelRatio,
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          }))).toEqual({ width: 720, ratio: 2, overflow: 0 });
        }
      } finally {
        await zoom.close();
      }
      if (engine === "chromium") {
        await page.goto("/search?filtered=1");
        await page.waitForLoadState("networkidle");
        await page.evaluate(() => { document.documentElement.style.zoom = "2"; });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      const trigger = page.getByRole("button", { name: "Toggle Navigation Menu" });
      await trigger.focus();
      await trigger.press("Enter");
      const menu = page.getByRole("navigation", { name: "Marketplace menu" });
      await expect(menu).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await expect(trigger).toBeFocused();
      const tour = page.getByRole("region", { name: "Bay 04 warehouse walkthrough" });
      await expect(tour.getByRole("button", { name: "Explore walkthrough" })).toBeDisabled();
      expect(await page.evaluate(async () => {
        await document.fonts.ready;
        return [...document.fonts].some(font => font.family.includes("Bay Fraunces") && font.status === "loaded");
      })).toBe(true);
      await assertScript();

      await page.getByRole("link", { name: "Skip to search" }).click();
      const search = page.getByRole("form", { name: "Find a property" });
      await search.getByLabel("Location").selectOption("Ghaziabad");
      await search.getByLabel("Property type").selectOption("Warehousing");
      await search.getByRole("button", { name: "Search listings" }).click();
      await expect(page).toHaveURL(url => url.pathname === "/search" && url.searchParams.get("city") === "Ghaziabad");
      await expect(page.getByRole("heading", { level: 1, name: "Warehouses" })).toBeVisible();
      await page.waitForLoadState("networkidle");
      await assertScript();
      await page.goto("/");
      const post = page.getByRole("banner").getByRole("link", { name: "Post a listing", exact: true }).first();
      await post.click();
      await expect(page).toHaveURL(url => url.pathname === "/post-listing");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForLoadState("networkidle");
      await assertScript();
      expect(errors).toEqual([]);
      await writeFile(info.outputPath(`${engine}-viewport-matrix.json`), JSON.stringify({ engine, browser: driver.version(), samples, browserDiagnostics }, null, 2));
    } finally {
      await context.close();
      if (engine !== "chromium") await driver.close();
    }
  });
}

test("Phase 7I ranked shortlist saves across tabs and stays private on account switch", async ({ browser, baseURL }) => {
  test.setTimeout(90_000);
  const [buyer, other] = await Promise.all([localAgencyAccount("Bay 04 shortlist buyer"), localAgencyAccount("Bay 04 other buyer")]);
  const buyerApi = await userApi(buyer.email);
  const otherApi = await userApi(other.email);
  const created = await buyerApi.rpc("marketplace_change_match_requirement", {
    target: null, expected: null, operation: "save", title: "Bay 04 local warehouse shortlist",
    criteria: { kind: "warehouse", deal: "lease", cities: ["ghaziabad"], localities: [], criteria: {} },
  });
  expect(created.error).toBeNull();
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await restrictLiveBrowser(context);
  const page = await context.newPage();
  try {
    await signInLiveBrowser(page, buyer.email);
    await page.goto("/dashboard/buyer");
    const shortlist = page.getByRole("region", { name: "Ranked shortlist" });
    const first = shortlist.getByRole("listitem").first();
    const href = await first.getByRole("link").getAttribute("href");
    expect(href).toMatch(/^\/listing\//);
    await first.getByRole("button", { name: "Save", exact: true }).click();
    await expect(first.getByRole("button", { name: "Saved", exact: true })).toHaveAttribute("aria-pressed", "true");
    const saved = await buyerApi.from("saved_listings").select("property_id").eq("user_id", buyer.id);
    expect(saved.error).toBeNull();
    expect(saved.data).toHaveLength(1);

    const nextTab = await context.newPage();
    await nextTab.goto("/dashboard/buyer");
    const matching = nextTab.getByRole("region", { name: "Ranked shortlist" }).getByRole("listitem").filter({
      has: nextTab.locator(`a[href="${href}"]`),
    });
    await expect(matching.getByRole("button", { name: "Saved", exact: true })).toHaveAttribute("aria-pressed", "true");
    await nextTab.close();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(new URL("/", baseURL).href);
    await signInLiveBrowser(page, other.email);
    await page.goto("/dashboard/buyer");
    await expect(page.getByRole("heading", { name: "Bay 04 local warehouse shortlist" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Saved listings" }).locator(`a[href="${href}"]`)).toHaveCount(0);
    const denied = await otherApi.from("saved_listings").select("property_id").eq("user_id", buyer.id);
    expect(denied.error).toBeNull();
    expect(denied.data).toEqual([]);
  } finally {
    await context.close();
  }
});

test("Phase 7I touch rotation preserves the displayed camera position", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "no-preference" });
  await restrictLiveBrowser(context);
  await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
  const page = await context.newPage();
  try {
    await page.goto("/");
    const tour = page.getByRole("region", { name: "Bay 04 warehouse walkthrough" });
    await tour.getByRole("button", { name: "Explore walkthrough" }).tap();
    const canvas = tour.locator("canvas");
    await expect(canvas).toHaveAttribute("data-frame", "0");
    await expect.poll(() => canvas.evaluate((node: HTMLCanvasElement) => node.width)).toBe(384);
    await tour.getByRole("button", { name: "At the threshold" }).tap();
    await expect(canvas).toHaveAttribute("data-frame", "53");
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(() => canvas.evaluate((node: HTMLCanvasElement) => node.width)).toBe(768);
    await expect(canvas).toHaveAttribute("data-frame", "53");
    await expect(tour.getByRole("slider", { name: "Camera position" })).toHaveValue("53");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(845);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(canvas).toHaveCount(0);
    await expect(tour.getByRole("status")).toContainText("Photo chapters are available");
  } finally {
    await context.close();
  }
});
