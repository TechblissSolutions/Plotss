import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { agencyService, createTeam, localAgencyAccount, userApi, warehouseEnquiry } from "./support/agency";
import { LIVE_ENABLED, restrictLiveBrowser, signInLiveBrowser } from "./support/live-db";

const tier = process.env.PLOTSS_PHASE7_BAY04_PROFILE;
const pairedBay04 = process.env.PLOTSS_PHASE7_BAY04_MATCHED_REFERENCE === "1";
test.skip(!LIVE_ENABLED || !["before", "after"].includes(tier ?? ""), "Requires the guarded Bay 04 profiling command.");

type Metrics = { lcp: number; cls: number; tasks: number[] };
const checkpoint = ".supabase-local/phase3/bay04-profile-fixtures.json";

async function fixture() {
  if (existsSync(checkpoint)) return JSON.parse(readFileSync(checkpoint, "utf8")) as { slug: string; buyer: string };
  const [owner, buyer, admin] = await Promise.all([
    localAgencyAccount("Bay 04 performance seller"), localAgencyAccount("Bay 04 performance buyer"),
    localAgencyAccount("Bay 04 performance coordinator"),
  ]);
  const service = agencyService();
  expect((await service.from("profiles").update({ role: "admin" }).eq("id", admin.id)).error).toBeNull();
  const agency = await createTeam("Bay 04 performance agency", owner.id, await userApi(admin.email));
  const enquiry = await warehouseEnquiry(owner.id, buyer.id, agency, "Synthetic performance fixture", buyer.email);
  const row = await service.from("properties").select("slug").eq("id", enquiry.listing).single();
  expect(row.error).toBeNull();
  const result = { slug: row.data!.slug, buyer: buyer.email };
  writeFileSync(checkpoint, JSON.stringify(result), { flag: "wx" });
  return result;
}

