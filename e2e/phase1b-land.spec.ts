import { expect, test, type Browser, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { agencyService, createTeam, localAgencyAccount, userApi } from './support/agency';
import { correctRejectedListing, expectListingHidden, expectPrivateListingDraft, listingDraftsEnabled } from './support/listing-review';
import { assertSafeToRunLive, LIVE_ENABLED, phase, restrictLiveBrowser, signInLiveBrowser } from './support/live-db';
import type { IndustrialLand } from '../src/lib/industrial-land';
import { indiaVisitInput, visitInstant } from '../src/lib/marketplace';

test.skip(!LIVE_ENABLED || !['phase1b', 'phase1c', 'phase2', 'phase3'].includes(phase), 'Requires the guarded industrial land project.');
test.setTimeout(190_000);
test.use({ actionTimeout: 15_000 });

async function signedIn(browser: Browser, baseURL: string | undefined, email: string, width = 1440) {
  const context = await browser.newContext({ baseURL, viewport: { width, height: 900 } });
  await restrictLiveBrowser(context);
  const page = await context.newPage();
  await signInLiveBrowser(page, email);
  return { context, page };
}

async function publish(page: Page, id: string) {
  await page.goto('/admin/listings?status=pending');
  const card = page.locator('section:visible').filter({ has: page.locator(`input[name="id"][value="${id}"]`) });
  await card.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(card).toHaveCount(0);
}

test('industrial seller publishes a Ghaziabad sale and buyer reviews and preserves the agreed asking revision', async ({ browser, baseURL }) => {
  const service = agencyService();
  const [seller, buyer, admin] = await Promise.all([
    localAgencyAccount('Industrial seller'), localAgencyAccount('Industrial buyer'), localAgencyAccount('Industrial reviewer'),
  ]);
  expect((await service.from('account_capabilities').update({ can_sell: true }).eq('user_id', seller.id)).error).toBeNull();
  expect((await service.from('profiles').update({ phone: '+12025550126' }).eq('id', buyer.id)).error).toBeNull();
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', admin.id)).error).toBeNull();
  const sellerSession = await signedIn(browser, baseURL, seller.email);
  const buyerSession = await signedIn(browser, baseURL, buyer.email, 390);
  const reviewer = await signedIn(browser, baseURL, admin.email);
  const estate = `Synthetic Ghaziabad estate ${randomUUID().slice(0, 6)}`;
  const privateNote = 'Private owner document reference for the local review only';
  const privateReference = 'Synthetic-private-plan-reference';
  const collect = reviewer.page.getByRole('checkbox', { name: /^Collect documents from sellers/ });
  const originalFeatures = await service.from('site_settings').select('key,value,updated_at').eq('key', 'features').maybeSingle();
  expect(originalFeatures.error).toBeNull();
  let originalCollection: boolean | undefined;
  try {
    await reviewer.page.goto('/admin/settings');
    originalCollection = await collect.isChecked();
    if (!originalCollection) {
      await collect.check();
      await reviewer.page.getByRole('button', { name: 'Save settings' }).click();
      await expect.poll(async () => (await service.from('site_settings').select('value').eq('key', 'features').single()).data?.value.collectDocuments)
        .toBe(true);
    }
    const post = sellerSession.page;
    await post.goto('/post-listing');
    await post.getByRole('combobox', { name: 'Category', exact: true }).selectOption('Industrial');
    await post.getByRole('checkbox', { name: 'This offer is for an industrial plot' }).check();
    await post.getByLabel('Plot city', { exact: true }).selectOption('Ghaziabad');
    await post.getByLabel('Offered area', { exact: true }).fill('2400');
    await post.getByLabel('Land asking amount (₹)', { exact: true }).fill('20000');
    await post.getByLabel('Land price basis', { exact: true }).selectOption('per_unit');
    const specs = post.getByRole('region', { name: 'Industrial land specifications' });
    await specs.getByText('Site and parcel', { exact: true }).click();
    await specs.getByLabel('Industrial area or estate', { exact: true }).fill(estate);
    await specs.getByLabel('Parcel continuity', { exact: true }).selectOption('Single contiguous parcel');
    await specs.getByLabel('Reported frontage', { exact: true }).fill('36');
    await specs.getByText('Road and vehicle access', { exact: true }).click();
    await specs.getByLabel('Road adjoining the plot', { exact: true }).fill('12');
    await specs.getByLabel('Narrowest approach width', { exact: true }).fill('7.5');
    await specs.getByText('Tenure and activity records', { exact: true }).click();
    await specs.getByLabel('Tenure', { exact: true }).selectOption('Freehold');
    await specs.getByLabel('Reported current use', { exact: true }).fill('Industrial use reported');
    await specs.getByLabel('Proposed activity to confirm', { exact: true }).fill('Fabrication');
    await specs.getByText('Services', { exact: true }).click();
    await specs.getByLabel('Sanctioned power', { exact: true }).fill('200');
    await specs.getByLabel('Sanctioned power unit', { exact: true }).selectOption('kW');
    await specs.getByLabel('Power connection status', { exact: true }).selectOption('Sanctioned, connection pending');
    await specs.getByText('Additional land charges', { exact: true }).click();
    await specs.getByLabel('One-time buyer charges', { exact: true }).selectOption('stated');
    await specs.getByLabel('One-time buyer charges amount (₹)', { exact: true }).fill('600000');
    await specs.getByLabel('One-time buyer charges payer', { exact: true }).selectOption('buyer');
    await specs.getByRole('checkbox', { name: 'I checked the plot availability today.' }).check();
    const next = post.getByRole('button', { name: 'Next step' });
    await next.click();
    await expect(post.getByRole('heading', { name: /\bLocation$/ })).toBeVisible();
    await next.click();
    const documents = post.getByRole('heading', { name: /\bDocuments$/ });
    const photos = post.getByRole('heading', { name: /\bPhotos$/ });
    await expect(documents).toBeVisible();
    await post.getByRole('button', { name: '+ Site plan', exact: true }).click();
    await post.locator('input[type=file]:visible').setInputFiles({
      name: 'private-phase1b-site-plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% Synthetic site plan\n%%EOF\n'),
    });
    await next.click();
    await expect(photos).toBeVisible();
    await next.click();
    await post.getByLabel('Optional note for the reviewer', { exact: true }).fill(listingDraftsEnabled ? 'Initial private note awaiting correction.' : privateNote);
    await next.click();
    await expect(post.getByText('₹4,86,00,000', { exact: true })).toBeVisible();
    await post.getByPlaceholder('10-digit mobile number').fill('9876500124');
    await post.getByRole('button', { name: listingDraftsEnabled ? 'Save draft' : 'Submit for review', exact: true }).click();
    await expect(post.getByRole('heading', { name: listingDraftsEnabled ? 'Draft saved' : 'Submitted for review' })).toBeVisible();
    const row = await service.from('properties').select('id,slug,status,price').eq('owner_id', seller.id).single();
    expect(row.error).toBeNull();
    const listing = row.data!;
    expect(listing).toMatchObject({ status: listingDraftsEnabled ? 'draft' : 'pending', price: 48000000 });
    if (listingDraftsEnabled) {
      await expectListingHidden(buyerSession.page, buyer.email, listing);
      await expectPrivateListingDraft(reviewer.page, listing);
      await post.goto(`/dashboard/edit/${listing.id}`);
      await post.getByRole('button', { name: 'Submit for review', exact: true }).click();
      await expect(post).toHaveURL(/\/dashboard\/seller$/);
      await correctRejectedListing(reviewer.page, post, buyerSession.page, buyer.email, listing, 'Private review notes', privateNote, 'plot');
      await post.setViewportSize({ width: 1440, height: 900 });
    }
    await publish(reviewer.page, listing.id);

    const page = buyerSession.page;
    await page.goto('/search?city=Ghaziabad&category=Industrial&landOnly=1&minApproach=7.5&minPlotSqm=2400&landTenure=Freehold');
    await expect(page.locator(`[id^="search-card-"]:visible a[href="/listing/${listing.slug}"]`)).toBeVisible();
    const url = `/listing/${listing.slug}`;
    const response = await page.goto(url);
    expect(response?.ok()).toBe(true);
    const html = await response!.text();
    for (const privateValue of [privateNote, 'private-phase1b-site-plan.pdf', 'listing-docs', '9876500124']) expect(html).not.toContain(privateValue);
    const decision = page.getByRole('region', { name: 'Before you visit' });
    await expect(decision.getByText('₹4,80,00,000', { exact: true })).toBeVisible();
    await expect(decision.getByText('₹4,86,00,000', { exact: true })).toBeVisible();
    await expect(decision.getByText(/Road adjoining the plot 12 m.*7.5 m/)).toBeVisible();
    await expect(decision.getByText(/Fabrication.*permission needs confirmation/)).toBeVisible();
    await expect(decision.getByText(phase === 'phase1b' ? /Lister confirmed on/ : 'Recently confirmed by lister')).toBeVisible();
    await decision.getByLabel('Minimum contiguous area (m²)', { exact: true }).fill('2000');
    await decision.getByLabel('Minimum frontage (m)', { exact: true }).fill('40');
    await decision.getByLabel('Minimum approach width (m)', { exact: true }).fill('9');
    await decision.getByLabel('Required power', { exact: true }).fill('250');
    await decision.getByLabel('Maximum budget (₹)', { exact: true }).fill('48500000');
    for (const result of [/meets the threshold by 400 m²/, /Frontage is 4 m short/, /Narrowest approach is 1.5 m short/,
      /200 kW.*250 kVA.*Units differ/, /₹1,00,000 over budget.*₹4,86,00,000/]) await expect(decision.getByText(result)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const storedDocument = await service.from('verification_documents').select('id,doc_type,file_url').eq('property_id', listing.id).single();
    expect(storedDocument.error).toBeNull();
    const buyerApi = await userApi(buyer.email);
    expect(storedDocument.data?.doc_type).toBe('Site plan');
    await decision.getByText('Document information', { exact: true }).click();
    await expect(decision.getByText('Evidence supplied', { exact: true })).toBeVisible();
    expect((await buyerApi.storage.from('listing-docs').download(storedDocument.data!.file_url)).error).not.toBeNull();
    await reviewer.page.goto('/admin/listings?status=live');
    const reviewForm = reviewer.page.locator('form:visible').filter({ has: reviewer.page.locator(`input[name="id"][value="${storedDocument.data!.id}"]`) });
    await expect(reviewForm.getByRole('link', { name: /Open file/ })).toBeVisible();
    await reviewForm.getByPlaceholder('Document reference no.').fill(privateReference);
    await reviewForm.getByRole('button', { name: 'Verify' }).click();
    await expect(reviewForm.getByText('verified', { exact: true })).toBeVisible();
    const reviewedResponse = await page.reload();
    expect(await reviewedResponse!.text()).not.toContain(privateReference);
    await decision.getByText('Document information', { exact: true }).click();
    await expect(decision.getByText('Reviewed by platform', { exact: true })).toBeVisible();
    const form = page.getByRole('region', { name: 'Site visit or callback' });
    const draft = decision.getByRole('button', { name: 'Questions before visiting' });
    const notes = form.getByRole('textbox', { name: 'Notes or questions' });
    const enquiries = () => buyerApi.from('enquiries').select('original_terms,contact_shared_at').eq('property_id', listing.id);
    await draft.click();
    await expect(notes).toHaveValue(/applicable|activity/);
    await form.getByRole('button', { name: 'Discard draft' }).click();
    await expect(notes).toHaveValue('');
    expect((await enquiries()).data).toEqual([]);
    await draft.click();
    await notes.fill('Please confirm access for the proposed activity.');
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
    const original = (await enquiries()).data;
    expect(original).toHaveLength(1);
    expect(original?.[0].original_terms.land).toMatchObject({ price: { amount: '20000' }, upfront: { amount: '600000' } });
    expect(original?.[0].contact_shared_at).toBeTruthy();

    const fresh = await signedIn(browser, baseURL, buyer.email);
    try {
      await fresh.page.goto(url);
      const oldForm = fresh.page.getByRole('region', { name: 'Site visit or callback' });
      await oldForm.getByRole('combobox', { name: /^Request type/ }).selectOption('callback');
      await oldForm.getByRole('textbox', { name: 'Notes or questions' }).fill('Can you confirm the new asking basis?');
      await oldForm.getByRole('checkbox').check();
      await post.goto(`/dashboard/edit/${listing.id}`);
      await expect(post.getByLabel('Offered area', { exact: true })).toHaveValue('2400');
      await post.getByLabel('Land asking amount (₹)', { exact: true }).fill('21000');
      post.once('dialog', (dialog) => dialog.accept());
      await post.getByRole('button', { name: 'Save changes' }).click();
      await expect(post).toHaveURL(/\/dashboard\/seller$/);
      await publish(reviewer.page, listing.id);
      await oldForm.getByRole('button', { name: 'Request a callback' }).click();
      await expect(oldForm.getByRole('alert')).toContainText(/terms.*changed/i);
      await expect(oldForm.getByRole('checkbox')).not.toBeChecked();
      await expect(oldForm.getByText('₹5,10,00,000', { exact: true })).toBeVisible();
      await fresh.page.goto('/dashboard/buyer');
      await expect(fresh.page.getByText('₹4,86,00,000', { exact: true }).first()).toBeVisible();
      expect((await enquiries()).data).toEqual(original);
    } finally {
      await fresh.context.close();
    }
  } finally {
    try {
      if (originalCollection === false) {
        await reviewer.page.goto('/admin/settings');
        await collect.uncheck();
        await reviewer.page.getByRole('button', { name: 'Save settings' }).click();
        await expect.poll(async () => (await service.from('site_settings').select('value').eq('key', 'features').single()).data?.value.collectDocuments)
          .toBe(false);
        if (originalFeatures.data) {
          expect((await service.from('site_settings').upsert(originalFeatures.data)).error).toBeNull();
        } else {
          assertSafeToRunLive();
          const { container } = JSON.parse(readFileSync(`.supabase-local/${phase}/plotss-local.json`, 'utf8'));
          execFileSync('docker', ['exec', '-i', container, 'psql', '-XqAt', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], {
            input: "delete from public.site_settings where key = 'features';",
            stdio: ['pipe', 'pipe', 'pipe'],
          });
        }
      }
    } finally {
      await Promise.all([sellerSession, buyerSession, reviewer].map(({ context }) => context.close()));
    }
  }
});

test('industrial search and map page the whole inventory and comparison preserves lease, sale and local units', async ({ browser, baseURL }) => {
  const service = agencyService();
  const owner = await localAgencyAccount('Industrial discovery fixture owner');
  const [city, category] = await Promise.all([
    service.from('cities').select('id,name').eq('slug', 'noida').single(),
    service.from('categories').select('id').eq('slug', 'industrial').single(),
  ]);
  if (!city.data || !category.data) throw new Error('Missing local industrial search references.');
  const prefix = `phase1b-noida-${randomUUID().slice(0, 8)}`;
  const sale: IndustrialLand = {
    offered: { value: '2400', unit: 'sqm' }, price: { basis: 'per_unit', unit: 'sqm', amount: '20000' },
    frontage: { value: '36', unit: 'm' }, approach: { value: '7.5', unit: 'm' }, layout: 'Single contiguous parcel', tenure: 'Freehold',
  };
  const lease: IndustrialLand = {
    offered: { value: '1000', unit: 'sqyd' }, price: { basis: 'total', amount: '1200000', period: 'year' },
    frontage: { value: '40', unit: 'm' }, approach: { value: '9', unit: 'm' }, layout: 'Separate parcels',
    largest: { value: '550', unit: 'sqm' }, shape: 'Irregular', tenure: 'Leasehold',
    recurring: { status: 'stated', amount: '10000', payer: 'buyer', period: 'month' },
    deposit: { status: 'stated', amount: '300000', payer: 'buyer' }, upfront: { status: 'stated', amount: '0' },
  };
  const local: IndustrialLand = { offered: { value: '7.125', unit: 'local', localLabel: 'bigha' }, price: { basis: 'total', amount: '25000000' } };
  const fixtures = [...Array.from({ length: 25 }, () => sale), lease, local, null];
  const rows = fixtures.map((facts, index) => ({
    id: randomUUID(), slug: `${prefix}-${index}`, title: `Synthetic industrial ${index} ${prefix}`, owner_id: owner.id,
    status: 'live', listing_type: index === 25 ? 'lease' : 'sale', price: facts === sale ? 48000000 : Number(facts?.price.amount ?? 15000000),
    area_value: Number(facts?.offered.value ?? 1), area_unit: facts?.offered.unit ?? 'acre', asking_basis: 'total',
    billing_period: facts?.price.period ?? null, category_id: category.data!.id, city_id: city.data!.id,
    created_at: new Date(Date.UTC(2026, 0, 30 - index)).toISOString(), lat: 28.543219 + (index % 8) / 50, lng: 77.345678 + (index % 7) / 50,
    details: facts ? { land_spec: facts, review_note: 'Private synthetic sector reference' } : {},
  }));
  expect((await service.from('properties').insert(rows)).error).toBeNull();
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 900 } });
  await restrictLiveBrowser(context);
  const page = await context.newPage();
  const pages = page.getByRole('navigation', { name: 'Search results pages' });
  const cards = page.locator('[id^="search-card-"]:visible');
  const visible = () => cards.locator(`a[href^="/listing/${prefix}"]`).evaluateAll(
    (links) => [...new Set(links.map((link) => link.getAttribute('href')))].sort(),
  );
  try {
    const params = new URLSearchParams({ city: city.data.name, category: 'Industrial', landOnly: '1', minPlotSqm: '800', minApproach: '7.5', sort: 'newest' });
    const response = await page.goto(`/search?${params}`);
    expect(response?.ok()).toBe(true);
    expect(await response!.text()).not.toMatch(/land_spec|Private synthetic sector reference|28\.543219/);
    await expect(pages.getByText('Page 1 of 2', { exact: true })).toBeVisible();
    const first = await visible();
    expect(first).toHaveLength(24);
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    const drawer = page.locator('.overflow-y-auto').filter({ has: page.getByRole('button', { name: 'Close filters' }) });
    await drawer.getByText('Industrial plot filters', { exact: true }).click();
    await drawer.getByLabel('Minimum narrowest approach (m)', { exact: true }).fill('9');
    await drawer.getByRole('button', { name: /Apply Filters/ }).click();
    await expect(page).toHaveURL(/minApproach=9/);
    await expect.poll(visible).toEqual([`/listing/${rows[25].slug}`]);
    await page.goto(`/search?${params}`);
    await page.getByRole('link', { name: 'Next page' }).click();
    await expect(pages.getByText('Page 2 of 2', { exact: true })).toBeVisible();
    const second = await visible();
    expect(second).toContain(`/listing/${rows[25].slug}`);
    expect([...first, ...second].sort()).toEqual(rows.slice(0, 26).map((row) => `/listing/${row.slug}`).sort());
    await page.goBack();
    await expect.poll(visible).toEqual(first);
    await page.getByRole('link', { name: 'Next page' }).click();
    await expect(pages.getByText('Page 2 of 2', { exact: true })).toBeVisible();
    const [mapResponse] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/marketplace-search') && r.request().postDataJSON().viewport),
      page.getByRole('button', { name: 'Map View', exact: true }).click(),
    ]);
    const summary = await mapResponse.json();
    expect(summary.total).toBe(26);
    expect(summary.points.reduce((sum: number, point: { count: number }) => sum + point.count, 0)).toBe(26);
    const mapRegion = page.getByLabel('Map of matching listings');
    await expect(mapRegion).toHaveAttribute('tabindex', '0');
    const { west } = mapResponse.request().postDataJSON().viewport;
    const [moved] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/marketplace-search') && r.request().postDataJSON().viewport?.west > west),
      mapRegion.press('ArrowRight'),
    ]);
    expect((await moved.json()).total).toBe(26);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/search?${params}&page=2`);
    for (let index = 0; index < 2; index++) await cards.nth(index).getByRole('button', { name: /compare/i }).click();
    await page.getByRole('button', { name: /Compare Now/ }).click();
    const comparison = page.getByRole('dialog', { name: 'Compare listings' });
    await expect(comparison.getByText('₹1,10,000', { exact: true })).toBeVisible();
    await expect(comparison.getByText('₹3,00,000', { exact: true })).toBeVisible();
    await expect(comparison.getByText(/836.12736 m²/)).toBeVisible();
    await comparison.getByLabel('Minimum contiguous area (m²)', { exact: true }).fill('600');
    await expect(comparison.getByText(/Contiguous area is 50 m² short/)).toBeVisible();
    await comparison.getByLabel('Maximum budget (₹)', { exact: true }).fill('48500000');
    await expect(comparison.getByText('Budget basis differs from this offer')).toBeVisible();
    await page.goto(`/listing/${rows[26].slug}`);
    await expect(page.getByRole('region', { name: 'Before you visit' }).getByText(/7.125 bigha.*standard-unit equivalent needs confirmation/)).toBeVisible();
    await page.goto(`/listing/${rows[27].slug}`);
    await expect(page.getByRole('heading', { name: rows[27].title, exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Before you visit' })).toHaveCount(0);
    await page.goto(`/search?${params}&landTenure=Leasehold&minFrontage=40`);
    await expect.poll(visible).toEqual([`/listing/${rows[25].slug}`]);
    await page.goto(`/search?${params}&landTenure=Leasehold&minFrontage=42`);
    await expect(cards).toHaveCount(0);
  } finally {
    await context.close();
    expect((await service.from('properties').delete().in('id', rows.map(({ id }) => id)).eq('owner_id', owner.id)).error).toBeNull();
    expect((await service.auth.admin.deleteUser(owner.id)).error).toBeNull();
  }
});

test('industrial agency inventory guards and assigned visit survive handoff and close exactly once', async ({ browser, baseURL }) => {
  const service = agencyService();
  const [owner, editor, assigned, outsider, buyer, admin] = await Promise.all([
    localAgencyAccount('Industrial agency owner'), localAgencyAccount('Industrial inventory editor'), localAgencyAccount('Industrial assigned agent'),
    localAgencyAccount('Industrial outside agency'), localAgencyAccount('Industrial visit buyer'), localAgencyAccount('Industrial agency reviewer'),
  ]);
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', admin.id)).error).toBeNull();
  expect((await service.from('profiles').update({ phone: '+12025550127' }).eq('id', buyer.id)).error).toBeNull();
  const adminApi = await userApi(admin.email);
  const agency = await createTeam('Synthetic industrial agency', owner.id, adminApi);
  await createTeam('Synthetic outside industrial agency', outsider.id, adminApi);
  for (const [actor, inventory] of [[editor, true], [assigned, false]] as const) {
    expect((await service.from('account_capabilities').update({ broker_id: agency, is_broker_staff: true, agency_inventory: inventory,
      agency_status: 'active', agency_role: 'staff' }).eq('user_id', actor.id)).error).toBeNull();
  }
  const category = await service.from('categories').select('id').eq('slug', 'industrial').single();
  const city = await service.from('cities').select('id').eq('slug', 'ghaziabad').single();
  const slug = `phase1b-agency-${randomUUID()}`;
  const title = `Synthetic agency plot ${slug.slice(-8)}`;
  const facts: IndustrialLand = { offered: { value: '2400.123456', unit: 'sqm' }, price: { basis: 'total', amount: '48000000' },
    layout: 'Single contiguous parcel', frontage: { value: '36', unit: 'm' } };
  const listing = await service.from('properties').insert({
    title, slug, category_id: category.data!.id, city_id: city.data!.id, broker_id: agency, owner_id: owner.id, status: 'live',
    price: 48000000, listing_type: 'sale', asking_basis: 'total', area_value: 2400.123456, area_unit: 'sqm', details: { land_spec: facts },
  }).select('id').single();
  expect(listing.error).toBeNull();
  const id = listing.data!.id;
  const editPath = `/dashboard/edit/${id}`;
  expect((await service.from('listing_contacts').insert({ property_id: id, name: 'Synthetic industrial owner', phone: '+919876500124' })).error).toBeNull();
  const fileKey = `${owner.id}/phase1b-${randomUUID()}.pdf`;
  expect((await service.storage.from('listing-docs').upload(fileKey, Buffer.from('%PDF-1.4\n% Synthetic plot\n%%EOF\n'),
    { contentType: 'application/pdf' })).error).toBeNull();
  expect((await service.from('verification_documents').insert({ property_id: id, doc_type: 'Site plan', file_url: fileKey, status: 'verified' })).error).toBeNull();
  const [ownerApi, editorApi, assignedApi, outsiderApi, buyerApi] = await Promise.all([owner, editor, assigned, outsider, buyer].map((account) => userApi(account.email)));
  const sessions = await Promise.all([owner, editor, assigned, outsider, buyer, admin].map((account, index) =>
    signedIn(browser, baseURL, account.email, index === 2 || index === 4 ? 390 : 1440)));
  const [ownerPage, editorPage, assignedPage, outsiderPage, buyerPage, adminPage] = sessions.map((session) => session.page);
  try {
    await editorPage.goto('/dashboard/broker');
    const row = editorPage.locator('div.py-4').filter({ has: editorPage.getByRole('heading', { name: title, exact: true }) });
    await row.getByRole('link', { name: 'Edit listing' }).click();
    await expect(editorPage).toHaveURL(new RegExp(editPath + '$'));
    await editorPage.getByText('Road and vehicle access', { exact: true }).click();
    await editorPage.getByLabel('Narrowest approach width', { exact: true }).fill('7.5');
    editorPage.once('dialog', (dialog) => dialog.accept());
    await editorPage.getByRole('button', { name: 'Save changes' }).click();
    await expect(editorPage).toHaveURL(/\/dashboard\/broker$/);
    const edited = await service.from('properties').select('status,details,terms_version').eq('id', id).single();
    expect(edited.data).toMatchObject({ status: 'pending', details: { land_spec: { offered: { value: '2400.123456' }, approach: { value: '7.5' } } } });
    for (const [restricted, api] of [[assignedPage, assignedApi], [outsiderPage, outsiderApi]] as const) {
      await restricted.goto(editPath);
      await expect(restricted.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
      expect((await api.from('properties').update({ details: { land_spec: facts } }).eq('id', id)).error?.code).toBe('42501');
      expect((await api.rpc('marketplace_save_industrial_land', { actor: owner.id, listing: id,
        attempt: null, data: { details: { land_spec: facts } }, phone: '' })).error).not.toBeNull();
      expect((await api.storage.from('listing-docs').download(fileKey)).error).not.toBeNull();
    }
    expect((await editorApi.storage.from('listing-docs').download(fileKey)).error).toBeNull();
    await publish(adminPage, id);
    await buyerPage.goto(`/listing/${slug}`);
    const beforeVisit = buyerPage.getByRole('region', { name: 'Before you visit' });
    await beforeVisit.getByText('Document information', { exact: true }).click();
    await expect(beforeVisit.getByText(phase === 'phase1b' ? 'Reviewed by platform' : 'Evidence supplied', { exact: true })).toBeVisible();
    const date = indiaVisitInput(new Date(Date.now() + 3 * 86_400_000).toISOString()).date;
    const starts = visitInstant(date, '10:00')!, ends = visitInstant(date, '11:00')!;
    const note = `Synthetic agency visit ${slug.slice(-8)}`;
    const visit = buyerPage.getByRole('region', { name: 'Site visit or callback' });
    await visit.getByLabel('Visit date', { exact: true }).fill(date);
    await visit.getByLabel('Start time (IST)', { exact: true }).fill('10:00');
    await visit.getByLabel('End time (IST)', { exact: true }).fill('11:00');
    await visit.getByRole('textbox', { name: 'Notes or questions' }).fill(note);
    await visit.getByRole('checkbox').check();
    await visit.getByRole('button', { name: 'Request a visit', exact: true }).click();
    await expect(visit.getByRole('status')).toContainText('Waiting for confirmation');
    const savedVisit = await buyerApi.from('enquiries').select('id').eq('property_id', id).single();
    expect(savedVisit.error).toBeNull();
    const lead = savedVisit.data!.id;
    await ownerPage.goto('/dashboard/broker');
    const leadCard = ownerPage.getByRole('listitem').filter({ hasText: note });
    await leadCard.getByLabel('Responsible teammate').selectOption(assigned.id);
    await leadCard.getByRole('button', { name: 'Save assignment' }).click();
    await expect(leadCard.getByText('Responsible: Industrial assigned agent')).toBeVisible();
    await assignedPage.goto('/dashboard/broker');
    const assignedCard = assignedPage.getByRole('listitem').filter({ hasText: note });
    await assignedCard.getByRole('button', { name: 'Confirm requested time' }).click();
    await expect(assignedCard.getByText('Confirmed', { exact: true })).toBeVisible();
    await ownerPage.reload();
    await leadCard.getByLabel('Responsible teammate').selectOption(editor.id);
    await leadCard.getByRole('button', { name: 'Save assignment' }).click();
    await expect(leadCard.getByText('Responsible: Industrial inventory editor')).toBeVisible();
    expect((await assignedApi.from('enquiries').select('id').eq('id', lead)).data).toEqual([]);
    expect((await ownerApi.rpc('agency_change_membership', { target: editor.id, operation: 'revoke' })).error).toBeNull();
    expect((await editorApi.storage.from('listing-docs').download(fileKey)).error).not.toBeNull();
    expect((await editorApi.from('enquiries').select('id').eq('id', lead)).data).toEqual([]);
    await editorPage.goto(editPath);
    await expect(editorPage.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
    await ownerPage.reload();
    await expect(leadCard.getByText('Responsible: Unassigned (owner queue)')).toBeVisible();
    const ownerRow = ownerPage.locator('div.py-4').filter({ has: ownerPage.getByRole('heading', { name: title, exact: true }) });
    ownerPage.once('dialog', (dialog) => dialog.accept());
    await ownerRow.getByRole('button', { name: 'Mark as sold', exact: true }).click();
    await expect(ownerRow.getByText('Sold', { exact: true }).first()).toBeVisible();
    await buyerPage.goto('/dashboard/buyer');
    const history = buyerPage.locator('#enquiries').getByRole('listitem').filter({ hasText: title }).first();
    await expect(history.getByText('Cancelled', { exact: true }).first()).toBeVisible();
    await expect(history.getByRole('list', { name: 'Visit history' }).getByRole('listitem').filter({ hasText: 'Cancelled' })).toHaveCount(1);
    const saved = await buyerApi.from('enquiries').select('visit_state,requested_start,requested_end,assignee_id,original_terms').eq('id', lead).single();
    expect(saved.data).toMatchObject({ visit_state: 'cancelled', assignee_id: null, original_terms: { land: { offered: { value: '2400.123456' } } } });
    expect(new Date(saved.data!.requested_start).toISOString()).toBe(starts);
    expect(new Date(saved.data!.requested_end).toISOString()).toBe(ends);
  } finally {
    await Promise.all(sessions.map(({ context }) => context.close()));
  }
});
