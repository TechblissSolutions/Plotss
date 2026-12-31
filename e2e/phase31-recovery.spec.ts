import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { agencyService, localAgencyAccount } from "./support/agency";
import { LIVE_ENABLED, phase, restrictLiveBrowser } from "./support/live-db";

const faultState = process.env.PLOTSS_PHASE31_FAULT_STATE;
test.skip(!LIVE_ENABLED || phase !== "phase3" || !faultState, "Requires the guarded Phase 3.1 synthetic recovery launcher.");

test("the home search form submits its filters without React handlers", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  try {
    await restrictLiveBrowser(context);
    await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
    const page = await context.newPage();
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const search = page.getByRole("form", { name: "Find a property" });
    await expect(search).toBeVisible();
    // Clone the real rendered form to remove its React handlers while preserving its native submission.
    await search.evaluate((form) => form.replaceWith(form.cloneNode(true)));
    await search.getByRole("combobox", { name: "Property type" }).selectOption("Warehousing");
    await search.getByRole("combobox", { name: "Transaction" }).selectOption("rent");
    await search.getByRole("combobox", { name: "Location" }).selectOption("Ghaziabad");
    await search.getByRole("button", { name: "Search listings" }).click();
    await expect(page).toHaveURL((url) => url.pathname === "/search" && url.searchParams.get("category") === "Warehousing" &&
      url.searchParams.get("type") === "rent" && url.searchParams.get("city") === "Ghaziabad");
    await expect(page.getByRole("heading", { name: "Warehouses", exact: true })).toBeVisible();
  } finally {
    await context.close();
  }
});

test("a failed server read can be retried and the home link still works", async ({ page, context }, testInfo) => {
  if (faultState !== resolve(".supabase-local", "phase3", "phase31-catalogue-fault.txt")) {
    throw new Error("Unexpected guarded recovery fixture path.");
  }
  await restrictLiveBrowser(context);
  await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
  await page.setViewportSize({ width: 954, height: 705 });
  await mkdir(testInfo.outputDir, { recursive: true });
  const failed = page.getByRole("heading", { name: "Page failed to load", exact: true });
  const results = page.getByRole("heading", { name: "Find property", exact: true });
  const route = "/search?" + new URLSearchParams({
    city: "Noida", type: "rent", filtered: "1", zone: `Empty recovery zone ${randomUUID()}`,
  });

  try {
    await writeFile(faultState, "fail");
    const response = await page.goto(route, { waitUntil: "domcontentloaded" });
    await expect(failed).toBeVisible();
    await expect(page.getByText(/^Ref: \d+$/)).toBeVisible();
    console.log(`Synthetic search failure HTTP ${response?.status()}, ${await page.getByText(/^Ref: \d+$/).textContent()}`);
    await page.screenshot({ path: testInfo.outputPath("failure-954.jpg"), type: "jpeg", quality: 86 });

    await writeFile(faultState, "healthy");
    const refresh = page.waitForRequest((request) => new URL(request.url()).pathname === "/search" &&
      request.method() === "GET" && request.headers()["rsc"] === "1", { timeout: 8_000 });
    await Promise.all([refresh, page.getByRole("button", { name: "Try again", exact: true }).click()]);
    await expect(results).toBeVisible();
    await expect(page.getByRole("heading", { name: "No matching parcels for current filters" })).toBeVisible();
    await expect(failed).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("recovered-954.jpg"), type: "jpeg", quality: 86 });

    await writeFile(faultState, "fail");
    await page.goto("/search?city=New+Delhi&type=rent&filtered=1", { waitUntil: "domcontentloaded" });
    await expect(failed).toBeVisible();
    await page.getByRole("link", { name: "Back to homepage", exact: true }).click();
    await expect(page.getByRole("form", { name: "Find a property", exact: true })).toBeVisible();
  } finally {
    await writeFile(faultState, "healthy");
  }
});

test("the signed-out login is usable at desktop and mobile widths", async ({ page, context }, testInfo) => {
  await restrictLiveBrowser(context);
  await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
  await mkdir(testInfo.outputDir, { recursive: true });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 880 : 1080 });
    expect((await page.goto("/login"))?.ok()).toBe(true);
    await expect(page.getByPlaceholder("your@email.com", { exact: true })).toBeEditable();
    await expect(page.getByRole("button", { name: "Login", exact: true })).toBeEnabled();
    await expect(page.getByRole("heading", { name: "Page failed to load", exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 2);
    await page.screenshot({ path: testInfo.outputPath(`login-${width}.jpg`), type: "jpeg", quality: 86 });
  }
});

test("unavailable homepage counts keep search usable", async ({ page, context }) => {
  if (faultState !== resolve(".supabase-local", "phase3", "phase31-catalogue-fault.txt")) {
    throw new Error("Unexpected guarded recovery fixture path.");
  }
  await restrictLiveBrowser(context);
  const service = agencyService();
  const category = await service.from('categories').select('id').eq('slug', 'warehousing').single();
  if (category.error || !category.data) throw new Error('The owned warehouse category is missing.');
  const owner = await localAgencyAccount('Homepage recovery listing owner');
  const slug = `phase31-catalogue-${randomUUID()}`;
  const title = 'Warehouse available during count recovery';
  try {
    const listing = await service.from('properties').insert({ owner_id: owner.id, category_id: category.data.id,
      title, slug, status: 'live', listing_type: 'sale', price: 10_000_000, area_value: 4000, area_unit: 'sqft' });
    expect(listing.error).toBeNull();
    await writeFile(faultState, "counts");
    expect((await page.goto("/"))?.ok()).toBe(true);
    await expect(page.getByRole("status").filter({ hasText: "Some listing counts are temporarily unavailable." })).toBeVisible();
    await expect(page.getByRole("link", { name: "View all listings", exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: title, exact: true })).toHaveAttribute('href', `/listing/${slug}`);
    await expect(page.getByRole("form", { name: "Find a property" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Page failed to load", exact: true })).toHaveCount(0);
  } finally {
    await writeFile(faultState, "healthy");
    expect((await service.from('properties').delete().eq('owner_id', owner.id).eq('slug', slug)).error).toBeNull();
    expect((await service.auth.admin.deleteUser(owner.id)).error).toBeNull();
  }
});
