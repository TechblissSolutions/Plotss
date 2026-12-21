import { clerk, clerkSetup, setupClerkTestingToken } from '@clerk/testing/playwright';
import { createClient } from '@supabase/supabase-js';
import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { getClerkCheckConfig, isSyntheticClerkEmail } from '../config.mjs';
import { assertSafeToRunLive, liveServiceClient, TEST_PASSWORD } from '../../../e2e/support/live-db';

const endpoint = 'http://127.0.0.1:55431';
const config = getClerkCheckConfig();
const email = process.env.PLOTSS_CLERK_TEST_EMAIL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!config || !isSyntheticClerkEmail(email) || !key || process.env.NEXT_PUBLIC_SUPABASE_URL !== endpoint) {
  throw new Error('The approved development credentials, synthetic test account and guarded local API are required.');
}

test.beforeAll(async () => {
  await clerkSetup({ publishableKey: config.publishableKey });
});
test.describe.configure({ mode: 'serial' });
let newBuyerAccount: string;
const legacyFixtureEmail = 'phase0b2-legacy-link@example.com';

function execOwnedSql(input: string) {
  assertSafeToRunLive();
  const { container } = JSON.parse(readFileSync('.supabase-local/phase0b2/plotss-local.json', 'utf8'));
  execFileSync('docker', ['exec', '-i', container, 'psql', '-Xq', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], {
    input, stdio: ['pipe', 'pipe', 'pipe'],
  });
}

async function signIn(page: Page) {
  await setupClerkTestingToken({ page });
  await page.goto('/login');
  await waitForClerk(page);
  await expect(page.locator('input[name="identifier"]')).toBeVisible();
  await clerk.signIn({ page, signInParams: { strategy: 'email_code', identifier: email! } });
  await expect(page.getByRole('heading', { name: /^(Set up your Plotss account|Buyer dashboard|Seller dashboard)$/ })).toBeVisible({ timeout: 25_000 });
}

async function waitForClerk(page: Page) {
  await page.waitForFunction(() => window.Clerk?.loaded === true, undefined, { timeout: 30_000 });
}

async function clerkDataApi(page: Page) {
  await waitForClerk(page);
  const token = await page.evaluate(async () => (await window.Clerk?.session?.getToken()) ?? null);
  if (!token) throw new Error('The real Clerk session token was unavailable.');
  return createClient(endpoint, key!, { accessToken: async () => token });
}

