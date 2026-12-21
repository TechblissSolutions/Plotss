import { expect, test, type Browser } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { LIVE_ENABLED, TEST_PASSWORD, liveServiceClient, localPublicClient, restrictLiveBrowser, signInLiveBrowser, type LiveSeed, marketplacePhase, agencyPhase } from './support/live-db';

test.skip(!LIVE_ENABLED, 'Requires the owned Phase 0A Supabase stack.');
test.setTimeout(120_000);
test.use({ actionTimeout: 15_000, navigationTimeout: 20_000 });
test.beforeEach(async ({ context }) => restrictLiveBrowser(context));

const authDir = path.join(__dirname, '.auth');
const seed = (): LiveSeed => JSON.parse(readFileSync(path.join(authDir, 'live-seed.json'), 'utf8'));

function account(fixtures: LiveSeed, key: string) {
  const user = fixtures.users.find((item) => item.key === key);
  if (!user) throw new Error(`Missing synthetic ${key} fixture.`);
  return user;
}

async function browserSession(browser: Browser, baseURL: string | undefined, role: string) {
  const context = await browser.newContext({ baseURL, storageState: path.join(authDir, `live-${role}.json`) });
  await restrictLiveBrowser(context);
  return context;
}

async function apiSession(email: string) {
  const client = localPublicClient();
  const { error } = await client.auth.signInWithPassword({ email, password: TEST_PASSWORD });
  expect(error).toBeNull();
  return client;
}

