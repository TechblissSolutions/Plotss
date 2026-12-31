import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { agencyService, createTeam, localAgencyAccount, userApi, warehouseEnquiry } from './support/agency';
import { LIVE_ENABLED, phase, restrictLiveBrowser, signInLiveBrowser } from './support/live-db';

const capture = process.env.PLOTSS_PHASE3_CAPTURE;
test.skip(!LIVE_ENABLED || phase !== 'phase3' || !['before', 'after'].includes(capture ?? ''), 'Visual capture requires the guarded Phase 3 project.');

test('capture fictional marketplace and workspace states', async ({ browser, baseURL }) => {
  test.setTimeout(150_000);
  const service = agencyService();
  const [buyer, owner, reviewer] = await Promise.all([
    localAgencyAccount('Visual buyer'), localAgencyAccount('Visual agency owner'), localAgencyAccount('Visual reviewer'),
  ]);
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', reviewer.id)).error).toBeNull();
  expect((await service.from('profiles').update({ phone: '+12025550119' }).eq('id', buyer.id)).error).toBeNull();
  expect((await service.from('account_capabilities').update({ can_sell: true }).eq('user_id', owner.id)).error).toBeNull();
  const team = await createTeam('Fictional Industrial Agency', owner.id, await userApi(reviewer.email));
  const city = (await service.from('cities').select('id').eq('slug', 'ghaziabad').single()).data!;
  const categories = (await service.from('categories').select('id,slug').in('slug', ['warehousing', 'industrial'])).data!;
  const key = randomUUID().slice(0, 8);
  const locality = `Fictional freight park ${key}`;
  const rows = [
    { title: 'Warehouse beside the freight corridor', hero_image: '/listings/warehouse-1.jpg', price: 25, usable: '18000', known: true },
    { title: 'Warehouse with a covered loading bay', hero_image: '/listings/warehouse-2.jpg', price: 24, usable: '19200', known: true },
    { title: 'Warehouse with maintenance to confirm', hero_image: '/listings/warehouse-2.jpg', price: 26, usable: '19000', known: false },
  ].map(({ usable, known, ...item }, index) => ({ ...item, slug: `visual-warehouse-${key}-${index}`, owner_id: owner.id, city_id: city.id,
    category_id: categories.find((category) => category.slug === 'warehousing')!.id, micro_market: locality,
    area_unit: 'sqft', area_value: 20000, chargeable_area_sqft: 20000, asking_basis: 'per_sqft', billing_period: 'month',
    listing_type: 'rent', status: 'live', lat: 28.64, lng: 77.46,
    details: { warehouse_spec: { usable: { value: usable, unit: 'sqft' }, approach: { value: '9', unit: 'm' }, docks: index === 0 ? 2 : 0,
      other: { status: 'none' }, ...(known && { maintenance: { status: 'stated', amount: '2', basis: 'per_sqft', period: 'month' } }) } },
  }));
  const land = { slug: `visual-land-${key}`, title: 'Industrial plot near the freight corridor', owner_id: owner.id, city_id: city.id,
    category_id: categories.find((category) => category.slug === 'industrial')!.id, micro_market: locality,
    area_unit: 'sqm', area_value: 2400, asking_basis: 'total', price: 48000000, listing_type: 'sale', status: 'live',
    hero_image: '/listings/industrial-2.jpg', lat: 28.65, lng: 77.47,
    details: { land_spec: { offered: { value: '2400', unit: 'sqm' }, price: { basis: 'total', amount: '48000000' },
      layout: 'Single contiguous parcel', frontage: { value: '36', unit: 'm' }, approach: { value: '7.5', unit: 'm' }, power: { value: '200', unit: 'kW' } } },
  };
  const inserted = await service.from('properties').insert([...rows, land]).select('id,slug');
  expect(inserted.error).toBeNull();
  expect((await service.from('listing_contacts').insert(inserted.data!.map(({ id }) => ({ property_id: id, name: 'Fictional contact', phone: '+12025550123' })))).error).toBeNull();
  await warehouseEnquiry(owner.id, buyer.id, team, 'Could you confirm access for the proposed delivery?', buyer.email);

  const dir = join('docs', 'phase3-screenshots', capture!);
  await mkdir(dir, { recursive: true });
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ baseURL, viewport: { width, height: width === 390 ? 880 : 1080 }, reducedMotion: 'reduce' });
    await restrictLiveBrowser(context);
    await context.addInitScript(() => localStorage.setItem('plotss_consent', 'denied'));
    const page = await context.newPage();
    const shot = async (name: string, anchor?: ReturnType<Page['locator']>) => {
      if (anchor) await anchor.scrollIntoViewIfNeeded();
      await page.evaluate(async () => { await document.fonts.ready; });
      const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      if (capture === 'after' && documentWidth > width + 2) {
        const overflowing = await page.evaluate(() => [...document.querySelectorAll('body *')].flatMap(element => {
          const { right, height } = element.getBoundingClientRect();
          if (right <= document.documentElement.clientWidth + 2 || !height) return [];
          return [`${element.tagName} ${element.id} ${element.getAttribute('class') ?? ''}`.trim()];
        }).slice(0, 10));
        expect(documentWidth, `${name} at ${width}px. Overflow: ${overflowing.join(', ')}`).toBeLessThanOrEqual(width + 2);
      }
      else if (documentWidth > width + 2) console.log(`Baseline ${name} at ${width}px measured ${documentWidth}px document width.`);
      await page.screenshot({ path: join(dir, `${name}-${width}.jpg`), type: 'jpeg', quality: 79, animations: 'disabled' });
    };
    try {
      expect((await page.goto('/'))?.ok()).toBe(true);
      await page.getByRole('heading', { level: 1 }).waitFor();
      if (capture === 'after') await expect(page.getByRole('form', { name: 'Find a property', exact: true })).toBeVisible();
      await shot('home');
      await page.goto(`/search?city=Ghaziabad&category=Warehousing&type=rent&filtered=1`);
      await expect(page.locator('[id^="search-card-"]:visible a[href="/listing/' + rows[0].slug + '"]')).toBeVisible();
      await shot('search');
      await page.goto('/listing/' + rows[0].slug);
      await expect(page.getByRole('heading', { name: rows[0].title, exact: true })).toBeVisible();
      await shot('warehouse');
      await page.goto('/listing/' + land.slug);
      await expect(page.getByRole('heading', { name: land.title, exact: true })).toBeVisible();
      await shot('land');

      await signInLiveBrowser(page, buyer.email);
      await page.goto('/match');
      await expect(page.getByRole('button', { name: 'New requirement', exact: true })).toBeEnabled();
      const cityGroup = page.getByRole('group', { name: 'Cities', exact: true });
      await cityGroup.getByRole('checkbox', { name: 'Ghaziabad', exact: true }).check();
      await cityGroup.getByText('Choose specific localities', { exact: true }).click();
      await cityGroup.getByRole('checkbox', { name: locality, exact: true }).check();
      await page.getByRole('combobox', { name: 'Minimum usable area priority', exact: true }).selectOption('required');
      await page.getByRole('textbox', { name: 'Minimum usable area value', exact: true }).fill('18000');
      await page.getByRole('combobox', { name: 'Budget including declared charges priority', exact: true }).selectOption('required');
      await page.getByRole('textbox', { name: 'Budget including declared charges value', exact: true }).fill('550000');
      await page.getByRole('button', { name: 'Preview matching listings' }).click();
      const results = page.getByRole('region', { name: 'Matching results' });
      await expect(results.getByRole('link', { name: rows[0].title })).toBeVisible();
      if (capture === 'after') await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await shot('matching', capture === 'before' ? results : undefined);
      for (const row of rows.slice(0, 2)) await page.getByRole('checkbox', { name: `Compare ${row.title}` }).check();
      await page.getByRole('button', { name: 'Compare selected (2/3)', exact: true }).click();
      await shot('comparison', page.getByRole('region', { name: 'Selected comparison' }));
      await page.getByRole('button', { name: 'Needs confirmation (1)' }).click();
      await page.getByRole('button', { name: 'Ask about missing details', exact: true }).click();
      const draft = page.getByRole('region', { name: 'Site visit or callback' });
      const consent = draft.getByRole('checkbox', { name: /Share my account phone/ });
      await expect(consent).not.toBeChecked();
      await shot('consent', consent);
      if (process.env.PLOTSS_PHASE3_DISCOVERY_ONLY === '1') continue;
      await page.goto('/dashboard/buyer');
      await expect(page.getByRole('heading', { name: 'Buyer dashboard', exact: true })).toBeVisible();
      await shot('buyer');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
      await expect(page).not.toHaveURL(/\/dashboard\/buyer/);

      await signInLiveBrowser(page, owner.email);
      await page.goto('/post-listing');
      await expect(page.getByLabel('Category', { exact: true })).toBeVisible();
      await shot('posting');
      await page.goto('/dashboard/broker');
      await expect(page.getByRole('heading', { name: 'Broker console', exact: true })).toBeVisible();
      await shot('agency');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
      await expect(page).not.toHaveURL(/\/dashboard\/broker/);

      await signInLiveBrowser(page, reviewer.email);
      await page.goto('/admin/verification');
      if (capture === 'after') expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 2);
      await expect(page.getByRole('heading', { name: 'Verification Center', exact: true })).toBeVisible();
      await shot('review');
    } finally {
      await context.close();
    }
  }
});

