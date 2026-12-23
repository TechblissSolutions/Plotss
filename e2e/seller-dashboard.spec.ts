import { test, expect } from '@playwright/test';
import path from 'node:path';
import { LIVE_ENABLED } from './support/live-db';

test.use({ storageState: path.join(__dirname, '.auth', 'seller.json') });

test.describe('seller dashboard — structure (demo mode)', () => {
  test.skip(LIVE_ENABLED, 'Demo account fixture.');
  test('shows the empty state when there are no listings yet', async ({ page }) => {
    // getListingsByOwner() returns [] whenever isDbReady() is false (see lib/db/dashboards.ts), which is
    // always true in demo mode, so this is the real, correct empty state — not a placeholder we chose.
    await page.goto('/dashboard/seller');
    await expect(page.getByRole('heading', { name: 'List your first piece of land' })).toBeVisible();
    // Header also has a "Post a Listing" nav button (different case, but Playwright's default name
    // matching is case-insensitive) — scope to <main> to get SellerDashboard's own CTA specifically.
    await expect(page.getByRole('main').getByRole('link', { name: 'Post a listing' })).toHaveAttribute('href', '/post-listing');
  });

  test('the post-listing wizard keeps the completed form when storage is unavailable', async ({ page, baseURL }) => {
    if (!baseURL) throw new Error('The demo fixture requires a local app.');
    const origin = new URL(baseURL).origin;
    await page.context().route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto('/post-listing', { waitUntil: 'domcontentloaded' });
    const next = page.getByRole('button', { name: 'Next step', exact: true }).filter({ visible: true });
    await expect(next).toBeEnabled();

    // Step 1: Property details
    await page.getByPlaceholder('e.g. 3.5').filter({ visible: true }).fill('3.5');
    await page.getByPlaceholder('e.g. 4.8').filter({ visible: true }).fill('4.8');
    await next.click();

    // Step 2: Location — pick whatever city is first in the (launch-cities) list.
    const citySelect = page.locator('select:visible').filter({ has: page.locator('option', { hasText: 'Select city' }) });
    await citySelect.selectOption({ index: 1 });
    await next.click();

    // Step 3 (Photos step — Documents is skipped by default since features.collectDocuments is off):
    // no photo is required, so Next proceeds straight through.
    await next.click();

    // Step 4: Description — must be at least 30 characters (see stepValid in PostPropertyScreen.tsx).
    // The "Listing description" and "Your notes" textareas are label siblings, not label-wrapped, so
    // getByLabel doesn't resolve them — the description box is the second (right-hand column) textarea.
    await page.locator('textarea:visible').nth(1).fill('A well-located plot, road-facing, ready for immediate possession.');
    await next.click();

    // Step 5: Preview & contact
    await page.getByPlaceholder('10-digit mobile number').filter({ visible: true }).fill('9988776655');
    await page.getByRole('button', { name: 'Submit for review' }).click();

    await expect(page.getByRole('alert').filter({ hasText: 'Listing storage is unavailable' })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('heading', { name: 'Submitted for review' })).toHaveCount(0);
    await expect(page.getByPlaceholder('10-digit mobile number')).toHaveValue('9988776655');
  });
});

test.describe('seller dashboard — real listing lifecycle (live tier)', () => {
  test.skip(!LIVE_ENABLED, 'Requires a real Supabase project — run with E2E_RUN_LIVE=true (see e2e/README.md).');
  test.use({ storageState: path.join(__dirname, '.auth', 'live-seller.json') });

  test('a submitted listing appears in "My listings" as pending, and can be edited', async ({ page }) => {
    await page.goto('/dashboard/seller');
    const card = page.getByRole('article').filter({ hasText: 'e2e-plotss-test seller-pending plot' });
    await expect(card).toBeVisible();
    await expect(card.getByText('Under review')).toBeVisible();

    await card.getByRole('link', { name: 'Edit' }).click();
    await page.waitForURL(/\/dashboard\/edit\//);
    const editUrl = page.url();
    const description = 'Updated description for the E2E test listing.';
    await page.getByLabel(/^Description/).fill(description);
    await page.getByLabel(/^Contact number/).fill('9988776655');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.waitForURL(/\/dashboard\/seller/);
    await page.goto(editUrl);
    await expect(page.getByLabel(/^Description/)).toHaveValue(description);
  });

  // The live Phase 0A listing journey covers seller closure and Phase 0D visit cancellation.
});