test('seller submission, admin approval and buyer enquiry survive a fresh page load', async ({ browser, baseURL, page }) => {
  const fixtures = seed();
  const svc = liveServiceClient();
  const seller = await browserSession(browser, baseURL, 'seller');
  const buyer = await browserSession(browser, baseURL, 'buyer');
  const admin = await browserSession(browser, baseURL, 'admin');
  try {
    const submit = await seller.newPage();
    const location = 'Phase 0A Test Market';
    await submit.goto('/post-listing');
    await submit.getByRole('spinbutton', { name: 'Area *', exact: true }).fill('3.5');
    await submit.getByPlaceholder('e.g. 4.8', { exact: true }).filter({ visible: true }).fill('4.8');
    const next = submit.getByRole('button', { name: 'Next step' });
    await next.click();
    await submit.locator('select:visible').filter({ has: submit.locator('option', { hasText: 'Select city' }) }).selectOption({ index: 1 });
    await submit.getByPlaceholder('e.g. Chakan Phase II').filter({ visible: true }).fill(location);
    await next.click();
    const photos = submit.getByRole('heading', { name: /: Photos$/ });
    const documents = submit.getByRole('heading', { name: /: Documents$/ });
    await expect(photos.or(documents)).toBeVisible();
    if (await documents.isVisible()) await next.click();
    await expect(photos).toBeVisible();
    let failedFolder = '';
    if (marketplacePhase) {
      const sample = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jr1kAAAAASUVORK5CYII=', 'base64');
      await submit.locator('input[type=file][multiple]').setInputFiles(['front.png', 'entry.png'].map((name) => ({
        name, mimeType: 'image/png', buffer: sample,
      })));
      await expect(submit.getByRole('img', { name: 'front.png', exact: true })).toBeVisible();
      let uploads = 0;
      await submit.route('**/storage/v1/object/listing-photos/**', async (route) => {
        if (route.request().method() !== 'POST' || ++uploads !== 2) return route.fallback();
        const path = new URL(route.request().url()).pathname.split('/listing-photos/')[1];
        failedFolder = path.slice(0, path.lastIndexOf('/'));
        await route.fulfill({ status: 503, json: { message: 'Synthetic local upload interruption' } });
      });
    }
    await next.click();
    await submit.locator('textarea:visible').nth(1).fill('Synthetic land listing for the local database verification.');
    await next.click();
    await submit.getByPlaceholder('10-digit mobile number').filter({ visible: true }).fill('9988776655');
    const submitForReview = submit.getByRole('button', { name: 'Submit for review', exact: true });
    await expect(submitForReview, 'The local seller is still signed in at the contact step').toBeVisible();
    await submitForReview.click();
    if (marketplacePhase) {
      await expect(submit.getByRole('alert').filter({ hasText: 'Photo upload failed' })).toBeVisible();
      expect(failedFolder).toMatch(new RegExp(`^${account(fixtures, 'seller').id}/listing-[a-f0-9-]{36}$`));
      const folder = await svc.storage.from('listing-photos').list(failedFolder);
      expect(folder.error).toBeNull();
      expect(folder.data).toEqual([]);
      const incomplete = await svc.from('properties').select('id').eq('owner_id', account(fixtures, 'seller').id).eq('micro_market', location);
      expect(incomplete.error).toBeNull();
      expect(incomplete.data).toEqual([]);
      await expect(submit.getByPlaceholder('10-digit mobile number').filter({ visible: true })).toHaveValue('9988776655');
      await submit.getByRole('button', { name: 'Submit for review', exact: true }).click();
    }
    await expect(submit.getByRole('heading', { name: 'Submitted for review' })).toBeVisible();

    const { data: listing, error } = await svc.from('properties').select('id,slug,title,status,gallery')
      .eq('owner_id', account(fixtures, 'seller').id).eq('micro_market', location).single();
    expect(error).toBeNull();
    if (!listing) throw new Error('The wizard did not create a listing.');
    expect(listing.status).toBe('pending');
    if (marketplacePhase) {
      expect(listing.gallery).toHaveLength(2);
      expect(listing.gallery.every((url: string) => !url.includes(failedFolder))).toBe(true);
    }
    const url = `/listing/${listing.slug}`;
    await page.goto(url);
    await expect(page.locator('#property-detail-page')).toHaveCount(0);

    const buyerPage = await buyer.newPage();
    await buyerPage.goto('/admin/listings');
    await expect(buyerPage).not.toHaveURL(/\/admin/);

    const queue = await admin.newPage();
    const queueResponse = await queue.goto('/admin/listings?status=pending', { waitUntil: 'commit' });
    expect(queueResponse?.status(), 'Approval queue document HTTP status').toBe(200);
    await expect(queue.getByRole('heading', { name: 'Approval queue', exact: true })).toBeVisible();
    const listingTitle = queue.getByRole('heading', { name: listing.title, exact: true });
    const card = queue.locator('section:visible').filter({ has: queue.locator(`input[name="id"][value="${listing.id}"]`) });
    await expect(listingTitle, 'Submitted listing appears in the pending approval queue').toBeVisible();
    await expect(card).toHaveCount(1);
    await card.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(card).toHaveCount(0);
    await page.goto(url);
    await expect(page.locator('#property-detail-page:visible')).toHaveCount(1);

    await buyerPage.goto(url);
    const message = 'Phase 0A enquiry for the synthetic seller.';
    const form = buyerPage.locator('#enquiry-schedule-form');
    await form.getByLabel('Start time (IST)').fill('14:00');
    await form.getByLabel('End time (IST)').fill('17:00');
    await form.locator('textarea').fill(message);
    await form.getByRole('checkbox').check();
    await buyerPage.locator('#submit-enquiry-btn').click();
    await expect(form.getByRole('status').filter({ hasText: 'Visit requested. Waiting for confirmation.' })).toBeVisible();

    const buyerApi = await apiSession(account(fixtures, 'buyer').email);
    const { data: enquiry, error: enquiryError } = await buyerApi.from('enquiries').select('*')
      .eq('property_id', listing.id).eq('kind', 'enquiry').single();
    expect(enquiryError).toBeNull();
    expect(enquiry?.message).toBe(message);

    await submit.goto('/dashboard/seller');
    await expect(submit.locator('#leads').getByText(message, { exact: true })).toBeVisible();
    const reloaded = await submit.reload({ waitUntil: 'commit' });
    expect(reloaded?.ok()).toBe(true);
    await expect(submit.locator('#leads').getByText(message, { exact: true })).toBeVisible();
    if (marketplacePhase) {
      expect(enquiry?.visit_state).toBe('requested');
      expect(new Date(enquiry.requested_start).toISOString()).toContain('T08:30:00.000Z');
      expect(enquiry?.original_terms.amount).toBe(48000000);
      const lead = submit.getByRole('listitem').filter({ hasText: message });
      await lead.getByRole('button', { name: 'Confirm requested time' }).click();
      await expect(lead.getByText('Confirmed', { exact: true })).toBeVisible();
      await submit.goto(`/dashboard/edit/${listing.id}`);
      await submit.getByLabel(/^Price/).fill('5.9');
      submit.once('dialog', (dialog) => dialog.accept());
      await submit.getByRole('button', { name: 'Save changes' }).click();
      await expect(submit).toHaveURL(/\/dashboard\/seller$/);
      await queue.goto('/admin/listings?status=pending');
      await card.getByRole('button', { name: 'Publish', exact: true }).click();
      await expect(card).toHaveCount(0);
      await buyerPage.goto('/dashboard/buyer#enquiries');
      const history = buyerPage.locator('#enquiries').getByRole('listitem').filter({ hasText: listing.title }).first();
      await expect(history.getByText(/Availability needs reconfirmation/).first()).toBeVisible();
      await expect(history.getByText(/Original asking terms.*48,000,000|Original asking terms.*4,80,00,000/)).toBeVisible();
      await expect(history.getByText(/Current asking terms.*59,000,000|Current asking terms.*5,90,00,000/)).toBeVisible();
      const listingCard = submit.getByRole('article').filter({ hasText: listing.title });
      await submit.reload();
      submit.once('dialog', (dialog) => dialog.accept());
      await listingCard.getByRole('button', { name: 'Mark as sold' }).click();
      await expect.poll(async () => (await buyerApi.from('enquiries').select('visit_state').eq('id', enquiry.id).single()).data?.visit_state).toBe('cancelled');
      await buyerPage.reload({ waitUntil: 'domcontentloaded' });
      await expect(history.getByText('Cancelled', { exact: true })).toBeVisible();
      await page.goto(url);
      await expect(page.locator('#property-detail-page')).toHaveCount(0);
    }
  } finally {
    await Promise.all([seller.close(), buyer.close(), admin.close()]);
  }
});