test('verify narrow reflow, keyboard focus return and a published alternate theme on the local app', async ({ browser, baseURL }) => {
  test.skip(capture !== 'after' || process.env.PLOTSS_PHASE3_DISCOVERY_ONLY === '1', 'This check uses the completed redesign.');
  test.setTimeout(90_000);
  const service = agencyService();
  const reviewer = await localAgencyAccount('Synthetic theme reviewer');
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', reviewer.id)).error).toBeNull();
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 880 }, reducedMotion: 'reduce' });
  await restrictLiveBrowser(context);
  await context.addInitScript(() => localStorage.setItem('plotss_consent', 'denied'));
  const page = await context.newPage();
  const noOverflow = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  try {
    for (const width of [360, 768, 1280, 1920]) {
      await page.setViewportSize({ width, height: 950 });
      for (const path of ['/', '/search', '/match', '/post-listing', '/login']) {
        expect((await page.goto(path))?.ok(), `${path} at ${width}px`).toBe(true);
        await page.getByRole('heading', { level: 1 }).waitFor();
        await noOverflow();
      }
    }
    await page.setViewportSize({ width: 1440, height: 950 });
    await page.goto('/search');
    await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
    await noOverflow();
    await page.setViewportSize({ width: 390, height: 880 });
    await page.goto('/search?filtered=1&type=rent');
    const filter = page.getByRole('button', { name: 'Filters', exact: true });
    await filter.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Filter listings', exact: true });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('dialog[open]')))).toBe(true);
    await dialog.getByRole('combobox', { name: 'Transaction type', exact: true }).selectOption('Lease');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(filter).toBeFocused();
    expect(new URL(page.url()).searchParams.get('type')).toBe('rent');
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
    await page.route('**/api/marketplace-search', (route) => route.request().postDataJSON().viewport ? route.abort() : route.fallback());
    await page.getByRole('button', { name: 'Map View', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Could not load this map area' })).toBeVisible();
    await page.getByRole('button', { name: 'Show matching listings as a list', exact: true }).click();
    await expect(page.getByRole('button', { name: 'List View', exact: true })).toHaveAttribute('aria-pressed', 'true');

    await signInLiveBrowser(page, reviewer.email);
    await page.goto('/admin/theme');
    const hex = page.getByRole('group', { name: /clay/i }).getByRole('textbox', { name: 'Start colour hex', exact: true });
    const original = await hex.inputValue();
    const alternate = '#703654';
    const publish = () => page.getByRole('button', { name: 'Save & publish', exact: true }).click();
    try {
      await hex.fill(alternate);
      await publish();
      await expect(page.getByText('Saved. Live on the site now.', { exact: true })).toBeVisible();
      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Search listings', exact: true })).toHaveCSS('background-color', 'rgb(112, 54, 84)');
      await noOverflow();
      await page.screenshot({ path: join('docs', 'phase3-screenshots', 'after', 'alternate-theme-390.jpg'), type: 'jpeg', quality: 79 });
    } finally {
      await page.goto('/admin/theme');
      if (await hex.inputValue() !== original) {
        await hex.fill(original);
        await publish();
        await expect(page.getByText('Saved. Live on the site now.', { exact: true })).toBeVisible();
      }
    }
  } finally { await context.close(); }
});
