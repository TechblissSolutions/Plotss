import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { LIVE_ENABLED, TEST_PASSWORD, type LiveSeed } from './support/live-db';

test.describe('demo role picker', () => {
  test.skip(LIVE_ENABLED, 'Demo role selection only exists without Supabase.');
  test.beforeEach(async ({ context, baseURL }) => {
    if (!baseURL) throw new Error('The demo fixture requires a local app.');
    const origin = new URL(baseURL).origin;
    await context.route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  });
  test('register offers seller demo access', async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByText('Continue with Google')).toHaveCount(0);
    await page.getByRole('button', { name: /^Seller/ }).click();
    await expect(page).toHaveURL(/\/dashboard\/seller/, { timeout: 15_000 });
  });

  test('login offers buyer demo access', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    const role = page.getByRole('button', { name: /^Buyer/ });
    await Promise.all([
      page.waitForURL(/\/dashboard\/buyer$/, { waitUntil: 'domcontentloaded' }),
      role.click(),
    ]);
    await expect(page.getByRole('heading', { name: 'Buyer dashboard', exact: true })).toBeVisible();
  });
  test('browsing search does not require signing in, and the header links to /login (not a popup)', async ({ page }) => {
    await page.goto('/search');
    await expect(page).toHaveURL(/\/search/);
    const loginLink = page.getByRole('link', { name: /Login \/ Register/i });
    await expect(loginLink).toBeVisible();
    await expect(loginLink).toHaveAttribute('href', '/login');
  });
});

test.describe('live Supabase auth (email/password)', () => {
  test.skip(!LIVE_ENABLED, 'Requires a real Supabase project — run with E2E_RUN_LIVE=true (see e2e/README.md).');

  test('email/password login redirects to the correct role dashboard', async ({ page }) => {
    const seed: LiveSeed = JSON.parse(readFileSync(path.join(__dirname, '.auth', 'live-seed.json'), 'utf8'));
    const buyer = seed.users.find((user) => user.key === 'buyer');
    if (!buyer) throw new Error('Missing the guarded buyer fixture.');
    await page.goto('/login');
    await page.getByPlaceholder('your@email.com', { exact: true }).fill(buyer.email);
    await page.getByPlaceholder('Your password').fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'Login', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard\/buyer$/);
  });

  test('Google button is present once Supabase is actually configured', async ({ page }) => {
    // We do not attempt to complete the OAuth handshake (Google blocks automated sign-in); this only
    // proves the button appears once `live` is true, which is what demo mode above proved it does NOT do.
    await page.goto('/login');
    await expect(page.getByText('Continue with Google')).toBeVisible();
  });
});
