import { chromium, expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { LIVE_ENABLED, restrictLiveBrowser, signInLiveBrowser } from "./support/live-db";
import { agencyService, createTeam, localAgencyAccount, userApi, warehouseEnquiry } from "./support/agency";

test.skip(!LIVE_ENABLED || process.env.PLOTSS_PHASE7_BAY04_CAPTURE !== "1", "Requires the owned Bay 04 production candidate.");

test("Bay 04 provides a usable static opening and native marketplace search without JavaScript", async ({ browser, baseURL }, info) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  await restrictLiveBrowser(context);
  const page = await context.newPage();
  try {
    expect((await page.goto("/"))?.ok()).toBe(true);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Find space for/);
    await expect(page.getByRole("link", { name: "Explore properties", exact: true })).toHaveAttribute("href", "/search");
    await expect(page.getByRole("link", { name: "Find my match", exact: true })).toHaveAttribute("href", "/match");
    await expect(page.locator(".bay04-canvas")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("bay04-no-js.png") });
    await page.getByRole("link", { name: "Skip to search" }).click();
    const search = page.getByRole("form", { name: "Find a property" });
    await search.getByLabel("Location").selectOption("Ghaziabad");
    await search.getByLabel("Property type").selectOption("Warehousing");
    await search.getByRole("button", { name: "Search listings" }).click();
    await expect(page).toHaveURL(url => url.pathname === "/search" && url.searchParams.get("city") === "Ghaziabad");
    await expect(page.getByRole("heading", { level: 1, name: "Warehouses" })).toBeVisible();
    await page.goto("/");
    await page.getByText("Search in your own words", { exact: true }).click();
    await page.getByLabel("Describe your search").fill("warehouse in Ghaziabad");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname === "/search" && url.searchParams.get("q") === "warehouse in Ghaziabad");
  } finally {
    await context.close();
  }
});