test('public blog renders against the guarded database', async ({ page }) => {
  const response = await page.goto('/blog', { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByText('Supabase is unavailable or the Phase 0A migration is missing.', { exact: true })).toHaveCount(0);
});

test('agency edit access is scoped to the active membership and revoked in an existing session', async ({ browser, baseURL }) => {
  const fixtures = seed();
  const svc = liveServiceClient();
  const first = fixtures.properties.find((item) => item.brokerId === fixtures.clients[0].id);
  const second = fixtures.properties.find((item) => item.brokerId === fixtures.clients[1].id);
  if (!first || !second) throw new Error('Missing synthetic agency listings.');
  const staffA = await browser.newContext({ baseURL });
  const staffB = await browser.newContext({ baseURL });
  try {
    await Promise.all([restrictLiveBrowser(staffA), restrictLiveBrowser(staffB)]);
    const a = await staffA.newPage();
    const b = await staffB.newPage();
    await Promise.all([
      signInLiveBrowser(a, account(fixtures, 'broker-a').email),
      signInLiveBrowser(b, account(fixtures, 'broker-b').email),
    ]);
    const edit = (id: string) => `/dashboard/edit/${id}`;
    const { data: settings, error: settingsError } = await svc.from('site_settings')
      .select('value').eq('key', 'features').maybeSingle();
    expect(settingsError).toBeNull();
    if (settings?.value?.brokers !== true) {
      await a.goto('/dashboard/broker');
      await expect(a).toHaveURL(agencyPhase ? /\/dashboard\/broker$/ : /\/dashboard\/buyer$/);
    }
    await a.goto(edit(first.id));
    await expect(a.getByRole('button', { name: 'Save changes' })).toBeVisible();
    await b.goto(edit(second.id));
    await expect(b.getByRole('button', { name: 'Save changes' })).toBeVisible();
    await a.goto(edit(second.id));
    await expect(a.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
    await a.goto(edit(first.id));
    await expect(a.getByRole('button', { name: 'Save changes' })).toBeVisible();

    const { error: pendingError } = await svc.from('properties').update({ status: 'pending' }).in('id', [first.id, second.id]);
    expect(pendingError).toBeNull();
    const [firstApi, secondApi] = await Promise.all([
      apiSession(account(fixtures, 'broker-a').email), apiSession(account(fixtures, 'broker-b').email),
    ]);
    const [firstRows, secondRows] = await Promise.all([
      firstApi.from('properties').select('id').in('id', [first.id, second.id]),
      secondApi.from('properties').select('id').in('id', [first.id, second.id]),
    ]);
    expect(firstRows.error).toBeNull();
    expect(secondRows.error).toBeNull();
    expect(firstRows.data).toEqual([{ id: first.id }]);
    expect(secondRows.data).toEqual([{ id: second.id }]);

    const { error } = await svc.from('account_capabilities').update({ is_broker_staff: false, broker_id: null })
      .eq('user_id', account(fixtures, 'broker-a').id);
    expect(error).toBeNull();
    await a.reload();
    await expect(a.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
    const revoked = await firstApi.from('properties').select('id').eq('id', first.id);
    expect(revoked.error).toBeNull();
    expect(revoked.data).toEqual([]);
  } finally {
    await Promise.all([staffA.close(), staffB.close()]);
  }
});

test('signup preserves contact phone and real Storage keeps documents private', async () => {
  const fixtures = seed();
  const seller = account(fixtures, 'seller');
  const buyer = account(fixtures, 'buyer');
  const staffA = account(fixtures, 'broker-a');
  const staffB = account(fixtures, 'broker-b');
  const svc = liveServiceClient();
  const restored = await svc.from('account_capabilities').update({ is_broker_staff: true, broker_id: fixtures.clients[0].id })
    .eq('user_id', staffA.id);
  expect(restored.error).toBeNull();
  const [sellerApi, buyerApi, staffAApi, staffBApi, adminApi] = await Promise.all([
    apiSession(seller.email), apiSession(buyer.email), apiSession(staffA.email), apiSession(staffB.email),
    apiSession(account(fixtures, 'admin').email),
  ]);
  const { data: profile, error: profileError } = await buyerApi.from('profiles').select('phone,role').eq('id', buyer.id).single();
  const { data: caps, error: capabilityError } = await buyerApi.from('account_capabilities')
    .select('can_buy,can_sell,is_broker_staff').eq('user_id', buyer.id).single();
  expect(profileError).toBeNull();
  expect(capabilityError).toBeNull();
  expect(profile).toEqual({ phone: '+911234567890', role: 'buyer' });
  expect(caps).toEqual({ can_buy: true, can_sell: false, is_broker_staff: false });
  const { data: auth, error: authError } = await svc.auth.admin.getUserById(buyer.id);
  expect(authError).toBeNull();
  expect(auth.user?.id).toBe(buyer.id);
  expect(Boolean(auth.user?.phone_confirmed_at)).toBe(false);

  const key = `${seller.id}/phase0a-private.pdf`;
  const agencyKey = `${staffA.id}/phase0a-agency-private.pdf`;
  const content = Buffer.from('%PDF-1.4\n% Phase 0A synthetic fixture\n%%EOF\n');
  const ownerDocs = sellerApi.storage.from('listing-docs');
  const photoKey = `${seller.id}/phase0a-photo.png`;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jr1kAAAAASUVORK5CYII=', 'base64');
  const ownerPhotos = sellerApi.storage.from('listing-photos');
  try {
    const { error: uploadDoc } = await ownerDocs.upload(key, content, { contentType: 'application/pdf' });
    expect(uploadDoc).toBeNull();
    const denied = await buyerApi.storage.from('listing-docs').createSignedUrl(key, 30);
    expect(denied.data === null && Boolean(denied.error)).toBe(true);
    const adminRead = await adminApi.storage.from('listing-docs').download(key);
    expect(adminRead.error).toBeNull();
    const signed = await ownerDocs.createSignedUrl(key, 30);
    if (!signed.data) throw new Error('The owner could not sign a private document.');
    const download = await fetch(signed.data.signedUrl);
    expect(download.ok).toBe(true);
    expect(Buffer.from(await download.arrayBuffer()).equals(content)).toBe(true);

    const { error: uploadPhoto } = await ownerPhotos.upload(photoKey, png, { contentType: 'image/png' });
    expect(uploadPhoto).toBeNull();
    const photo = await fetch(ownerPhotos.getPublicUrl(photoKey).data.publicUrl);
    expect(photo.ok).toBe(true);
    expect(Buffer.from(await photo.arrayBuffer()).equals(png)).toBe(true);

    const staffDocs = staffAApi.storage.from('listing-docs');
    const agencyUpload = await staffDocs.upload(agencyKey, content, { contentType: 'application/pdf' });
    expect(agencyUpload.error).toBeNull();
    expect((await staffDocs.download(agencyKey)).error).toBeNull();
    const crossAgency = await staffBApi.storage.from('listing-docs').download(agencyKey);
    expect(crossAgency.data === null && Boolean(crossAgency.error)).toBe(true);
    const suspended = await svc.from('profiles').update({ suspended_at: new Date().toISOString() }).eq('id', staffA.id);
    expect(suspended.error).toBeNull();
    const afterSuspension = await staffDocs.download(agencyKey);
    expect(afterSuspension.data === null && Boolean(afterSuspension.error)).toBe(true);
  } finally {
    const [docs, photos] = await Promise.all([
      svc.storage.from('listing-docs').remove([key, agencyKey]),
      svc.storage.from('listing-photos').remove([photoKey]),
    ]);
    expect(docs.error).toBeNull();
    expect(photos.error).toBeNull();
  }
});
