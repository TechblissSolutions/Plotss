import { expect, test } from "@playwright/test";
import { LIVE_ENABLED } from "./support/live-db";

test.skip(LIVE_ENABLED, "Demo coverage uses synthetic fixtures.");

for (const width of [1440, 390]) {
  test(`public browsing and seller wizard at ${width}px`, async ({ page, baseURL }) => {
    test.setTimeout(75_000);
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    if (!baseURL) throw new Error("The demo requires a local base URL.");
    const origin = new URL(baseURL).origin;
    await page.context().route("**/*", (route) => new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort());

    await page.goto("/search");
    const listing = page.locator('[id^="search-card-"]:visible h3 a').first();
    await listing.click();
    await expect(page).toHaveURL(/\/listing\//);
    await expect(page.locator("#property-detail-page:visible")).toBeVisible();

    const login = await page.request.post("/api/dev-login", { data: { role: "seller", name: "Phase 0A Demo" } });
    expect(login.ok()).toBeTruthy();
    const context = page.context();
    await page.close();
    const seller = await context.newPage();
    await seller.setViewportSize({ width, height: 900 });
    await seller.emulateMedia({ reducedMotion: "reduce" });
    const hydrationWarnings: string[] = [];
    seller.on("console", (message) => {
      if (message.type() === "error" && /hydrat/i.test(message.text())) hydrationWarnings.push(message.text());
    });
    await seller.goto("/post-listing", { waitUntil: "domcontentloaded" });
    const next = seller.getByRole("button", { name: "Next step" });
    const city = seller.locator("select:visible").filter({ has: seller.locator("option", { hasText: "Select city" }) });
    await expect(async () => {
      if (!(await city.isVisible())) {
        const area = seller.getByPlaceholder("e.g. 3.5");
        const price = seller.getByPlaceholder("e.g. 4.8");
        await area.fill("");
        await area.fill("3.5");
        await price.fill("");
        await price.fill("4.8");
        await next.click();
      }
      await expect(city).toBeVisible({ timeout: 1200 });
    }).toPass({ timeout: 15_000 });
    await city.selectOption({ index: 1 });
    await next.click();
    const documents = seller.getByRole("heading", { name: /\bDocuments$/ });
    const photos = seller.getByRole("heading", { name: /\bPhotos$/ });
    await expect(documents.or(photos).first()).toBeVisible();
    if (await documents.isVisible()) await next.click();
    await expect(photos).toBeVisible();
    await next.click();
    await expect(seller.getByRole("heading", { name: /\bDescription$/ })).toBeVisible();
    await seller.locator("textarea:visible").nth(1).fill("Synthetic test land listing for the isolated demo only.");
    await next.click();
    await seller.getByPlaceholder("10-digit mobile number").fill("9988776655");
    await seller.getByRole("button", { name: "Submit for review", exact: true }).click();
    await expect(seller.getByRole("alert").filter({ hasText: "Listing storage is unavailable" })).toBeVisible();
    await expect(seller.getByRole("heading", { name: "Submitted for review" })).toHaveCount(0);
    await expect(seller.getByPlaceholder("10-digit mobile number")).toHaveValue("9988776655");
    expect(hydrationWarnings).toEqual([]);
    const dashboard = await context.newPage();
    await dashboard.setViewportSize({ width, height: 900 });
    await dashboard.goto("/dashboard/seller", { waitUntil: "domcontentloaded" });
    await expect(dashboard.getByRole("heading", { name: "List your first piece of land" })).toBeVisible();
  });
}
