import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { LIVE_ENABLED, phase, restrictLiveBrowser } from "./support/live-db";

const faultState = process.env.PLOTSS_PHASE31_FAULT_STATE;
test.skip(!LIVE_ENABLED || phase !== "phase3" || !faultState, "Requires the guarded Phase 4 recovery launcher.");
test.setTimeout(85_000);

test("a failed editorial read cannot take down real marketplace discovery", async ({ context, page }) => {
  if (faultState !== resolve(".supabase-local", "phase3", "phase31-catalogue-fault.txt")) {
    throw new Error("Unexpected guarded recovery fixture path.");
  }
  await restrictLiveBrowser(context);
  await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
  try {
    await writeFile(faultState, "editorial");
    expect((await page.goto("/", { waitUntil: "domcontentloaded" }))?.ok()).toBe(true);
    const form = page.getByRole("form", { name: "Find a property" });
    await expect(form).toBeVisible();
    await form.getByRole("combobox", { name: "Property type" }).selectOption("Warehousing");
    await form.getByRole("combobox", { name: "Transaction" }).selectOption("rent");
    await form.getByRole("combobox", { name: "Location" }).selectOption("Ghaziabad");
    const discovery = (url: URL) => url.pathname === "/search" && url.searchParams.get("city") === "Ghaziabad" &&
      url.searchParams.get("type") === "rent" && url.searchParams.get("category") === "Warehousing";
    await Promise.all([
      page.waitForRequest((request) => discovery(new URL(request.url())), { timeout: 15_000 }),
      form.getByRole("button", { name: "Search listings", exact: true }).click(),
    ]);
    await expect(page).toHaveURL(discovery, { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Warehouses", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "No matching parcels for current filters" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Page failed to load", exact: true })).toHaveCount(0);
    await page.goto("/blog", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Page failed to load", exact: true })).toBeVisible();
  } finally {
    await writeFile(faultState, "healthy");
  }
  await page.goto("/blog", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "PLOTSS Market Insights", exact: true })).toBeVisible();
});

test("an essential marketplace error recovers when the user retries", async ({ context, page }) => {
  if (faultState !== resolve(".supabase-local", "phase3", "phase31-catalogue-fault.txt")) {
    throw new Error("Unexpected guarded recovery fixture path.");
  }
  await restrictLiveBrowser(context);
  const boundary = page.getByRole("heading", { name: "Page failed to load", exact: true });
  try {
    await writeFile(faultState, "fail");
    await page.goto("/search?city=Noida&type=rent&filtered=1");
    await expect(boundary).toBeVisible();
    await writeFile(faultState, "healthy");
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(page.getByRole("heading", { name: "No matching parcels for current filters" })).toBeVisible({ timeout: 15_000 });
    await expect(boundary).toHaveCount(0);
    await page.reload();
    await expect(boundary).toHaveCount(0);
  } finally {
    await writeFile(faultState, "healthy");
  }
});

test("the guarded production build rejects both local-development sign-in routes", async ({ request }) => {
  test.skip(process.env.PLOTSS_LOCAL_BROWSER_BUILD !== "1", "Production verification only.");
  expect((await request.get("/dev-login")).status()).toBe(404);
  expect((await request.post("/api/dev-login", { data: { role: "seller" } })).status()).toBe(404);
});
