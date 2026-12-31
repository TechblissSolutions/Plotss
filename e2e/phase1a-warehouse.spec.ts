import { expect, test, type Browser, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { agencyService, localAgencyAccount, userApi } from './support/agency';
import { correctRejectedListing, expectListingHidden, expectPrivateListingDraft, listingDraftsEnabled } from './support/listing-review';
import { LIVE_ENABLED, phase, warehousePhase, restrictLiveBrowser, signInLiveBrowser } from './support/live-db';

test.skip(!LIVE_ENABLED || !warehousePhase, 'Requires an owned warehouse verification project.');
test.setTimeout(160_000);
test.use({ actionTimeout: 15_000 });

async function signedIn(browser: Browser, baseURL: string | undefined, email: string, width = 1440) {
  const context = await browser.newContext({ baseURL, viewport: { width, height: 900 } });
  await restrictLiveBrowser(context);
  const page = await context.newPage();
  await signInLiveBrowser(page, email);
  return { context, page };
}

async function publish(queue: Page, id: string) {
  await queue.goto('/admin/listings?status=pending');
  const card = queue.locator('section:visible').filter({ has: queue.locator(`input[name="id"][value="${id}"]`) });
  await card.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(card).toHaveCount(0);
}

test('warehouse seller and buyer verify the rent, editable draft and fixed historical terms', async ({ browser, baseURL }) => {
  const service = agencyService();
  const [seller, buyer, admin] = await Promise.all([
    localAgencyAccount('Warehouse fixture seller'), localAgencyAccount('Warehouse fixture buyer'), localAgencyAccount('Warehouse fixture reviewer'),
  ]);
  expect((await service.from('account_capabilities').update({ can_sell: true }).eq('user_id', seller.id)).error).toBeNull();
  expect((await service.from('profiles').update({ phone: '+12025550123' }).eq('id', buyer.id)).error).toBeNull();
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', admin.id)).error).toBeNull();
  const sellerSession = await signedIn(browser, baseURL, seller.email);
  const tenant = await signedIn(browser, baseURL, buyer.email, 390);
  const reviewer = await signedIn(browser, baseURL, admin.email);
  const location = `Warehouse fixture ${randomUUID().slice(0, 8)}`;
  try {
    const post = sellerSession.page;
    await post.goto('/post-listing');
    await post.getByRole('combobox', { name: 'Category', exact: true }).selectOption('Warehousing');
    await post.getByRole('combobox', { name: 'Listing type', exact: true }).selectOption('Rent');
    await post.getByRole('combobox', { name: /^Area unit/ }).selectOption('sqft');
    await post.getByLabel('Area *', { exact: true }).fill('20000');
    await post.getByLabel(/^Asking amount/).fill('25');
    await post.getByRole('combobox', { name: /^Asking basis/ }).selectOption('per_sqft');
    await post.getByRole('combobox', { name: /^Billing period/ }).selectOption('month');
    await post.getByLabel('Chargeable area (sq ft)', { exact: true }).fill('20000');
    await post.getByLabel('Usable covered area', { exact: true }).fill('17500');
    await post.getByLabel('Loading docks', { exact: true }).fill('0');
    await post.getByText('Additional costs', { exact: true }).click();
    await post.getByRole('combobox', { name: /^Maintenance/ }).selectOption('stated');
    await post.getByLabel(/^Maintenance amount/).fill('2');
    await post.getByLabel('Maintenance basis').selectOption('per_sqft');
    await post.getByLabel('Maintenance billing period').selectOption('month');
    await post.getByLabel('I checked the warehouse availability today.').check();
    await expect(post.getByText('₹5,40,000', { exact: true })).toBeVisible();
    const next = post.getByRole('button', { name: 'Next step' });
    await next.click();
    await post.locator('select:visible').filter({ has: post.locator('option', { hasText: 'Select city' }) }).selectOption({ label: 'Ghaziabad' });
    await post.getByPlaceholder('e.g. Chakan Phase II').filter({ visible: true }).fill(location);
    await next.click();
    const documents = post.getByRole('heading', { name: /\bDocuments$/ });
    const photos = post.getByRole('heading', { name: /\bPhotos$/ });
    await expect(documents.or(photos)).toBeVisible();
    if (await documents.isVisible()) await next.click();
    await expect(photos).toBeVisible();
    await next.click();
    await post.locator('textarea:visible').nth(1).fill('Synthetic warehouse for a local rental and site visit.');
    await next.click();
    await expect(post.getByText('₹5,40,000', { exact: true })).toBeVisible();
    await post.getByPlaceholder('10-digit mobile number').fill('9876500124');
    await post.getByRole('button', { name: listingDraftsEnabled ? 'Save draft' : 'Submit for review', exact: true }).click();
    await expect(post.getByRole('heading', { name: listingDraftsEnabled ? 'Draft saved' : 'Submitted for review' })).toBeVisible();

    const response = await service.from('properties').select('id,slug,status').eq('owner_id', seller.id).eq('micro_market', location).single();
    expect(response.error).toBeNull();
    const listing = response.data!;
    expect(listing.status).toBe(listingDraftsEnabled ? 'draft' : 'pending');
    if (listingDraftsEnabled) {
      await expectListingHidden(tenant.page, buyer.email, listing);
      await expectPrivateListingDraft(reviewer.page, listing);
      const edit = `/dashboard/edit/${listing.id}`;
      await post.goto(edit);
      await expect(post.getByRole('button', { name: 'Save draft', exact: true })).toBeVisible();
      const description = 'Updated warehouse draft persisted across reloads.';
      await post.getByRole('textbox', { name: /^Description/ }).fill(description);
      await post.getByRole('button', { name: 'Save draft', exact: true }).click();
      await expect(post).toHaveURL(/\/dashboard\/seller$/);
      const resumed = await signedIn(browser, baseURL, seller.email, 390);
      try {
        await resumed.page.goto(edit);
        await expect(resumed.page.getByRole('textbox', { name: /^Description/ })).toHaveValue(description);
        await resumed.page.getByRole('button', { name: 'Submit for review', exact: true }).click();
        await expect(resumed.page).toHaveURL(/\/dashboard\/seller$/);
      } finally { await resumed.context.close(); }
      await correctRejectedListing(reviewer.page, post, tenant.page, buyer.email, listing, 'Description',
        'Synthetic warehouse corrected for a local rental and site visit.', 'warehouse');
      await post.setViewportSize({ width: 1440, height: 900 });
    }
    await publish(reviewer.page, listing.id);

    const url = `/listing/${listing.slug}`;
    const page = tenant.page;
    await page.goto(url);
    const decision = page.getByRole('region', { name: 'Warehouse visit details' });
    for (const amount of ['₹5,00,000', '₹5,40,000']) await expect(decision.getByText(amount, { exact: true })).toBeVisible();
    const maintenance = decision.locator('dl > div').filter({ has: page.locator('dt').filter({ hasText: /^Maintenance$/ }) });
    await expect(maintenance.locator('dd')).toHaveText(/^₹40,000\s*₹2 per billed sq ft per month$/);
    await expect(decision.getByText(/loading docks 0/i)).toBeVisible();
    await expect(decision.getByText(/Clear height Needs confirmation/i)).toBeVisible();
    await expect(decision.getByText(['phase1c', 'phase2', 'phase3'].includes(phase) ? 'Recently confirmed by lister' : /Lister confirmed on/)).toBeVisible();
    await decision.getByLabel('Minimum usable area (sq ft)').fill('18000');
    await expect(decision.getByText(/500 sq ft short/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    const form = page.getByRole('region', { name: 'Site visit or callback' });
    const questions = decision.getByRole('button', { name: 'Questions before visiting' });
    await questions.click();
    await expect(form.getByRole('textbox', { name: 'Notes or questions' })).toHaveValue(/Can my vehicle enter and turn/);
    await form.getByRole('button', { name: 'Discard draft' }).click();
    await expect(form.getByRole('textbox', { name: 'Notes or questions' })).toHaveValue('');
    const buyerApi = await userApi(buyer.email);
    const enquiries = () => buyerApi.from('enquiries').select('kind,original_terms').eq('property_id', listing.id);
    expect((await enquiries()).data).toEqual([]);

    await questions.click();
    await form.getByRole('checkbox').check();
    let interrupted = false;
    await page.route('**/listing/**', async (route) => {
      if (route.request().method() !== 'POST' || interrupted) return route.fallback();
      interrupted = true;
      await route.fetch();
      await route.abort();
    });
    await form.getByRole('button', { name: 'Request a callback' }).click();
    await expect(form.getByRole('alert')).toContainText('response was interrupted');
    await form.getByRole('button', { name: 'Retry same request' }).click();
    await expect(form.getByRole('status')).toHaveText('Callback requested.');
    const original = await enquiries();
    expect(original.data).toHaveLength(1);
    expect(original.data?.[0].original_terms.warehouse.maintenance.amount).toBe('2');
    const ownerApi = await userApi(seller.email);
    expect((await ownerApi.from('enquiries').select('id').eq('property_id', listing.id)).data).toHaveLength(1);

    const fresh = await signedIn(browser, baseURL, buyer.email);
    try {
      await fresh.page.goto(url);
      await expect(fresh.page.getByRole('region', { name: 'Warehouse visit details' }).getByText('₹5,40,000', { exact: true })).toBeVisible();
      const stale = fresh.page.getByRole('region', { name: 'Site visit or callback' });
      await stale.getByRole('combobox', { name: /^Request type/ }).selectOption('callback');
      await stale.locator('textarea').fill('Would this warehouse work for my vehicle?');
      await stale.getByRole('checkbox').check();
      await post.goto(`/dashboard/edit/${listing.id}`);
      await post.getByText('Additional costs', { exact: true }).filter({ visible: true }).click();
      await post.getByRole('combobox', { name: /^Maintenance(?! basis| billing period)/ }).selectOption('included');
      post.once('dialog', (dialog) => dialog.accept());
      await post.getByRole('button', { name: 'Save changes' }).click();
      await expect(post).toHaveURL(/\/dashboard\/seller$/);
      await publish(reviewer.page, listing.id);
      await stale.getByRole('button', { name: 'Request a callback' }).click();
      await expect(stale.getByRole('alert')).toContainText(/terms.*changed/i);
      await expect(stale.getByRole('checkbox')).not.toBeChecked();
      await expect(stale.getByText('Included in base rent', { exact: true })).toBeVisible();
      await fresh.page.goto('/dashboard/buyer');
      await expect(fresh.page.getByText('Original asking terms', { exact: false }).first()).toBeVisible();
      await expect(fresh.page.getByText('₹5,40,000', { exact: true }).first()).toBeVisible();
      expect((await enquiries()).data?.[0].original_terms).toEqual(original.data?.[0].original_terms);
    } finally {
      await fresh.context.close();
    }
  } finally {
    await Promise.all([sellerSession, tenant, reviewer].map(({ context }) => context.close()));
  }
});

test('warehouse discovery pages the whole catalogue and keeps the map and comparison consistent', async ({ browser, baseURL }) => {
  const service = agencyService();
  const owner = await localAgencyAccount('Warehouse discovery fixture owner');
  const [city, category] = await Promise.all([
    service.from('cities').select('id,name').eq('slug', 'noida').single(),
    service.from('categories').select('id').eq('slug', 'warehousing').single(),
  ]);
  if (!city.data || !category.data) throw new Error('Missing local search references.');
  const prefix = `phase1a-noida-${randomUUID().slice(0, 8)}`;
  const rows = Array.from({ length: 27 }, (_, index) => ({
    id: randomUUID(), title: `Synthetic warehouse ${prefix} ${index}`, slug: `${prefix}-${index}`,
    status: 'live', owner_id: owner.id, listing_type: 'lease', price: 4800000, area_value: 60000, area_unit: 'sqft',
    city_id: city.data.id, category_id: category.data.id, asking_basis: 'total', billing_period: 'year',
    lat: 28.54 + (index % 9) / 40, lng: 77.34 + (index % 7) / 50,
    details: index < 26 ? { warehouse_spec: { usable: { value: '55000', unit: 'sqft' },
      maintenance: { status: 'included' }, other: { status: 'none' } } } : {},
  }));
  expect((await service.from('properties').insert(rows)).error).toBeNull();
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 900 } });
  await restrictLiveBrowser(context);
  const page = await context.newPage();
  const pages = page.getByRole('navigation', { name: 'Search results pages' });
  const visible = () => page.locator(`[id^="search-card-"]:visible a[href^="/listing/${prefix}"]`).evaluateAll(
    (links) => [...new Set(links.map((link) => link.getAttribute('href')))].sort(),
  );
  try {
    const params = new URLSearchParams({ city: city.data.name, category: 'Warehousing', type: 'lease', period: 'year', minUsable: '54000' });
    const document = await page.goto(`/search?${params}`);
    expect(document?.ok()).toBe(true);
    await expect(pages.getByText('Page 1 of 2', { exact: true })).toBeVisible();
    const first = await visible();
    expect(first).toHaveLength(24);
    expect((await document!.text()).includes('warehouse_spec')).toBe(false);
    await page.getByRole('link', { name: 'Next page' }).click();
    await expect(pages.getByText('Page 2 of 2', { exact: true })).toBeVisible();
    const second = await visible();
    expect(second).toHaveLength(2);
    expect([...new Set([...first, ...second])].sort()).toEqual(rows.slice(0, 26).map((row) => `/listing/${row.slug}`).sort());
    if (process.env.PLOTSS_LOCAL_CONTINUATION === '1') {
      const polygon = [{ lat: 28.54, lng: 77.34 }, { lat: 28.9, lng: 77.34 }, { lat: 28.9, lng: 77.5 }, { lat: 28.54, lng: 77.5 }];
      const selection = (data: object) => context.request.post('/api/marketplace/map-preview', { headers: { Origin: baseURL! }, data });
      const filters = Object.fromEntries(params);
      const firstPick = await selection({ filters, polygon });
      expect(firstPick.status()).toBe(200);
      const firstGeometry = await firstPick.json();
      const secondPick = await selection({ filters: { ...filters, page: 2 }, polygon });
      const secondGeometry = await secondPick.json();
      expect(firstGeometry).toMatchObject({ scope: 'catalogue', total: 26, catalogueTotal: 26, page: 1 });
      expect(secondGeometry).toMatchObject({ total: 26, page: 2 });
      expect([...firstGeometry.ids, ...secondGeometry.ids].sort()).toEqual(rows.slice(0, 26).map(row => row.id).sort());
      const points = [...firstGeometry.items, ...secondGeometry.items] as { lat: number; lng: number }[];
      expect(points.every(point => Number(point.lat.toFixed(2)) === point.lat && Number(point.lng.toFixed(2)) === point.lng)).toBe(true);
      expect(points.some(point => point.lat === 28.54 && point.lng === 77.34)).toBe(true);
      const viewport = { south: 28.53, west: 77.33, north: 28.91, east: 77.51 };
      const selectedMap = await (await selection({ filters, polygon, viewport })).json();
      expect(selectedMap).toMatchObject({ total: 26, viewportTotal: 26 });
      expect(selectedMap.points.reduce((sum: number, point: { count: number }) => sum + point.count, 0)).toBe(26);
      expect((await selection({ filters, polygon: [polygon[0], polygon[2], polygon[1], polygon[3]] })).status()).toBe(400);
      const nearby = await (await selection({ filters, radius: { lat: 28.54, lng: 77.34, km: 1 } })).json();
      expect(nearby).toMatchObject({ total: 1, catalogueTotal: 26 });
      const market = await context.newPage();
      try {
        await market.goto('/city/noida/lease');
        await expect(market.getByRole('heading', { level: 1 })).toHaveText('Properties for lease in Noida');
        await expect(market.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/city\/noida\/lease$/);
        await expect(market.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
        for (const unsupported of ['/city/noida/invalid-market', '/city/dubai/lease']) {
          const response = await market.goto(unsupported);
          expect([200, 404]).toContain(response?.status());
          await expect(market.getByRole('heading', { name: 'Page unavailable', exact: true })).toBeVisible();
          await expect(market.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
          await expect(market.locator('link[rel="canonical"]')).toHaveCount(0);
        }
        await market.goto(`/search/area?${params}`);
        await market.getByLabel('Latitude', { exact: true }).fill('28.54');
        await market.getByLabel('Longitude', { exact: true }).fill('77.34');
        await market.getByLabel('Radius (km)', { exact: true }).fill('1');
        await market.getByRole('button', { name: 'Find listings in this area' }).click();
        await expect(market.getByRole('status').filter({ hasText: '1 in this area · 26 in the filtered catalogue' })).toBeVisible();
        const listLink = market.getByRole('link', { name: rows[0].title });
        await expect(listLink).toBeVisible();
        await market.route('**/api/marketplace/map-preview', route => route.request().postDataJSON()?.viewport ? route.abort() : route.fallback());
        await market.getByRole('button', { name: 'Show area map' }).click();
        await expect(market.getByRole('status').filter({ hasText: 'Could not load this map area' })).toBeVisible();
        await expect(listLink).toBeVisible();
      } finally { await market.close(); }
    }
    await page.goBack();
    await expect(pages.getByText('Page 1 of 2', { exact: true })).toBeVisible();
    await expect.poll(visible).toEqual(first);
    await page.getByRole('link', { name: 'Next page' }).click();
    await expect(pages.getByText('Page 2 of 2', { exact: true })).toBeVisible();
    const map = page.waitForResponse((r) => r.url().endsWith('/api/marketplace-search') && r.request().postDataJSON().viewport);
    await page.getByRole('button', { name: 'Map View', exact: true }).click();
    const summary = await (await map).json();
    expect(summary.total).toBe(26);
    expect(summary.points.reduce((sum: number, point: { count: number }) => sum + point.count, 0)).toBe(26);
    const moved = page.waitForResponse((r) => r.url().endsWith('/api/marketplace-search') && r.request().postDataJSON().viewport);
    await page.getByLabel('Map of matching listings').scrollIntoViewIfNeeded();
    const bounds = await page.getByLabel('Map of matching listings').boundingBox();
    if (!bounds) throw new Error('The map did not render after scroll.');
    await page.mouse.move(bounds.x + 120, bounds.y + 150);
    await page.mouse.down();
    await page.mouse.move(bounds.x + 230, bounds.y + 190, { steps: 5 });
    await page.mouse.up();
    expect((await (await moved).json()).total).toBe(26);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/search?${params}&page=2`);
    const cards = page.locator('[id^="search-card-"]:visible');
    for (let index = 0; index < 2; index++) {
      await cards.nth(index).getByRole('button', { name: /compare/i }).click();
    }
    await page.getByRole('button', { name: /Compare Now/ }).click();
    const comparison = page.getByRole('dialog', { name: 'Compare listings' });
    await expect(comparison.getByText('₹4,00,000', { exact: true }).first()).toBeVisible();
    await comparison.getByLabel('Minimum usable area (sq ft)').fill('56000');
    await expect(comparison.getByText(/1,000 sq ft short/)).toHaveCount(2);
    await page.goto(`/listing/${rows[26].slug}`);
    await expect(page.getByRole('region', { name: 'Warehouse visit details' }).getByText(['phase1c', 'phase2', 'phase3'].includes(phase)
      ? 'Availability not yet confirmed' : /Last check needs confirmation/)).toBeVisible();
  } finally {
    await context.close();
    expect((await service.from('properties').delete().in('id', rows.map(({ id }) => id)).eq('owner_id', owner.id)).error).toBeNull();
    expect((await service.auth.admin.deleteUser(owner.id)).error).toBeNull();
  }
});
