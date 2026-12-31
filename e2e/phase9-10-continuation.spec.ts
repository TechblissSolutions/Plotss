import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Browser, type BrowserContext } from '@playwright/test';
import { localAgencyAccount, userApi } from './support/agency';
import { LIVE_ENABLED, liveServiceClient, restrictLiveBrowser, signInLiveBrowser } from './support/live-db';

test.skip(!LIVE_ENABLED || process.env.PLOTSS_LOCAL_CONTINUATION !== '1', 'Requires the explicitly owned continuation stack.');
test.setTimeout(160_000);
const checkpoint = '.supabase-local/phase3/studio-browser-checkpoint.json';

// Generate a current authenticator code solely for a new synthetic account's own factor.
function authenticatorCode(secret: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const encoded = [...secret.toUpperCase().replace(/=+$/, '')].map(character => alphabet.indexOf(character));
  if (encoded.some(number => number < 0)) throw new Error('Unexpected authenticator setup format');
  const bits = encoded.map(number => number.toString(2).padStart(5, '0')).join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map(byte => Number.parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const mac = createHmac('sha1', key).update(counter).digest();
  const offset = mac.at(-1)! & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

async function newMemberBrowser(browser: Browser, baseURL: string | undefined, email: string, width = 1200) {
  const context = await browser.newContext({ baseURL, viewport: { width, height: 850 } });
  await restrictLiveBrowser(context);
  const page = await context.newPage();
  await signInLiveBrowser(page, email);
  return { context, page };
}

test('real Supabase MFA protects admin and export across independent sessions', async ({ browser, baseURL }) => {
  test.skip(process.env.PLOTSS_CONTINUATION_FRESH !== '1', 'TOTP runs against the separately configured owned issuer.');
  const account = await localAgencyAccount('Continuation security administrator');
  const service = liveServiceClient();
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', account.id)).error?.code ?? null).toBeNull();
  const first = await newMemberBrowser(browser, baseURL, account.email, 390);
  await first.page.goto('/settings/security');
  await first.page.getByRole('button', { name: 'Set up authenticator' }).click();
  await first.page.getByText('Add this setup key to your authenticator app.').waitFor({ timeout: 15000 });
  const secret = await first.page.locator('code').textContent();
  if (!secret) throw new Error('Authenticator setup did not return a key');
  const firstCode = authenticatorCode(secret);
  await first.page.getByLabel('Verification code').fill(firstCode);
  await first.page.getByRole('button', { name: 'Verify code' }).click();
  await expect(first.page.getByText('This session is verified with your authenticator.')).toBeVisible();
  const exportResponse = await first.context.request.get('/api/account/export');
  expect(exportResponse.status()).toBe(200);
  expect(exportResponse.headers()['cache-control']).toContain('no-store');
  expect((await exportResponse.json()).profile.id).toBe(account.id);

  const second = await newMemberBrowser(browser, baseURL, account.email);
  await second.page.goto('/admin');
  await expect(second.page).toHaveURL(/\/settings\/security$/);
  expect((await second.context.request.get('/api/account/export')).status()).toBe(403);
  const api = await userApi(account.email);
  expect((await api.rpc('is_admin')).data).toBe(false);
  const delay = 30_000 - (Date.now() % 30_000) + 200;
  if (authenticatorCode(secret) === firstCode) await new Promise(resolve => setTimeout(resolve, delay));
  await second.page.getByLabel('Verification code').fill(authenticatorCode(secret));
  await second.page.getByRole('button', { name: 'Verify code' }).click();
  await expect(second.page.getByText('This session is verified with your authenticator.')).toBeVisible();
  await second.page.getByRole('link', { name: 'Admin panel', exact: true }).last().click();
  await expect(second.page).toHaveURL(/\/admin(?:\/.*)?$/);
  await first.context.close();
  await second.context.close();
});

test('suspension rejects existing sessions after reactivation and preserves the account ID', async ({ browser, baseURL }) => {
  const account = await localAgencyAccount('Continuation suspension fixture');
  const old = await newMemberBrowser(browser, baseURL, account.email);
  const service = liveServiceClient();
  expect((await old.context.request.get('/api/account/export')).status()).toBe(200);
  expect((await service.from('profiles').update({ suspended_at: new Date().toISOString() }).eq('id', account.id)).error?.code ?? null).toBeNull();
  expect((await old.context.request.get('/api/account/export')).status()).toBe(401);
  expect((await service.from('profiles').update({ suspended_at: null }).eq('id', account.id)).error?.code ?? null).toBeNull();
  expect((await old.context.request.get('/api/account/export')).status()).toBe(401);
  const renewed = await newMemberBrowser(browser, baseURL, account.email);
  expect((await (await renewed.context.request.get('/api/account/export')).json()).profile.id).toBe(account.id);
  await old.context.close();
  await renewed.context.close();
});

test('a member manages only their own Plotss sessions and can sign out the current device', async ({ browser, baseURL }) => {
  const account = await localAgencyAccount('Continuation session owner');
  const stranger = await localAgencyAccount('Continuation session isolation');
  const first = await newMemberBrowser(browser, baseURL, account.email, 390);
  const second = await newMemberBrowser(browser, baseURL, account.email);
  const other = await newMemberBrowser(browser, baseURL, stranger.email);
  try {
    await first.page.goto('/settings/security');
    const devices = first.page.getByRole('region', { name: 'Plotss sessions' });
    await expect(devices.getByText('This device', { exact: true })).toBeVisible();
    const otherDevice = devices.getByRole('button', { name: 'End session', exact: true });
    await expect(otherDevice).toHaveCount(1);
    const target = await otherDevice.locator('..').locator('input[name="sessionId"]').inputValue();
    const foreignClient = await userApi(stranger.email);
    const denied = await foreignClient.rpc('plotss_revoke_own_session', { target });
    expect(denied.error?.code ?? null).toBeNull();
    expect(denied.data).toBe('denied');
    expect((await second.context.request.get('/api/account/export')).status()).toBe(200);
    expect((await other.context.request.get('/api/account/export')).status()).toBe(200);

    await otherDevice.focus();
    await first.page.keyboard.press('Enter');
    await expect(devices.getByRole('status')).toContainText('Plotss access ended');
    await expect(otherDevice).toHaveCount(0);
    expect((await second.context.request.get('/api/account/export')).status()).toBe(401);
    expect((await first.context.request.get('/api/account/export')).status()).toBe(200);
    expect((await other.context.request.get('/api/account/export')).status()).toBe(200);

    await devices.getByRole('button', { name: 'Sign out on this device' }).click();
    await expect(first.page).toHaveURL(/\/login$/);
    expect((await first.context.request.get('/api/account/export')).status()).toBe(401);
  } finally {
    await first.context.close();
    await second.context.close();
    await other.context.close();
  }
});

test('studio project persists across accounts and protects actual private file bytes', async ({ browser, baseURL }, testInfo) => {
  expect(baseURL).toBeTruthy();
  const service = liveServiceClient();
  const owner = await localAgencyAccount('Continuation studio customer');
  const producer = await localAgencyAccount('Continuation studio producer');
  const reviewer = await localAgencyAccount('Continuation studio reviewer');
  const admin = await localAgencyAccount('Continuation studio coordinator');
  const outsider = await localAgencyAccount('Continuation other tenant');
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', admin.id)).error?.code ?? null).toBeNull();
  const signIn = async (email: string) => (await newMemberBrowser(browser, baseURL, email)).context;
  const customer = await signIn(owner.email);
  const coordinator = await signIn(admin.email);
  const author = await signIn(producer.email);
  const review = await signIn(reviewer.email);
  const other = await signIn(outsider.email);
  const headers = { Origin: baseURL! };
  const send = (session: BrowserContext, data: object) => session.request.post('/api/studio/projects', { headers, data });
  const brief = { operation: 'open', requestId: randomUUID(), title: 'Continuation warehouse fixture', brief: 'Synthetic private site plan', subtype: 'warehouse' };
  const created = await send(customer, brief);
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  expect((await (await send(customer, brief)).json()).id).toBe(id);
  expect((await other.request.get(`/api/studio/projects?id=${id}`)).status()).toBe(404);
  expect((await send(coordinator, { operation: 'assign', projectId: id, producer: producer.id, reviewer: reviewer.id })).status()).toBe(200);
  const step = async (session: BrowserContext, expected: number, operation: string, payload: object = {}) => {
    const response = await send(session, { projectId: id, expected, operation, payload, eventId: randomUUID() });
    expect(response.status()).toBe(200);
  };
  await step(author, 0, 'quote', { package: 'essentials', currency: 'AED' });
  await step(customer, 1, 'accept');
  await step(author, 2, 'record-test-deposit');
  const fixture = Buffer.from('%PDF-1.4\n% Synthetic Studio plan\n%%EOF\n');
  const uploaded = await author.request.post('/api/studio/assets', { headers, multipart: {
    projectId: id, asset: { name: 'plan.pdf', mimeType: 'application/pdf', buffer: fixture },
  } });
  expect(uploaded.status()).toBe(201);
  await step(author, 3, 'attach-assets', { path: (await uploaded.json()).path, label: 'Plan' });
  await step(author, 4, 'request-review');
  if (process.env.PLOTSS_PHASE7_BAY04 === '1') {
    const reviewerPage = review.pages()[0];
    await reviewerPage.goto(`/studio/sites?project=${id}`);
    await expect(reviewerPage.getByRole('heading', { name: 'Studio project review' })).toBeVisible();
    await expect(reviewerPage.getByText('Image preview unavailable. You can download the original file below.')).toBeVisible();
    const approve = reviewerPage.getByText('Review approval', { exact: true });
    await approve.click();
    await reviewerPage.getByRole('button', { name: 'Approve revision', exact: true }).click();
    await expect.poll(async () => (await (await review.request.get(`/api/studio/projects?id=${id}`)).json()).project.stage).toBe('approved');
    expect((await other.request.get(`/api/studio/assets?projectId=${id}&revision=1&view=image`)).status()).toBe(404);
    const outsidePage = other.pages()[0];
    await outsidePage.goto(`/studio/sites?project=${id}`);
    await expect(outsidePage.getByText('This project is unavailable to your account.', { exact: false })).toBeVisible();
  } else await step(review, 5, 'approve', { assetRevision: 1 });
  await step(author, 6, 'record-test-final');
  await step(author, 7, 'deliver');
  await customer.close();

  const reopened = await signIn(owner.email);
  const snapshot = await reopened.request.get(`/api/studio/projects?id=${id}`);
  expect(snapshot.status()).toBe(200);
  expect((await snapshot.json()).project).toMatchObject({ stage: 'delivered', revision: 8, approval: { assetRevision: 1 } });
  const asset = `/api/studio/assets?projectId=${id}&revision=1`;
  const download = await reopened.request.get(asset);
  expect(download.status()).toBe(200);
  expect((await download.body()).equals(fixture)).toBe(true);
  expect((await other.request.get(asset)).status()).toBe(404);
  const site = (session: BrowserContext, operation: string, expected: number, payload: object = {}) =>
    session.request.post('/api/studio/minisites', { headers, data: { projectId: id, operation, expected, payload, eventId: randomUUID() } });
  const slug = `continuation-${id}`;
  const content = { brand: 'Local portfolio', theme: 'editorial', sections: [
    { kind: 'floor-plan', label: 'Verified draft', assetRevision: 1 }, { kind: 'enquiry', label: 'Property enquiry' },
  ], specs: [] };
  expect((await site(reopened, 'save', 0, { slug, domain: `${slug}.example.invalid`, content })).status()).toBe(200);
  const publicSite = `/studio/site/${slug}`;
  const draft = `${publicSite}/preview?project=${id}&revision=1`;
  const phonePage = reopened.pages()[0];
  await phonePage.setViewportSize({ width: 390, height: 844 });
  expect((await reopened.request.get(publicSite)).status()).toBe(404);
  expect((await other.request.get(draft)).status()).toBe(404);
  await phonePage.goto(`/studio/sites${process.env.PLOTSS_PHASE7_BAY04 === '1' ? `?project=${id}` : ''}`);
  if (process.env.PLOTSS_PHASE7_BAY04 === '1') {
    await expect(phonePage.getByRole('region', { name: 'Projects and revision history' }).getByRole('heading', { name: brief.title })).toBeVisible();
    await expect(phonePage.getByRole('link', { name: 'Download revision 1' })).toBeVisible();
    await phonePage.screenshot({ path: testInfo.outputPath('studio-workspace-390.png') });
    await phonePage.setViewportSize({ width: 1440, height: 900 });
    await phonePage.screenshot({ path: testInfo.outputPath('studio-workspace-1440.png') });
    await phonePage.setViewportSize({ width: 390, height: 844 });
  }
  await phonePage.getByRole('link', { name: 'Draft preview', exact: true }).click();
  await expect(phonePage.getByRole('heading', { name: 'Private Studio preview' })).toBeVisible();
  const open = phonePage.getByRole('button', { name: 'Open draft preview' });
  await open.focus();
  await phonePage.keyboard.press('Enter');
  await expect(phonePage.getByRole('heading', { name: 'Local portfolio' })).toBeVisible();
  await expect(phonePage.getByRole('link', { name: 'Download Verified draft' })).toBeVisible();
  await phonePage.getByRole('button', { name: 'Close preview access' }).click();
  await expect(open).toBeVisible();
  expect((await site(reopened, 'publish', 1)).status()).toBe(200);
  const miniURL = `/api/studio/minisites?slug=${slug}&view=published`;
  const mini = await reopened.request.get(miniURL);
  expect(mini.headers()['x-robots-tag']).toContain('noindex');
  expect((await mini.json()).site).toMatchObject({ revision: 1, domain: { state: 'pending' },
    content: { sections: [expect.objectContaining({ fallback: false }), expect.objectContaining({ kind: 'enquiry' })] } });
  expect((await other.request.get(miniURL)).status()).toBe(404);

  const guest = await browser.newContext({ baseURL, viewport: { width: 390, height: 850 } });
  try {
    await restrictLiveBrowser(guest);
    const page = await guest.newPage();
    const response = await page.goto(publicSite);
    expect(response?.status()).toBe(200);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.getByRole('heading', { name: 'Local portfolio' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign in to record an enquiry' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.screenshot({ path: testInfo.outputPath('studio-site-mobile.png') });
    const publishedAsset = `/api/studio/published-asset?slug=${slug}&site=1&asset=1`;
    expect((await guest.request.get(publishedAsset)).status()).toBe(200);
    expect((await (await guest.request.get(publishedAsset)).body()).equals(fixture)).toBe(true);
    expect((await guest.request.get(asset)).status()).toBe(401);

    await other.pages()[0].goto(publicSite);
    await other.pages()[0].getByLabel('Your enquiry').fill('Synthetic enquiry about the approved floor plan.');
    await other.pages()[0].getByRole('checkbox').check();
    await other.pages()[0].getByRole('button', { name: 'Record enquiry' }).click();
    await expect(other.pages()[0].getByRole('status')).toContainText('Enquiry recorded');
    expect((await (await reopened.request.get(miniURL)).json()).site.metrics.enquiries).toBe(1);

    expect((await site(reopened, 'save', 1, { slug, content: { ...content, brand: 'Local portfolio revised' } })).status()).toBe(200);
    expect((await reopened.request.get(draft)).status()).toBe(404);
    expect((await site(reopened, 'publish', 2)).status()).toBe(200);
    expect((await guest.request.get(publishedAsset)).status()).toBe(404);
    expect((await site(reopened, 'unpublish', 2)).status()).toBe(200);
    expect((await guest.request.get(publicSite)).status()).toBe(404);
    expect((await site(reopened, 'rollback', 2, { version: 1 })).status()).toBe(200);
    expect((await guest.request.get(publicSite)).status()).toBe(200);
  } finally { await guest.close(); }

  const invoiceResponse = await author.request.post('/api/studio/billing', { headers, data: { operation: 'open', projectId: id, period: 1 } });
  expect(invoiceResponse.status()).toBe(201);
  const invoiceId = (await invoiceResponse.json()).id;
  const payment = { invoiceId, eventId: randomUUID(), sequence: 1, version: 1, kind: 'installment', currency: 'AED', amount: '9900' };
  for (const result of ['applied', 'duplicate']) {
    const paymentResponse = await author.request.post('/api/studio/billing', { headers, data: payment });
    expect(paymentResponse.status()).toBe(200);
    expect((await paymentResponse.json()).result).toBe(result);
  }
  expect((await (await reopened.request.get(`/api/studio/billing?projectId=${id}`)).json()).invoices)
    .toEqual([expect.objectContaining({ capturedMinor: '9900', settled: true })]);

  const proposal = await reopened.request.post('/api/match/assistance', {
    headers, data: { text: 'Warehouse for lease in Noida, 20,000 square feet. Contact synthetic@example.invalid' },
  });
  expect(proposal.status()).toBe(200);
  const proposalData = await proposal.json();
  expect(proposalData.proposal).toMatchObject({ kind: 'warehouse', deal: 'lease', requiresConfirmation: true });
  expect(JSON.stringify(proposalData)).not.toContain('example.invalid');

  await reopened.setOffline(true);
  try {
    expect(await phonePage.evaluate(url => fetch(url).then(() => "network", () => "offline"), miniURL)).toBe("offline");
  } finally { await reopened.setOffline(false); }
  expect(await phonePage.evaluate(async url => (await fetch(url)).status, miniURL)).toBe(200);
  writeFileSync(checkpoint, JSON.stringify({ email: owner.email, projectId: id, slug }) + '\n');
  await Promise.all([reopened, coordinator, author, review, other].map(context => context.close()));
});

test('studio paints an authorized image and keeps its bytes private', async ({ browser, baseURL }, info) => {
  test.skip(process.env.PLOTSS_PHASE7_BAY04 !== '1', 'Requires the Bay 04 Studio review.');
  const [customer, producer, coordinator] = await Promise.all([
    localAgencyAccount('Bay Studio image customer'), localAgencyAccount('Bay Studio image producer'), localAgencyAccount('Bay Studio image coordinator'),
  ]);
  const service = liveServiceClient();
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', coordinator.id)).error).toBeNull();
  const [owner, author, admin] = await Promise.all([customer, producer, coordinator].map(user => newMemberBrowser(browser, baseURL, user.email)));
  const anonymous = await browser.newContext({ baseURL });
  await restrictLiveBrowser(anonymous);
  const headers = { Origin: baseURL! };
  async function command(context: BrowserContext, data: { operation: string; [key: string]: unknown }, status = 200) {
    const result = await context.request.post('/api/studio/projects', { headers, data });
    expect(result.status(), `Studio ${data.operation}`).toBe(status);
    return result.json();
  }
  try {
    const { id } = await command(owner.context, { operation: 'open', requestId: randomUUID(), title: 'Synthetic Bay 04 site study', brief: 'Illustrative warehouse entrance for local review.', subtype: 'warehouse' }, 201);
    await command(admin.context, { operation: 'assign', projectId: id, producer: producer.id, reviewer: coordinator.id });
    const step = (context: BrowserContext, expected: number, operation: string, payload = {}) =>
      command(context, { projectId: id, expected, operation, payload, eventId: randomUUID() });
    await step(author.context, 0, 'quote', { package: 'essentials', currency: 'AED' });
    await step(owner.context, 1, 'accept');
    await step(author.context, 2, 'record-test-deposit');
    const study = await anonymous.request.get('/tour/exterior-mobile.webp');
    expect(study.status()).toBe(200);
    const image = await study.body();
    const uploaded = await author.context.request.post('/api/studio/assets', { headers, multipart: {
      projectId: id, asset: { name: 'bay-study.webp', mimeType: 'image/webp', buffer: image },
    } });
    expect(uploaded.status()).toBe(201);
    await step(author.context, 3, 'attach-assets', { path: (await uploaded.json()).path, label: 'Local illustrative site entrance' });
    await owner.page.goto(`/studio/sites?project=${id}`);
    const preview = owner.page.getByRole('img', { name: 'Local illustrative site entrance' });
    await expect.poll(() => preview.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(200);
    for (const width of [390, 1440]) {
      await owner.page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await owner.page.screenshot({ path: info.outputPath(`studio-image-${width}.png`) });
    }
    const url = `/api/studio/assets?projectId=${id}&revision=1&view=image`;
    const downloaded = await owner.context.request.get(url);
    expect(downloaded.headers()['content-type']).toBe('image/webp');
    expect(downloaded.headers()['cache-control']).toBe('private, no-store');
    expect((await downloaded.body()).equals(image)).toBe(true);
    expect((await anonymous.request.get(url)).status()).toBe(401);
  } finally {
    await Promise.all([owner.context.close(), author.context.close(), admin.context.close(), anonymous.close()]);
  }
});

test('requirement suggestions preserve manual values until the buyer explicitly saves', async ({ browser, baseURL }) => {
  const account = await localAgencyAccount('Continuation requirement suggestions');
  const { page, context } = await newMemberBrowser(browser, baseURL, account.email, 390);
  const api = await userApi(account.email);
  try {
    await page.goto('/match');
    const priority = page.getByRole('combobox', { name: 'Minimum usable area priority', exact: true });
    await expect(priority).toBeEnabled();
    await priority.selectOption('required');
    const area = page.getByRole('textbox', { name: 'Minimum usable area value', exact: true });
    await expect(area).toBeVisible();
    await area.fill('22000');
    await page.getByRole('main').getByText('Suggest requirement fields', { exact: true }).filter({ visible: true }).click();
    const suggest = async () => {
      await page.getByLabel('Describe the property you need').fill('Warehouse to lease in Noida with 20,000 sqft usable.');
      await page.getByRole('button', { name: 'Review suggestions' }).click();
      await expect(page.getByRole('list', { name: 'Proposed field changes' })).toContainText('Rent → Lease');
    };
    const transaction = page.getByRole('combobox', { name: 'Transaction', exact: true });
    await suggest();
    await page.getByRole('button', { name: 'Discard suggestions' }).click();
    await expect(transaction).toHaveValue('rent');
    await suggest();
    await page.getByRole('button', { name: 'Apply to editor' }).click();
    await expect(transaction).toHaveValue('lease');
    await expect(area).toHaveValue('22000');
    expect((await api.from('buyer_match_requirements').select('id')).data).toEqual([]);
    await expect(page.getByRole('button', { name: 'Save named requirement' })).toBeDisabled();
    await page.getByRole('textbox', { name: 'Requirement name' }).fill('Synthetic assisted requirement');
    await page.getByRole('button', { name: 'Preview matching listings' }).click();
    await expect(page.getByRole('heading', { name: 'Matching results' })).toBeVisible();
    await page.getByRole('button', { name: 'Save named requirement' }).click();
    await expect(page.getByRole('button', { name: 'Synthetic assisted requirement', exact: true })).toBeVisible();
    expect((await api.from('buyer_match_requirements').select('spec')).data?.[0].spec).toMatchObject({
      deal: 'lease', cities: ['noida'], criteria: { usable: { value: '22000', priority: 'required' } },
    });
  } finally { await context.close(); }
});

test('studio project is readable after a separate application start', async ({ browser, baseURL }) => {
  test.skip(process.env.PLOTSS_CONTINUATION_REOPEN_ONLY !== '1', 'Exercise after the original browser runner and app process exit.');
  const { email, projectId, slug } = JSON.parse(readFileSync(checkpoint, 'utf8')) as { email: string; projectId: string; slug: string };
  const reader = await newMemberBrowser(browser, baseURL, email, 390);
  const projectResponse = await reader.context.request.get(`/api/studio/projects?id=${projectId}`);
  expect(projectResponse.status()).toBe(200);
  expect((await projectResponse.json()).project.stage).toBe('delivered');
  const site = await reader.context.request.get(`/api/studio/minisites?slug=${slug}&view=published`);
  expect(site.status()).toBe(200);
  expect((await site.json()).site.revision).toBe(1);
  await reader.page.goto(`/studio/site/${slug}`);
  await expect(reader.page.getByRole('heading', { name: 'Local portfolio', exact: true })).toBeVisible();
  await reader.context.close();
});