test('real Clerk development buyer, local Data API and Storage, refresh, new tab and logout', async ({ page, context }) => {
  await signIn(page);
  await expect(page.getByRole('heading', { name: 'Set up your Plotss account' })).toBeVisible();
  const user = await clerkDataApi(page);
  const unlinked = await user.rpc('current_plotss_account');
  expect(unlinked.error?.code ?? null, 'The native Data API accepted the real Clerk session').toBeNull();
  expect(unlinked.data).toBeNull();
  await page.goto('/admin/listings');
  await expect(page.getByRole('heading', { name: 'Approval queue' })).toHaveCount(0);
  await page.goto('/auth/account');
  await page.getByRole('button', { name: 'Create buyer account' }).click();
  await expect(page).toHaveURL(/\/dashboard\/buyer$/);

  const { data: account, error: identityError } = await user.rpc('current_plotss_account');
  expect(identityError?.code ?? null).toBeNull();
  expect(account).toMatch(/^[a-f0-9-]{36}$/);
  newBuyerAccount = account;
  const { data: profile } = await user.from('profiles').select('id,role').single();
  expect(profile).toEqual({ id: account, role: 'buyer' });
  const { data: capabilities } = await user.from('account_capabilities').select('can_buy,can_sell,is_broker_staff').single();
  expect(capabilities).toEqual({ can_buy: true, can_sell: false, is_broker_staff: false });
  const update = await user.from('profiles').update({ role: 'admin' }).eq('id', account);
  expect(Boolean(update.error)).toBe(true);

  const document = `${account}/phase0b2-${randomUUID()}.pdf`;
  const bytes = Buffer.from('%PDF-1.4\n% Local Clerk verification fixture\n%%EOF\n');
  const anon = createClient(endpoint, key!, { auth: { persistSession: false } });
  try {
    const upload = await user.storage.from('listing-docs').upload(document, bytes, { contentType: 'application/pdf' });
    expect(upload.error?.message ?? null).toBeNull();
    const allowed = await user.storage.from('listing-docs').download(document);
    if (!allowed.data) throw new Error('Clerk owner could not download the private document.');
    expect(Buffer.from(await allowed.data.arrayBuffer()).equals(bytes)).toBe(true);
    const denied = await anon.storage.from('listing-docs').download(document);
    expect(Boolean(denied.error) && denied.data === null).toBe(true);
    const other = await user.storage.from('listing-docs').upload(`${randomUUID()}/other.pdf`, bytes, { contentType: 'application/pdf' });
    expect(Boolean(other.error)).toBe(true);
  } finally {
    const removed = await liveServiceClient().storage.from('listing-docs').remove([document]);
    expect(removed.error?.message ?? null).toBeNull();
  }

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Buyer dashboard' })).toBeVisible();
  const tab = await context.newPage();
  await setupClerkTestingToken({ page: tab });
  await tab.goto('/dashboard/buyer');
  await expect(tab.getByRole('heading', { name: 'Buyer dashboard' })).toBeVisible();
  await waitForClerk(tab);
  const tabApi = await clerkDataApi(tab);
  expect((await tabApi.rpc('current_plotss_account')).data).toBe(account);
  await tab.getByRole('button', { name: 'Sign out' }).click();
  await tab.waitForURL('/');
  await expect.poll(async () => (await tab.request.get('/api/auth/session')).status()).toBe(401);
  await tab.goto('/dashboard/buyer');
  await expect(tab.getByRole('heading', { name: 'Buyer dashboard' })).toHaveCount(0);
});

test('real mobile Clerk session reuses the same linked buyer and refuses seller and admin routes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await expect(page.getByRole('heading', { name: 'Buyer dashboard' })).toBeVisible();
  await waitForClerk(page);
  const mobileApi = await clerkDataApi(page);
  const { data: account, error } = await mobileApi.rpc('current_plotss_account');
  expect(error?.code ?? null).toBeNull();
  expect(account).toMatch(/^[a-f0-9-]{36}$/);
  expect(account).toBe(newBuyerAccount);
  await page.goto('/dashboard/seller');
  await expect(page).toHaveURL(/\/dashboard\/buyer$/);
  await page.goto('/admin/listings');
  await expect(page.getByRole('heading', { name: 'Approval queue' })).toHaveCount(0);
  await page.goto('/dashboard/buyer');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('/');
  await expect.poll(async () => (await page.request.get('/api/auth/session')).status()).toBe(401);
  await page.goto('/dashboard/buyer');
  await expect(page.getByRole('heading', { name: 'Buyer dashboard' })).toHaveCount(0);
});

