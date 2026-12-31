import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { agencyService, localAgencyAccount, userApi } from './support/agency';
import { apiPort, assertSafeToRunLive, LIVE_ENABLED, liveEndpoint, localPublicClient, phase, restrictLiveBrowser, signInLiveBrowser, TEST_PASSWORD, warehousePhase } from './support/live-db';

test.skip(!LIVE_ENABLED || (phase !== 'phase0e' && !warehousePhase), 'Requires an owned release verification project.');
test.setTimeout(120_000);

async function inboxLink(address: string, type: 'signup' | 'recovery', app: string) {
  const inbox = process.env.E2E_PLOTSS_INBOX;
  if (inbox !== `http://127.0.0.1:${apiPort + 3}` || liveEndpoint !== `http://127.0.0.1:${apiPort}`) {
    throw new Error('The owned inbox and API configuration did not match.');
  }
  let result: URL | undefined;
  await expect.poll(async () => {
    const search = new URL('/api/v1/search', inbox);
    search.searchParams.set('query', `to:${address}`);
    const { messages } = await (await fetch(search, { redirect: 'error', signal: AbortSignal.timeout(2500) })).json() as { messages?: { ID: string }[] };
    for (const message of messages ?? []) {
      const body = await (await fetch(`${inbox}/api/v1/message/${encodeURIComponent(message.ID)}`, { redirect: 'error', signal: AbortSignal.timeout(2500) })).json() as { HTML?: string };
      for (const match of (body.HTML ?? '').matchAll(/href="([^"]+)"/gi)) {
        const url = new URL(match[1].replaceAll('&amp;', '&'));
        if (url.origin !== liveEndpoint || url.pathname !== '/auth/v1/verify' || url.searchParams.get('type') !== type) continue;
        const redirect = new URL(url.searchParams.get('redirect_to') ?? app);
        if (redirect.origin !== app) throw new Error('The local email redirects outside the guarded app.');
        result = url;
        return true;
      }
    }
    return false;
  }, { message: 'Expected a verification message in the owned local inbox.', timeout: 18_000 }).toBe(true);
  if (!result) throw new Error('The local confirmation action was not found.');
  return result;
}