test("Bay 04 navigation keeps posting and mobile and desktop keyboard recovery available", async ({ browser, baseURL }, info) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await restrictLiveBrowser(context);
  await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
  const page = await context.newPage();
  try {
    await page.goto("/");
    const header = page.getByRole("banner");
    const discover = header.locator("summary").filter({ hasText: "Discover" });
    await discover.focus();
    await page.keyboard.press("Enter");
    await expect(header.getByRole("link", { name: "Industrial Land" })).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(header.getByRole("link", { name: "Find property" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(discover).toBeFocused();
    await expect(header.getByRole("link", { name: "Industrial Land" })).toBeHidden();
    await expect(header.getByRole("link", { name: "Post a listing" })).toHaveAttribute("href", "/post-listing");
    await page.screenshot({ path: info.outputPath("bay04-header-desktop.png") });

    await page.setViewportSize({ width: 390, height: 844 });
    const trigger = header.getByRole("button", { name: "Toggle Navigation Menu" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const drawer = header.getByRole("navigation", { name: "Marketplace menu" });
    await expect(drawer.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    await expect(drawer.getByRole("link", { name: "Warehouses & Logistics" })).toHaveAttribute("href", "/category/warehousing");
    await page.screenshot({ path: info.outputPath("bay04-mobile-menu.png") });
    await page.keyboard.press("Tab");
    await expect(drawer.getByRole("link", { name: "Find property" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(drawer).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    const kinds = page.getByRole("form", { name: "Find a property" }).getByLabel("Property type");
    await expect(kinds.locator("option")).toHaveText(["Any type", "Warehouses", "Industrial land"]);
  } finally {
    await context.close();
  }
});

test("Bay 04 fits five device profiles and short landscape with no scene requests", async ({ browser, baseURL }, info) => {
  test.setTimeout(90_000);
  for (const [width, height] of [[360, 740], [390, 844], [768, 1024], [1366, 768], [1440, 900], [844, 390]]) {
    const context = await browser.newContext({ baseURL, viewport: { width, height }, reducedMotion: "reduce" });
    await restrictLiveBrowser(context);
    await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
    const page = await context.newPage();
    const requests: string[] = [];
    page.on("request", request => requests.push(new URL(request.url()).pathname));
    try {
      await page.goto("/");
      const tour = page.getByRole("region", { name: "Bay 04 warehouse walkthrough" });
      await expect(tour).toHaveAttribute("data-chapter", "exterior");
      await expect(tour.getByRole("link", { name: "Explore properties" })).toBeVisible();
      await expect(tour.getByRole("button", { name: "View in 3D" })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
      expect(requests.filter(path => path.startsWith("/tour/") && !path.startsWith("/tour/studio-") && /\.(js|webp)$/.test(path)))
        .toEqual([width < 820 ? "/tour/exterior-mobile.webp" : "/tour/exterior.webp"]);
      await page.screenshot({ path: info.outputPath(`opening-${width}x${height}.png`) });
    } finally {
      await context.close();
    }
  }
});

test("Bay 04 uses reversible native scroll, keyboard navigation and a failed-module photo fallback", async ({ browser, baseURL }, info) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 1366, height: 768 }, reducedMotion: "no-preference",
    recordVideo: { dir: info.outputPath("walkthrough"), size: { width: 1024, height: 576 } } });
  await restrictLiveBrowser(context);
  await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
  await context.route("**/tour/tour-*.js", route => route.abort());
  const page = await context.newPage();
  try {
    await page.goto("/");
    const tour = page.getByRole("region", { name: "Bay 04 warehouse walkthrough" });
    await expect(tour).toHaveAttribute("data-track", "on");
    const go = (fraction: number) => tour.evaluate((section, fraction) => {
      const opening = section.firstElementChild!;
      window.scrollBy({ top: section.getBoundingClientRect().top + (section.clientHeight - opening.clientHeight) * fraction, behavior: "instant" });
    }, fraction);
    await go(.45);
    await expect(tour).toHaveAttribute("data-chapter", "entry");
    await page.screenshot({ path: info.outputPath("threshold.png") });
    await go(.78);
    await expect(tour).toHaveAttribute("data-chapter", "aisle");
    await page.screenshot({ path: info.outputPath("aisle.png") });
    await expect(tour.getByRole("link", { name: "Explore properties" })).toHaveCount(0);
    await go(0);
    await expect(tour).toHaveAttribute("data-chapter", "exterior");
    await page.screenshot({ path: info.outputPath("reverse.png") });
    await tour.getByRole("button", { name: "View in 3D" }).focus();
    await page.keyboard.press("Enter");
    await expect(tour.getByRole("status")).toHaveText("Photo walkthrough active. 3D is unavailable right now.");
    await expect(tour.locator("canvas")).toHaveCount(0);
    await tour.getByRole("link", { name: "Skip to search" }).click();
    await expect(page).toHaveURL(/#property-search$/);
    await expect(page.getByRole("form", { name: "Find a property" })).toBeInViewport();
    await page.goto("/search");
    await expect(page.locator(".bay04-tour")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("mobile walkthrough, property order and Studio selection remain usable", async ({ browser, baseURL }, info) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, reducedMotion: "no-preference", hasTouch: true,
    recordVideo: { dir: info.outputPath("mobile-search"), size: { width: 390, height: 844 } } });
  await restrictLiveBrowser(context);
  await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
  const page = await context.newPage();
  try {
    await page.goto("/");
    const opening = page.getByRole("region", { name: "Bay 04 warehouse walkthrough" });
    await expect(opening).toHaveAttribute("data-track", "off");
    await opening.getByRole("button", { name: "At the threshold" }).tap();
    await expect(opening).toHaveAttribute("data-chapter", "entry");
    await opening.getByRole("button", { name: "Along the aisle" }).tap();
    await expect(opening).toHaveAttribute("data-chapter", "aisle");
    await opening.getByRole("button", { name: "Loading bay 04" }).tap();
    await expect(opening).toHaveAttribute("data-chapter", "exterior");
    expect(await page.evaluate(() => {
      const [search, inspection, categories, offers] = ["property-search", "site-inspection", "property-types", "featured-properties"]
        .map(id => document.getElementById(id)!);
      return Boolean(search.compareDocumentPosition(inspection) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        Boolean(inspection.compareDocumentPosition(categories) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        Boolean(categories.compareDocumentPosition(offers) & Node.DOCUMENT_POSITION_FOLLOWING);
    })).toBe(true);
    const studio = page.getByRole("region", { name: "Plotss Studio" });
    await studio.getByRole("button", { name: "Villa", exact: true }).tap();
    await expect(studio.getByRole("figure")).toContainText("Villa design study");
    await studio.getByRole("img", { name: "Exterior composition and arrival" }).evaluate(image => (image as HTMLImageElement).decode());
    await expect(studio.getByRole("link", { name: "Discuss a Studio project" })).toHaveAttribute("href", "/contact");
    await page.screenshot({ path: info.outputPath("studio-mobile.png") });
    const search = page.getByRole("form", { name: "Find a property" });
    await search.getByLabel("Location").selectOption("Ghaziabad");
    await search.getByLabel("Property type").selectOption("Warehousing");
    await search.getByRole("button", { name: "Search listings" }).tap();
    await expect(page.getByRole("heading", { name: "Warehouses", exact: true })).toBeVisible();
  } finally { await context.close(); }
});

test("Bay 04 serves exact scene resource types and loads WebGL only on request", async ({ request, baseURL }, info) => {
  test.setTimeout(90_000);
  test.skip(info.project.name !== "chromium", "WebGL lifecycle profile uses Chromium SwiftShader.");
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const context = await browser.newContext({ baseURL, viewport: { width: 1366, height: 768 }, reducedMotion: "no-preference" });
  const page = await context.newPage();
  const requests: string[] = [];
  page.on("request", value => requests.push(new URL(value.url()).pathname));
  try {
    await restrictLiveBrowser(context);
    await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
    const sceneResponse = await request.get("/tour/tour-BI5FjodD.js");
    expect(sceneResponse.headers()["content-type"]).toMatch(/javascript/);
    expect((await sceneResponse.body()).length).toBe(15619);
    expect((await request.get("/tour/do-not-serve.html")).status()).toBe(404);
    await page.goto("/");
    const tour = page.getByRole("region", { name: "Bay 04 warehouse walkthrough" });
    expect(requests.filter(path => /^\/tour\/.*\.js$/.test(path))).toEqual([]);
    await tour.getByRole("button", { name: "View in 3D" }).click();
    await expect(tour).toHaveAttribute("data-mode", "webgl", { timeout: 15_000 });
    expect(requests).toContain("/tour/three.module-erFUsa1Z.js");
    const timing = await tour.evaluate(async element => {
      const intervals: number[] = [];
      const distance = element.clientHeight - element.firstElementChild!.clientHeight;
      const origin = element.getBoundingClientRect().top + scrollY;
      await new Promise<void>(resolve => {
        let start = 0;
        let previous = 0;
        function step(time: number) {
          if (!start) start = time;
          if (previous) intervals.push(time - previous);
          previous = time;
          const fraction = Math.min(.79, (time - start) / 1200);
          window.scrollTo({ top: origin + distance * fraction, behavior: "instant" });
          if (fraction < .79) requestAnimationFrame(step);
          else resolve();
        }
        requestAnimationFrame(step);
      });
      const sorted = intervals.sort((a, b) => a - b);
      return { count: sorted.length, p95: sorted[Math.ceil(sorted.length * .95) - 1], worst: sorted.at(-1), mode: element.getAttribute("data-mode") };
    });
    await writeFile(info.outputPath("bay04-swiftshader.json"), JSON.stringify(timing, null, 2));
    if (timing.mode === "fallback") {
      await expect(tour.getByRole("status")).toHaveText("Photo walkthrough active. 3D is unavailable right now.");
      return;
    }
    const outcome = await tour.locator("canvas").evaluate(el => {
      const extension = (el as HTMLCanvasElement).getContext("webgl2")?.getExtension("WEBGL_lose_context");
      extension?.loseContext();
      return Boolean(extension);
    });
    expect(outcome).toBe(true);
    await expect(tour.getByRole("status")).toHaveText("Photo walkthrough active. 3D is unavailable right now.");
    await expect(tour.locator("canvas")).toHaveCount(0);
  } finally {
    await context.close();
    await browser.close();
  }
});

test("current workspaces use actual account scope, saved requirements and a current review case", async ({ browser, baseURL }, info) => {
  test.setTimeout(150_000);
  const service = agencyService();
  const [buyer, owner, reviewer] = await Promise.all([
    localAgencyAccount("Bay 04 review buyer"), localAgencyAccount("Bay 04 review owner"), localAgencyAccount("Bay 04 review coordinator"),
  ]);
  expect((await service.from("profiles").update({ role: "admin" }).eq("id", reviewer.id)).error).toBeNull();
  expect((await service.from("account_capabilities").update({ can_sell: true }).eq("user_id", owner.id)).error).toBeNull();
  const agency = await createTeam("Bay 04 fixture agency", owner.id, await userApi(reviewer.email));
  const lead = await warehouseEnquiry(owner.id, buyer.id, agency, "Synthetic warehouse visit", buyer.email);
  const buyerApi = await userApi(buyer.email);
  const requirement = await buyerApi.rpc("marketplace_change_match_requirement", {
    target: null, expected: null, operation: "save", title: "Bay 04 north warehouse",
    criteria: { kind: "warehouse", deal: "lease", cities: ["ghaziabad"], localities: [], criteria: {} },
  });
  expect(requirement.error).toBeNull();
  const title = `Synthetic Bay 04 queue ${randomUUID().slice(0, 6)}`;
  const pending = await service.from("properties").insert({ owner_id: owner.id, slug: `bay04-case-${randomUUID()}`, title, status: "pending", listing_type: "sale", area_unit: "sqm", price: 5000000 }).select("id").single();
  expect(pending.error).toBeNull();
  const target = pending.data!.id;

  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const adminContext = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await Promise.all([restrictLiveBrowser(context), restrictLiveBrowser(adminContext)]);
  const page = await context.newPage();
  const adminLogin = await adminContext.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  let reviewVideo: Awaited<ReturnType<typeof browser.newContext>> | undefined;
  async function capture(name: string, targetPage = page) {
    for (const width of [390, 1440]) {
      await targetPage.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      expect(await targetPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
      await targetPage.screenshot({ path: info.outputPath(`${name}-${width}.png`) });
    }
    await targetPage.setViewportSize({ width: 390, height: 844 });
  }
  try {
    await signInLiveBrowser(page, buyer.email);
    await page.goto("/dashboard/buyer");
    await expect(page.getByRole("heading", { name: "Bay 04 north warehouse" })).toBeVisible();
    await capture("buyer");
    const buyerMenu = page.getByRole("button", { name: "Open buyer account menu" });
    await buyerMenu.focus();
    await page.keyboard.press("Enter");
    const buyerDrawer = page.getByRole("dialog", { name: "Buyer account menu" });
    await expect(buyerDrawer.getByRole("button", { name: "Close menu" })).toBeFocused();
    await expect(buyerDrawer.getByRole("link", { name: "Shortlist" })).toBeVisible();
    await expect(buyerDrawer.getByRole("link", { name: "Admin" })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("buyer-menu-390.png") });
    await page.keyboard.press("Escape");
    await expect(buyerDrawer).toBeHidden();
    await expect(buyerMenu).toBeFocused();
    await buyerMenu.click();
    await buyerDrawer.getByRole("link", { name: "Shortlist" }).click();
    await expect(page).toHaveURL(/#saved-h$/);
    await expect(buyerDrawer).toBeHidden();
    await page.getByRole("link", { name: "Review matching offers" }).click();
    await expect(page).toHaveURL(new RegExp(`requirement=${requirement.data}`));
    await expect(page.getByRole("region", { name: "Requirement summary" }).getByRole("heading", { name: "Bay 04 north warehouse" })).toBeVisible();
    await page.goto(`/admin/verification?listing=${target}`);
    await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
    await page.goto("/studio/developer-preview");
    await page.getByRole("combobox", { name: "Building", exact: true }).selectOption("b");
    await page.getByRole("button", { name: "View building", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Building B" })).toBeVisible();
    await expect(page.getByRole("table", { name: "Illustrative units in Building B" }).getByText("B-01")).toBeInViewport();
    await expect(page.getByRole("button", { name: /reserve|hold|publish/i })).toHaveCount(0);
    await capture("developer");

    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(new URL("/", baseURL).href);
    await signInLiveBrowser(page, owner.email);
    await page.goto("/dashboard/seller");
    await expect(page.getByRole("link", { name: "Open availability workspace" })).toBeVisible();
    await capture("owner");
    await page.goto("/dashboard/broker");
    await expect(page.getByRole("link", { name: "Review assignments" })).toBeVisible();
    await expect(page.getByText("Responsible: Unassigned (owner queue)")).toBeVisible();
    await capture("agency");
    await page.goto("/dashboard/broker/crm");
    await expect(page.getByRole("heading", { name: "Follow-ups due" })).toBeVisible();
    await expect(page.locator(`#lead-${lead.id}`)).toContainText("Observed visit requested");
    await capture("broker");

    await signInLiveBrowser(adminLogin, reviewer.email);
    reviewVideo = await browser.newContext({ baseURL, storageState: await adminContext.storageState(),
      viewport: { width: 390, height: 844 }, reducedMotion: "reduce",
      recordVideo: { dir: info.outputPath("admin-review"), size: { width: 600, height: 480 } } });
    await restrictLiveBrowser(reviewVideo);
    const adminPage = await reviewVideo.newPage();
    adminPage.on("pageerror", error => pageErrors.push(error.message));
    await adminPage.goto("/admin");
    await expect(adminPage.getByRole("heading", { name: "Verification Center" })).toBeVisible();
    await capture("admin-queue", adminPage);
    await adminPage.getByRole("button", { name: "Open super admin menu" }).click();
    const adminDrawer = adminPage.getByRole("dialog", { name: "Super Admin menu" });
    await expect(adminDrawer.getByRole("navigation", { name: "Admin navigation" })).toBeVisible();
    await expect(adminDrawer.getByText(/preview as/i)).toHaveCount(0);
    await adminPage.screenshot({ path: info.outputPath("admin-menu-390.png") });
    await adminDrawer.getByRole("button", { name: "Close menu" }).click();
    await expect(adminDrawer).toBeHidden();
    await adminPage.getByRole("link", { name: new RegExp(title) }).click();
    await expect(adminPage.getByRole("heading", { name: title })).toBeVisible();
    await expect(adminPage.locator(".bay04-workspace-location").getByText("Verification Center", { exact: true })).toBeVisible();
    await expect(adminPage.getByRole("link", { name: "Back to pending queue" })).toBeVisible();
    await capture("admin-case", adminPage);
    await adminPage.getByText(/Publish listing…/).click();
    const changed = await service.from("properties").update({ price: 5100000 }).eq("id", target);
    expect(changed.error).toBeNull();
    await adminPage.getByRole("button", { name: /publish now/ }).click();
    await expect(adminPage.getByRole("alert").filter({ hasText: "The listing changed" })).toBeVisible();
    expect((await service.from("properties").select("status").eq("id", target).single()).data?.status).toBe("pending");
    await adminPage.getByText(/Publish listing…/).click();
    await adminPage.getByRole("button", { name: /publish now/ }).click();
    await expect.poll(async () => (await service.from("properties").select("status").eq("id", target).single()).data?.status).toBe("live");
    expect(pageErrors).toEqual([]);
  } finally { await Promise.all([context.close(), adminContext.close(), reviewVideo?.close()]); }
});

test("public comparison retains three approved offers across refresh and respects removal", async ({ browser, baseURL }, info) => {
  test.setTimeout(100_000);
  const service = agencyService();
  const owner = await localAgencyAccount("Bay 04 comparison owner");
  const [{ data: kind }, { data: city }] = await Promise.all([
    service.from("categories").select("id").eq("slug", "warehousing").single(),
    service.from("cities").select("id").eq("slug", "ghaziabad").single(),
  ]);
  const reference = `Bay comparison ${randomUUID().slice(0, 6)}`;
  const records = Array.from({ length: 4 }, (_, index) => ({ owner_id: owner.id, city_id: city?.id, category_id: kind?.id,
    slug: `bay04-compare-${randomUUID()}`, title: `${reference} ${index + 1}`, zone_type: reference, status: "live", listing_type: "rent", area_unit: "sqft", area_value: 15000,
    price: 26, asking_basis: "per_sqft", billing_period: "month", chargeable_area_sqft: 15000 }));
  expect((await service.from("properties").insert(records)).error).toBeNull();
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await restrictLiveBrowser(context);
  await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  try {
    await page.goto(`/search?${new URLSearchParams({ zone: reference, type: "rent", filtered: "1" })}`);
    const options = page.getByRole("button", { name: "Compare", exact: true });
    await expect(options).toHaveCount(4);
    for (let index = 0; index < 3; index++) await options.nth(index).click();
    await expect(options.nth(3)).toBeDisabled();
    await expect(page.getByText("Three listings selected. Remove one to compare another.")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Compare Now (3)", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Compare Now (3)", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Compare listings" });
    await expect(dialog.getByRole("rowheader", { name: "Warehouse details" })).toBeVisible();
    await page.screenshot({ path: info.outputPath("compare-three-390.png") });
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /Remove .* from comparison/ }).first().click();
    await expect(page.getByRole("button", { name: "Compare Now (2)", exact: true })).toBeVisible();
    await expect(options.nth(3)).toBeEnabled();
  } finally { await context.close(); }
});