test('real Clerk and a synthetic local Supabase identity link to the existing seller account', async ({ page }) => {
  await signIn(page);
  await waitForClerk(page);
  const initialApi = await clerkDataApi(page);
  const previous = await initialApi.rpc('current_plotss_account');
  expect(previous.error?.code ?? null).toBeNull();
  if (previous.data) {
    const existingFixture = previous.data;
    const subject = await page.evaluate(() => window.Clerk?.user?.id);
    if (!subject || !/^user_[a-zA-Z0-9]+$/.test(subject) || !/^[a-f0-9-]{36}$/.test(existingFixture)) {
      throw new Error('Could not identify the synthetic disposable account fixture.');
    }
    // Reuse the single approved external account in the next local scenario.
    execOwnedSql(`delete from plotss_identity.accounts a using plotss_identity.links l, public.profiles p
        where a.id = '${existingFixture}'::uuid and l.account_id = a.id and l.provider = 'clerk'
          and l.subject = '${subject}' and p.id = a.id and p.role = 'buyer'
          and not exists (select 1 from auth.users where id = a.id);
      delete from plotss_identity.links l using auth.users u
        where l.account_id = '${existingFixture}'::uuid and l.provider = 'clerk' and l.subject = '${subject}'
          and u.id = l.account_id and u.email = 'phase0b2-legacy-link@example.com';`);
  }

  const svc = liveServiceClient();
  const { data: users } = await svc.auth.admin.listUsers();
  let legacy = users.users.find((user) => user.email === legacyFixtureEmail);
  if (!legacy) {
    const { data, error } = await svc.auth.admin.createUser({ email: legacyFixtureEmail, password: TEST_PASSWORD, email_confirm: true });
    if (error || !data.user) throw new Error('Could not provision the synthetic legacy fixture.');
    legacy = data.user;
  }
  const legacyId = legacy.id;
  const { error: capabilityError } = await svc.from('account_capabilities').update({ can_sell: true }).eq('user_id', legacyId);
  expect(capabilityError?.code ?? null).toBeNull();
  const title = 'Phase 0B.2 legacy seller fixture';
  const existing = await svc.from('properties').select('id,title').eq('owner_id', legacyId).eq('title', title).maybeSingle();
  if (existing.error) throw new Error('Could not read the existing local fixture listing.');
  const { data: listing, error: listingError } = existing.data ? existing : await svc.from('properties').insert({
    title, slug: 'phase0b2-legacy-seller-fixture', listing_type: 'sale', area_unit: 'acre', status: 'pending', owner_id: legacyId,
  }).select('id,title').single();
  if (listingError || !listing) throw new Error('Could not provision the legacy listing fixture.');

  await page.goto('/auth/account');
  await expect(page.getByRole('heading', { name: 'Set up your Plotss account' })).toBeVisible();
  await page.getByRole('button', { name: 'Link existing account' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'could not verify' })).toBeVisible();
  await page.getByLabel('Existing email').fill(legacyFixtureEmail);
  await page.getByLabel('Existing password').fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Link existing account' }).click();
  await expect(page).toHaveURL(/\/dashboard\/seller$/);
  await expect(page.getByText(listing.title, { exact: true })).toBeVisible();
  await waitForClerk(page);
  const linked = await clerkDataApi(page);
  expect((await linked.rpc('current_plotss_account')).data).toBe(legacyId);
  expect((await linked.from('account_capabilities').select('can_sell').single()).data).toEqual({ can_sell: true });
  expect((await linked.from('properties').select('title').eq('id', listing.id).single()).data).toEqual({ title: listing.title });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByText(listing.title, { exact: true })).toBeVisible();
  await waitForClerk(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect.poll(async () => (await page.request.get('/api/auth/session')).status()).toBe(401);
});