async function consumeLink(page: Page, link: URL, app: string, reuse = false) {
  let redirect: URL;
  try {
    const response = await fetch(link, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
    redirect = new URL(response.headers.get('location') ?? '');
    if (redirect.origin !== app) throw new Error();
  } catch {
    throw new Error('Local verification did not redirect to the guarded application.');
  }
  if (reuse) {
    expect(redirect.searchParams.has('code')).toBe(false);
    expect(new URLSearchParams(redirect.hash.slice(1)).has('access_token')).toBe(false);
    return;
  }
  let status: number | undefined;
  try {
    const document = await page.goto(redirect.toString(), { waitUntil: 'domcontentloaded' });
    status = document?.status();
  } catch {
    throw new Error('The guarded app did not finish the local account callback.');
  }
  return { path: redirect.pathname, hasCode: redirect.searchParams.has('code'), hasFragment: Boolean(redirect.hash), status };
}

test('local email confirmation and recovery complete through the application', async ({ page, context, baseURL }) => {
  if (!baseURL) throw new Error('Expected a guarded application origin.');
  await restrictLiveBrowser(context);
  const unauthenticated = await context.request.get('/auth/callback?code=already-set', { maxRedirects: 0 });
  expect(unauthenticated.status()).toBe(303);
  expect(unauthenticated.headers().location).toBe('/login?error=confirmation_failed');
  const email = `phase0e-confirm-${randomUUID()}@example.invalid`;
  await page.goto('/register', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('Your full name').fill('Local confirmation fixture');
  await page.getByPlaceholder('10-digit number').fill('9898989898');
  await page.getByPlaceholder('your@email.com').fill(email);
  await page.getByPlaceholder('Minimum 6 characters').fill(TEST_PASSWORD);
  await page.getByPlaceholder('Re-enter your password').fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(/Check your email and click the confirmation link/)).toBeVisible();
  const ordinary = localPublicClient();
  const pending = await ordinary.auth.signInWithPassword({ email, password: TEST_PASSWORD });
  expect(pending.error?.code).toBe('email_not_confirmed');
  const confirmation = await inboxLink(email, 'signup', baseURL);
  const callback = await consumeLink(page, confirmation, baseURL);
  await expect.poll(() => new URL(page.url()).pathname, { message: `Expected onboarding after the local callback ${JSON.stringify(callback)}`, timeout: 12_000 }).toBe('/onboarding');
  try {
    await expect(page.getByRole('heading', { name: 'Welcome to PLOTSS' })).toBeVisible({ timeout: 10_000 });
  } catch {
    const rendering = await page.evaluate(() => ({ headings: document.querySelectorAll('h1').length,
      loading: Boolean(document.querySelector('.animate-pulse')), renderedWelcome: document.body.textContent?.includes('What brings you here today?'),
      originMatches: location.hostname === '127.0.0.1', ready: document.readyState }));
    throw new Error(`Confirmed auth callback did not show onboarding. ${JSON.stringify({ callback, rendering })}`);
  }
  await Promise.all([
    page.waitForRequest((request) => new URL(request.url()).pathname === '/onboarding' && request.method() === 'POST', { timeout: 15_000 }),
    page.getByRole('button', { name: /Find land/ }).click(),
  ]);
  expect((await ordinary.auth.signInWithPassword({ email, password: TEST_PASSWORD })).error).toBeNull();
  await expect.poll(async () => (await ordinary.from('profiles').select('onboarded_at').single()).data?.onboarded_at, { timeout: 15_000 }).toBeTruthy();
  await expect(page).toHaveURL(/\/search$/, { timeout: 15_000 });
  await consumeLink(page, confirmation, baseURL, true);
  await page.goto('/dashboard/buyer', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Buyer dashboard' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(new URL('/', baseURL).toString());
  await page.goto('/dashboard/buyer', { waitUntil: 'domcontentloaded' });
  await page.waitForURL((url) => url.pathname === '/' && url.searchParams.get('login') === '1');
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await page.getByPlaceholder('your@email.com').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  const recovery = await inboxLink(email, 'recovery', baseURL);
  await consumeLink(page, recovery, baseURL);
  await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
  const replacement = 'PlotssLocalRecovered!2026';
  await page.getByLabel('New password', { exact: true }).fill(replacement);
  await page.getByLabel('Confirm new password').fill(replacement);
  await page.getByRole('button', { name: 'Set new password' }).click();
  await expect(page).toHaveURL(/\/login\?notice=password_updated$/);
  await consumeLink(page, recovery, baseURL, true);
  const outdated = await ordinary.auth.signInWithPassword({ email, password: TEST_PASSWORD });
  expect(outdated.error?.code).toBe('invalid_credentials');
  const confirmed = await ordinary.auth.signInWithPassword({ email, password: replacement });
  expect(Boolean(confirmed.data.user?.id && confirmed.data.user.email_confirmed_at)).toBe(true);
  const profile = await ordinary.from('profiles').select('id,full_name').single();
  expect(profile.data).toEqual({ id: confirmed.data.user?.id, full_name: 'Local confirmation fixture' });
  await page.getByPlaceholder('your@email.com').fill(email);
  await page.getByPlaceholder('Your password').fill(replacement);
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Buyer dashboard' })).toBeVisible();
});

test('complaint evidence retries and is downloadable only by a current reviewer', async ({ browser, baseURL }) => {
  const service = agencyService();
  const [buyer, reviewer, other, reported, staff] = await Promise.all([
    localAgencyAccount('Evidence reporter'), localAgencyAccount('Evidence reviewer'), localAgencyAccount('Other buyer'),
    localAgencyAccount('Reported party'), localAgencyAccount('Evidence agency staff'),
  ]);
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', reviewer.id)).error).toBeNull();
  const team = await service.from('broker_profiles').insert({ name: 'Evidence test agency', user_id: staff.id, status: 'active' }).select('id').single();
  expect(team.error).toBeNull();
  expect((await service.from('account_capabilities').update({ broker_id: team.data!.id, is_broker_staff: true }).eq('user_id', staff.id)).error).toBeNull();
  const open = async (email?: string) => {
    const ctx = await browser.newContext({ baseURL, viewport: { width: email === buyer.email ? 390 : 1440, height: 900 } });
    await restrictLiveBrowser(ctx);
    const page = await ctx.newPage();
    if (email) await signInLiveBrowser(page, email);
    return { ctx, page };
  };
  const creator = await open(buyer.email);
  const admin = await open(reviewer.email);
  const anonymous = await open();
  const bucket = 'complaint-evidence';
  const paths = `/report?user_id=${reported.id}`;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jr1kAAAAASUVORK5CYII=', 'base64');
  async function fill(page: Page, description: string) {
    await page.goto(paths, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Category').selectOption('misleading');
    await page.getByLabel('Description').fill(description);
  }
  try {
    await fill(anonymous.page, 'Synthetic anonymous complaint without evidence.');
    await expect(anonymous.page.getByLabel('Evidence (optional)')).toHaveCount(0);
    await anonymous.page.getByRole('button', { name: 'Submit report' }).click();
    await expect(anonymous.page.getByRole('heading', { name: 'Report received' })).toBeVisible();

    await fill(creator.page, 'Synthetic complaint evidence for the guarded test.');
    const input = creator.page.getByLabel('Evidence (optional)');
    const submit = creator.page.getByRole('button', { name: 'Submit report' });
    await input.setInputFiles({ name: 'plain.txt', mimeType: 'text/plain', buffer: Buffer.from('Local fixture') });
    await submit.click();
    await expect(creator.page.getByRole('alert').filter({ hasText: 'Choose a PNG' })).toBeVisible();
    await input.setInputFiles({ name: 'oversize.png', mimeType: 'image/png', buffer: Buffer.alloc(768 * 1024 + 1) });
    await submit.click();
    await expect(creator.page.getByRole('alert').filter({ hasText: '768 KB or smaller' })).toBeVisible();
    await input.setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: png });
    const normal = await service.storage.getBucket(bucket);
    if (!normal.data) throw new Error('The private evidence bucket is unavailable.');
    try {
      expect((await service.storage.updateBucket(bucket, { public: false, fileSizeLimit: 32 })).error).toBeNull();
      await submit.click();
      await expect(creator.page.getByRole('alert').filter({ hasText: 'Your report was saved. Retry' })).toBeVisible();
    } finally {
      expect((await service.storage.updateBucket(bucket, { public: false, fileSizeLimit: normal.data.file_size_limit,
        allowedMimeTypes: normal.data.allowed_mime_types })).error).toBeNull();
    }
    await submit.click();
    await expect(creator.page.getByRole('heading', { name: 'Report received' })).toBeVisible();
    const reporter = await userApi(buyer.email);
    const filed = await reporter.from('reports').select('id,ref').eq('reporter_id', buyer.id);
    expect(filed.error).toBeNull();
    expect(filed.data).toHaveLength(1);
    const report = filed.data![0];
    const metadata = await reporter.from('report_evidence').select('id,file_path,ready').eq('report_id', report.id).single();
    expect(metadata.data?.ready).toBe(true);
    const file = metadata.data!;
    await expect(creator.page.getByText(`Reference: ${report.ref}`)).toBeVisible();
    const url = `/admin/reports/${report.id}/evidence/${file.id}`;
    await admin.page.goto(`/admin/reports/${report.id}`, { waitUntil: 'domcontentloaded' });
    await expect(admin.page.getByRole('link', { name: 'Download evidence.png' })).toHaveAttribute('href', url);
    const response = await admin.ctx.request.get(url);
    expect(response.ok()).toBe(true);
    expect(response.headers()['cache-control']).toContain('no-store');
    expect((await response.body()).equals(png)).toBe(true);
    expect((await creator.ctx.request.get(url, { maxRedirects: 0 })).status()).toBe(404);
    await admin.page.goto('/admin/account', { waitUntil: 'domcontentloaded' });
    await admin.page.getByLabel('Current password', { exact: true }).fill('LocalInvalidPassword!');
    await admin.page.getByLabel('New password', { exact: true }).fill('UnusedLocalPassword!');
    await admin.page.getByLabel('Confirm new password', { exact: true }).fill('UnusedLocalPassword!');
    await admin.page.getByRole('button', { name: 'Update password' }).click();
    await expect(admin.page.getByRole('alert').filter({ hasText: 'Current password is incorrect' })).toBeVisible();
    for (const account of [buyer, other, reported, staff]) {
      const client = await userApi(account.email);
      const readable = await client.storage.from(bucket).download(file.file_path);
      expect(Boolean(readable.error && !readable.data)).toBe(true);
      const signed = await client.storage.from(bucket).createSignedUrl(file.file_path, 20);
      expect(Boolean(signed.error && !signed.data)).toBe(true);
    }
    const reviewerApi = await userApi(reviewer.email);
    expect((await service.from('profiles').update({ role: 'buyer' }).eq('id', reviewer.id)).error).toBeNull();
    expect((await admin.ctx.request.get(url, { maxRedirects: 0 })).status()).toBe(404);
    expect(Boolean((await reviewerApi.storage.from(bucket).createSignedUrl(file.file_path, 20)).error)).toBe(true);
  } finally {
    await Promise.all([creator.ctx.close(), admin.ctx.close(), anonymous.ctx.close()]);
  }
});

test('public broker profile shows only live agency inventory and uses listing enquiry', async ({ page, browser, context, baseURL }) => {
  if (!baseURL) throw new Error('Expected a guarded application origin.');
  await restrictLiveBrowser(context);
  const service = agencyService();
  const [reviewer, owner] = await Promise.all([localAgencyAccount('Broker settings admin'), localAgencyAccount('Broker profile fixture owner')]);
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', reviewer.id)).error).toBeNull();
  const agency = await service.from('broker_profiles').insert({ user_id: owner.id, name: 'Local verified broker profile', verified: true, status: 'active' }).select('id,name').single();
  if (agency.error || !agency.data) throw new Error('The guarded broker fixture could not be created.');
  const fixtureId = randomUUID();
  const liveTitle = `Live agency listing ${fixtureId}`;
  const pendingTitle = `Pending agency listing ${fixtureId}`;
  const slug = `phase0e-public-broker-${fixtureId}`;
  const shared = { owner_id: owner.id, broker_id: agency.data.id, listing_type: 'sale', price: 48_000_000, area_value: 2, area_unit: 'acre' };
  expect((await service.from('properties').insert([
    { ...shared, title: liveTitle, slug, status: 'live' },
    { ...shared, title: pendingTitle, slug: `${slug}-pending`, status: 'pending' },
  ])).error).toBeNull();
  await signInLiveBrowser(page, reviewer.email);
  await page.getByRole('navigation', { name: 'Admin navigation' }).getByRole('link', { name: 'Feature Controls' }).click();
  await expect(page).toHaveURL(/\/admin\/settings$/);
  const switcher = page.getByRole('checkbox', { name: /^Enable broker features/ });
  const original = await service.from('site_settings').select('key,value,updated_at').eq('key', 'features').maybeSingle();
  expect(original.error).toBeNull();
  const alreadyOn = await switcher.isChecked();
  async function setPublicBrokers(enabled: boolean) {
    await switcher.setChecked(enabled);
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect.poll(async () => {
      const settings = await service.from('site_settings').select('value').eq('key', 'features').single();
      return settings.data?.value?.brokers;
    }).toBe(enabled);
  }

  const guest = await browser.newContext({ baseURL });
  try {
    if (!alreadyOn) await setPublicBrokers(true);
    await restrictLiveBrowser(guest);
    const visitor = await guest.newPage();
    const profile = await visitor.goto(`/broker/${agency.data.id}`, { waitUntil: 'domcontentloaded' });
    expect(profile?.status()).toBe(200);
    await expect(visitor.getByRole('heading', { name: agency.data.name })).toBeVisible();
    await expect(visitor.getByRole('link', { name: /Choose a listing to enquire/ })).toHaveAttribute('href', '#broker-listings');
    await expect(visitor.getByRole('link', { name: new RegExp(liveTitle) })).toHaveAttribute('href', `/listing/${slug}`);
    await expect(visitor.getByText(pendingTitle, { exact: true })).toHaveCount(0);
    await expect(visitor.getByText('Institutional Buyer & Landowner Endorsements')).toHaveCount(0);
    await expect(visitor.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`/broker/${agency.data.id}$`));

    await visitor.getByRole('link', { name: new RegExp(liveTitle) }).focus();
    await visitor.keyboard.press('Enter');
    await expect(visitor).toHaveURL(new RegExp(`/listing/${slug}$`));
    await expect(visitor.getByRole('heading', { name: liveTitle })).toBeVisible();
    const missing = await visitor.goto(`/broker/${randomUUID()}`, { waitUntil: 'domcontentloaded' });
    expect([200, 404]).toContain(missing?.status());
    await expect(visitor.getByRole('heading', { name: 'Page unavailable', exact: true })).toBeVisible();
    await expect(visitor.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
    await expect(visitor.locator('#broker-profile-page')).toHaveCount(0);
  } finally {
    await guest.close();
    if (!alreadyOn) {
      try {
        await page.goto('/admin/settings', { waitUntil: 'domcontentloaded' });
        await setPublicBrokers(false);
      } finally {
        if (original.data) {
          expect((await service.from('site_settings').upsert(original.data)).error).toBeNull();
        } else {
          assertSafeToRunLive();
          const { container } = JSON.parse(readFileSync(`.supabase-local/${phase}/plotss-local.json`, 'utf8'));
          execFileSync('docker', ['exec', '-i', container, 'psql', '-XqAt', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], {
            input: "delete from public.site_settings where key = 'features';",
            stdio: ['pipe', 'pipe', 'pipe'],
          });
        }
      }
    }
    expect((await service.from('properties').delete().eq('broker_id', agency.data.id).in('slug', [slug, `${slug}-pending`])).error).toBeNull();
    expect((await service.from('broker_profiles').delete().eq('id', agency.data.id)).error).toBeNull();
  }
});