test("measure five cold samples per surface and viewport on the same owned fixture", async ({ browser, baseURL }, info) => {
  test.setTimeout(240_000);
  const data = await fixture();
  const inventory = await agencyService().from("properties").select("id", { head: true, count: "exact" }).eq("status", "live");
  expect(inventory.error).toBeNull();
  const result = { tier, pairedBay04, browser: browser.version(), liveInventory: inventory.count, profiles: [] as unknown[] };
  for (const viewport of [{ width: 390, height: 844 }, { width: 1366, height: 768 }]) {
    for (const [name, route] of [
      ["home", "/"], ["results", "/search?city=Ghaziabad&filtered=1"],
      ["listing", `/listing/${data.slug}`], ["buyer", "/dashboard/buyer"],
    ]) {
      const runs = [];
      for (let index = 0; index < 5; index++) {
        const context = await browser.newContext({ baseURL, viewport, reducedMotion: "reduce" });
        await restrictLiveBrowser(context);
        await context.route("**/*", route => route.fallback());
        await context.addInitScript(() => {
          localStorage.setItem("plotss_consent", "denied");
          const metrics: Metrics = { lcp: 0, cls: 0, tasks: [] };
          Object.defineProperty(window, "bay04Metrics", { value: metrics });
          const watch = (type: string, event: (item: PerformanceEntry) => void) => {
            if (PerformanceObserver.supportedEntryTypes.includes(type)) {
              new PerformanceObserver(list => list.getEntries().forEach(event)).observe({ type, buffered: true });
            }
          };
          watch("largest-contentful-paint", item => { metrics.lcp = item.startTime; });
          watch("layout-shift", item => {
            const shift = item as PerformanceEntry & { hadRecentInput: boolean; value: number };
            if (!shift.hadRecentInput) metrics.cls += shift.value;
          });
          watch("longtask", item => metrics.tasks.push(item.duration));
        });
        const page = await context.newPage();
        try {
          if (name === "buyer") await signInLiveBrowser(page, data.buyer);
          const response = await page.goto(route, { waitUntil: "domcontentloaded" });
          expect(response?.ok()).toBe(true);
          if (tier === "before" && !pairedBay04) await expect(page.locator(".bay04-tour")).toHaveCount(0);
          const bayHome = name === "home" && (tier === "after" || pairedBay04);
          if (bayHome && pairedBay04) await expect(page.locator(".bay04-tour")).toHaveAttribute("data-mode", "poster");
          const firstAction = bayHome
            ? page.getByRole("link", { name: "Explore properties", exact: true })
            : name === "home" ? page.getByRole("button", { name: "Search listings", exact: true })
            : page.getByRole("heading", { level: 1 }).first();
          await expect(firstAction).toBeVisible();
          const usable = await page.evaluate(() => performance.now());
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(460);
          const sample = await page.evaluate(usable => {
            const metrics = (window as unknown as { bay04Metrics: Metrics }).bay04Metrics;
            const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
            const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
            const js = resources.filter(entry => /\.js(?:\?|$)/.test(entry.name)).reduce((total, entry) => total + entry.transferSize, 0);
            const photos = resources.filter(entry => /\.(webp|avif|png|jpe?g|svg)(?:\?|$)|\/_next\/image/.test(entry.name)).reduce((total, entry) => total + entry.transferSize, 0);
            const scene = resources.filter(entry => /\/tour\/(?:.*\.js|(?:floor|metal|wall|qwantani)[^/]*)$/.test(entry.name)).map(entry => new URL(entry.name).pathname);
            return { ...metrics, usableMs: Math.round(usable), htmlBytes: nav.transferSize, jsBytes: js, imageBytes: photos,
              requests: resources.length, scene, heapBytes: (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null };
          }, usable);
          let searchActionMs: number | null = null;
          if (name === "home") {
            const submit = page.getByRole("button", { name: "Search listings", exact: true });
            await submit.scrollIntoViewIfNeeded();
            const begin = performance.now();
            await submit.click();
            await page.waitForURL(url => url.pathname === "/search");
            await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
            searchActionMs = Math.round(performance.now() - begin);
          }
          runs.push({ ...sample, searchActionMs });
        } finally { await context.close(); }
      }
      result.profiles.push({ viewport, name, runs });
    }
  }
  writeFileSync(info.outputPath(`bay04-${tier}.json`), JSON.stringify(result, null, 2));
});

test("capture the profiled owner, broker, Studio and admin workspaces", async ({ browser, baseURL }, info) => {
  const studioCheckpoint = ".supabase-local/phase3/studio-browser-checkpoint.json";
  test.skip(!existsSync(studioCheckpoint), "Studio requires the existing scoped synthetic project checkpoint.");
  test.setTimeout(90_000);
  const service = agencyService();
  async function fixtureEmail(name: string) {
    const row = await service.from("profiles").select("id").eq("full_name", name)
      .order("created_at", { ascending: false }).limit(1).single();
    expect(row.error).toBeNull();
    const account = await service.auth.admin.getUserById(row.data!.id);
    expect(account.error).toBeNull();
    return account.data.user!.email!;
  }
  const studio = JSON.parse(readFileSync(studioCheckpoint, "utf8")) as { email: string };
  const captures = [
    { email: await fixtureEmail("Bay 04 review owner"), routes: { owner: "/dashboard/seller", broker: "/dashboard/broker/crm" } },
    { email: studio.email, routes: { "studio-client": "/studio/sites" } },
    { email: await fixtureEmail("Bay 04 review coordinator"), routes: { "admin-queue": "/admin/verification" } },
  ];
  for (const { email, routes } of captures) {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 900 }, reducedMotion: "reduce" });
    await restrictLiveBrowser(context);
    const page = await context.newPage();
    try {
      await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
      await signInLiveBrowser(page, email);
      for (const [name, route] of Object.entries(routes)) {
        if (!route) continue;
        expect((await page.goto(route))?.ok()).toBe(true);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        for (const width of [390, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          await page.screenshot({ path: info.outputPath(`${tier}-${name}-${width}.png`) });
        }
      }
    } finally { await context.close(); }
  }
});
