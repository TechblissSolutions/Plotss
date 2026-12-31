import { expect, test } from '@playwright/test';
import { LIVE_ENABLED, restrictLiveBrowser } from './support/live-db';

test('the guarded Phase 8 build excludes previews and nonpublic inventory from discovery', async ({ page, request }) => {
  test.skip(!LIVE_ENABLED || process.env.PLOTSS_PHASE8_LOCAL !== '1', 'Requires the owned Phase 8 production-mode rehearsal');
  await restrictLiveBrowser(page.context());
  const home = await page.goto('/');
  expect(home?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();

  const robots = await request.get('/robots.txt');
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).toMatch(/^Disallow: \/$/m);
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.ok()).toBe(true);
  expect(await sitemap.text()).not.toContain('<loc>');

  const legacy = await request.get('/property/example', { maxRedirects: 0 });
  expect(legacy.status()).toBe(308);
  expect(legacy.headers().location).toMatch(/\/listing\/example$/);
  for (const route of ['/studio', '/media-review', '/dev-login']) {
    expect((await request.get(route)).status(), route).toBe(404);
  }
});
