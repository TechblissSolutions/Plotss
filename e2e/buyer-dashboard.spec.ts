import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { LIVE_ENABLED, liveServiceClient, localPublicClient, restrictLiveBrowser, signInLiveBrowser, TEST_PASSWORD } from './support/live-db';

if (!LIVE_ENABLED) test.use({ storageState: path.join(__dirname, '.auth', 'buyer.json') });

test.describe('buyer dashboard', () => {
  test('loads with the expected stat cards and sections', async ({ page }) => {
    test.skip(LIVE_ENABLED, 'Demo account fixture.');
    await page.goto('/dashboard/buyer');
    await expect(page.getByText('Unlocks left today')).toBeVisible();
    await expect(page.getByRole('heading', { name: /New matches for you|Latest listings/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Contacts you unlocked' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Saved listings' })).toBeVisible();
  });

  test('a guest can save and unsave a demo listing across page loads', async ({ browser, baseURL }) => {
    test.skip(LIVE_ENABLED, 'Guest demo storage fixture.');
    if (!baseURL) throw new Error('The guest fixture requires a local app.');
    const origin = new URL(baseURL).origin;
    const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
    await context.route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await context.newPage();
    await page.goto('/search', { waitUntil: 'domcontentloaded' });
    await page.locator('[id^="search-card-"]:visible h3 a').first().click();
    await expect(page).toHaveURL(/\/listing\//);
    const listingUrl = page.url();
    // Complete the navigation on a fresh document even if the browser cancelled an RSC stream.
    const detail = await context.newPage();
    await detail.goto(listingUrl, { waitUntil: 'domcontentloaded' });
    await expect(detail.locator('#property-detail-page:visible')).toBeVisible();
    await page.close();

    const saveBtn = detail.locator('#property-detail-page:visible').getByRole('button', { name: /Save Plot|Saved to Dossier/ });
    await expect(saveBtn).toHaveText('Save Plot');
    await saveBtn.click();
    await expect(saveBtn).toHaveText('Saved to Dossier');
    await expect.poll(() => detail.evaluate(() => JSON.parse(localStorage.getItem('plotss-guest-saved') ?? '[]').length)).toBe(1);

    // A fresh document in the same context must restore the guest's localStorage.
    const reopened = await context.newPage();
    await reopened.goto(listingUrl, { waitUntil: 'domcontentloaded' });
    const reopenedSave = reopened.locator('#property-detail-page:visible').getByRole('button', { name: /Save Plot|Saved to Dossier/ });
    await expect(reopenedSave).toHaveText('Saved to Dossier');
    await reopenedSave.click();
    await expect(reopenedSave).toHaveText('Save Plot');
    await context.close();
  });

  test.describe('save syncs to the real dashboard (live tier)', () => {
    test.skip(!LIVE_ENABLED, 'Requires a real Supabase project — demo mode\'s setSaved() no-ops (see file header).');
    test.use({ storageState: { cookies: [], origins: [] } });

    test('syncs a saved listing across tabs without sharing it across accounts', async ({ page, context, baseURL }) => {
      test.setTimeout(60_000);
      if (!baseURL) throw new Error('Missing the guarded account-switch origin.');
      const store = liveServiceClient();
      const [buyer, other] = await Promise.all(['Saved buyer', 'Second buyer'].map(async (full_name) => {
        const email = `phase0e-saved-${randomUUID()}@example.invalid`;
        const { data, error } = await store.auth.admin.createUser({ email, password: TEST_PASSWORD, email_confirm: true, user_metadata: { full_name } });
        if (error || !data.user) throw new Error('Could not create the independent account-switch fixture.');
        return { id: data.user.id, email };
      }));
      await restrictLiveBrowser(context);
      await signInLiveBrowser(page, buyer.email);
      await page.goto('/dashboard/buyer');
      await expect(page.getByText('Nothing saved yet.')).toBeVisible();

      const firstCardLink = page.locator('a[href^="/listing/"]').first();
      const href = await firstCardLink.getAttribute('href');
      if (!href) throw new Error('Missing the live listing URL.');
      const { data: listing } = await store.from('properties').select('id').eq('slug', href.split('/').at(-1)).single();
      if (!listing) throw new Error('Missing the live listing fixture.');
      const saved = async () => {
        const { count, error } = await store.from('saved_listings').select('property_id', { count: 'exact', head: true })
          .eq('user_id', buyer.id).eq('property_id', listing.id);
        if (error) throw new Error('Could not verify the saved listing.');
        return count;
      };
      await firstCardLink.click();
      await page.waitForURL(/\/listing\//);
      await page.getByRole('button', { name: 'Save Plot' }).click();
      await expect(page.getByRole('button', { name: 'Saved to Dossier' })).toBeVisible();
      await expect.poll(saved).toBe(1);

      const secondTab = await context.newPage();
      await secondTab.goto('/dashboard/buyer', { waitUntil: 'domcontentloaded' });
      await expect(secondTab.getByRole('region', { name: 'Saved listings' }).locator(`a[href="${href}"]`)).toBeVisible();
      await secondTab.close();
      await page.goto('/dashboard/buyer', { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: 'Sign out' }).click();
      await expect(page).toHaveURL(new URL('/', baseURL).toString());
      await signInLiveBrowser(page, other.email);
      await page.goto(href, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('button', { name: 'Save Plot' })).toBeVisible();
      const ordinary = localPublicClient();
      expect((await ordinary.auth.signInWithPassword({ email: other.email, password: TEST_PASSWORD })).error).toBeNull();
      const isolated = await ordinary.from('saved_listings').select('property_id').eq('property_id', listing.id);
      expect(isolated.error).toBeNull();
      expect(isolated.data).toEqual([]);
      await page.goto('/dashboard/buyer', { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: 'Sign out' }).click();
      await expect(page).toHaveURL(new URL('/', baseURL).toString());
      await signInLiveBrowser(page, buyer.email);
      await page.goto('/dashboard/buyer', { waitUntil: 'domcontentloaded' });
      const savedRegion = page.getByRole('region', { name: 'Saved listings' });
      await expect(savedRegion.locator(`a[href="${href}"]`)).toBeVisible();
      await savedRegion.getByRole('button', { name: /^Remove/ }).click();
      await expect.poll(saved).toBe(0);
      await expect(savedRegion.getByText('Nothing saved yet.')).toBeVisible();
      const reopened = await context.newPage();
      await reopened.goto('/dashboard/buyer', { waitUntil: 'domcontentloaded' });
      await expect(reopened.getByRole('region', { name: 'Saved listings' }).getByText('Nothing saved yet.')).toBeVisible();
    });
  });

  test('the demo visit form explains that no appointment was saved', async ({ page, baseURL }) => {
    test.skip(LIVE_ENABLED, 'Demo account fixture.');
    if (!baseURL) throw new Error('The demo fixture requires a local app.');
    const origin = new URL(baseURL).origin;
    const context = page.context();
    await context.route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto('/dashboard/buyer', { waitUntil: 'domcontentloaded' });
    const href = await page.locator('a[href^="/listing/"]').first().getAttribute('href');
    if (!href) throw new Error('A demo listing should appear on the buyer dashboard.');
    const detail = await context.newPage();
    await detail.goto(href, { waitUntil: 'domcontentloaded' });
    const form = detail.locator('#enquiry-schedule-form');
    await form.getByRole('textbox', { name: 'Notes or questions' }).fill('Demo request to check the visit form.');
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: 'Request a visit', exact: true }).click();
    await expect(form.getByRole('status').filter({ hasText: 'Demo request. No appointment was saved.' })).toBeVisible();
  });
});