test('rollback continuity restores real Clerk access to the existing legacy UUID and listing', async ({ page }) => {
  const svc = liveServiceClient();
  const { data } = await svc.auth.admin.listUsers();
  const legacy = data.users.find((user) => user.email === legacyFixtureEmail);
  if (!legacy) throw new Error('The preserved synthetic legacy seller fixture is required.');
  const listing = await svc.from('properties').select('id').eq('owner_id', legacy.id)
    .eq('title', 'Phase 0B.2 legacy seller fixture').single();
  if (!listing.data || listing.error) throw new Error('The preserved seller listing is required.');
  const listingId = listing.data.id;
  const activate = await svc.from('properties').update({ status: 'live' }).eq('id', listingId);
  expect(activate.error?.code ?? null).toBeNull();
  const buyer = await svc.auth.admin.createUser({
    email: `phase0b2-continuity-${randomUUID()}@example.com`, password: TEST_PASSWORD, email_confirm: true,
  });
  if (buyer.error || !buyer.data.user) throw new Error('Could not create the local enquiry fixture buyer.');
  const enquiryText = `Synthetic enquiry after provider rollback ${randomUUID()}`;
  const enquiry = await svc.from('enquiries').insert({
    property_id: listingId, buyer_id: buyer.data.user.id, kind: 'enquiry', message: enquiryText,
  }).select('id').single();
  if (enquiry.error || !enquiry.data) throw new Error('Could not create the local enquiry fixture.');

  await signIn(page);
  await expect(page).toHaveURL(/\/dashboard\/seller$/);
  await expect(page.getByRole('heading', { name: 'Phase 0B.2 legacy seller fixture', exact: true })).toBeVisible();
  await expect(page.locator('#leads').getByText(enquiryText, { exact: true })).toBeVisible();
  await waitForClerk(page);
  const token = await page.evaluate(async () => (await window.Clerk?.session?.getToken()) ?? null);
  if (!token) throw new Error('The real Clerk session token was unavailable.');
  const api = createClient(endpoint, key!, { accessToken: async () => token });
  expect((await api.rpc('current_plotss_account')).data).toBe(legacy.id);
  expect((await api.from('enquiries').select('message').eq('id', enquiry.data.id).single()).data).toEqual({ message: enquiryText });
  const document = `${legacy.id}/phase0b2-rollback-${randomUUID()}.pdf`;
  const photo = `${legacy.id}/phase0b2-rollback-${randomUUID()}.png`;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jr1kAAAAASUVORK5CYII=', 'base64');
  const documents = api.storage.from('listing-docs');
  const photos = api.storage.from('listing-photos');
  try {
    const upload = await documents.upload(document, Buffer.from('%PDF-1.4\n%%EOF\n'), { contentType: 'application/pdf' });
    expect(upload.error?.message ?? null).toBeNull();
    const photoUpload = await photos.upload(photo, png, { contentType: 'image/png' });
    expect(photoUpload.error?.message ?? null).toBeNull();
    const publicRead = await fetch(photos.getPublicUrl(photo).data.publicUrl);
    expect(publicRead.ok && Buffer.from(await publicRead.arrayBuffer()).equals(png)).toBe(true);
    execOwnedSql("update plotss_identity.issuers set enabled = false where provider = 'clerk';");
    const disabled = await api.rpc('current_plotss_account');
    expect(disabled.error?.code ?? null).toBeNull();
    expect(disabled.data).toBeNull();
    const denied = await documents.download(document);
    expect(denied.data === null && Boolean(denied.error)).toBe(true);
  } finally {
    execOwnedSql("update plotss_identity.issuers set enabled = true where provider = 'clerk';");
    const removed = await Promise.all([
      svc.storage.from('listing-docs').remove([document]), svc.storage.from('listing-photos').remove([photo]),
    ]);
    for (const result of removed) expect(result.error?.message ?? null).toBeNull();
  }
  expect((await api.rpc('current_plotss_account')).data).toBe(legacy.id);
  await page.goto('/post-listing');
  await waitForClerk(page);
  await page.getByRole('spinbutton', { name: 'e.g. 3.5', exact: true }).fill('3.5');
  await page.getByRole('spinbutton', { name: 'e.g. 4.8', exact: true }).fill('4.8');
  const next = page.getByRole('button', { name: 'Next step' });
  await next.click();
  await page.locator('select:visible').filter({ has: page.locator('option', { hasText: 'Select city' }) }).selectOption({ index: 1 });
  const market = `Phase 0B.2 Clerk seller ${randomUUID().slice(0, 6)}`;
  await page.getByPlaceholder('e.g. Chakan Phase II').filter({ visible: true }).fill(market);
  await next.click();
  await next.click();
  await page.locator('textarea:visible').nth(1).fill('Synthetic Clerk listing submitted through the guarded local application.');
  await next.click();
  await page.getByPlaceholder('10-digit mobile number').filter({ visible: true }).fill('9988776655');
  await page.getByRole('button', { name: 'Submit for review', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Submitted for review' })).toBeVisible();
  const latestApi = await clerkDataApi(page);
  const submitted = await latestApi.from('properties').select('status').like('title', `%${market}`).single();
  expect(submitted.error?.code ?? null).toBeNull();
  expect(submitted.data).toEqual({ status: 'pending' });
  await page.goto('/dashboard/seller');
  await waitForClerk(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('/');
});
