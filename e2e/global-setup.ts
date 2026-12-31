import { chromium, type Browser, type FullConfig } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import globalTeardown from './global-teardown';
import { LIVE_ENABLED, appPort, assertSafeToRunLive, liveServiceClient, localPublicClient, restrictLiveBrowser, TEST_PASSWORD, TEST_PREFIX, type LiveSeed } from './support/live-db';

const AUTH_DIR = path.join(__dirname, '.auth');
const SEED_FILE = path.join(AUTH_DIR, 'live-seed.json');

/** Signs in through the real login form (email/password) and saves storageState for a seeded test user. */
async function captureStorageState(browser: Browser, baseURL: string, email: string, role: string, outFile: string) {
  const context = await browser.newContext();
  const diagnostics = new Set<string>();
  try {
    await restrictLiveBrowser(context);
    const page = await context.newPage();
    page.on('pageerror', (error) => diagnostics.add(`Browser runtime error (${error.name})`));
    page.on('response', (response) => {
      const { origin, pathname } = new URL(response.url());
      if (origin === baseURL && pathname.startsWith('/_next/static/') && response.status() >= 400) {
        diagnostics.add(`Next.js static asset returned HTTP ${response.status()}`);
      }
    });
    await page.goto(`${baseURL}/login`);
    await page.getByPlaceholder('your@email.com', { exact: true }).fill(email);
    await page.getByPlaceholder('Your password').fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'Login', exact: true }).click();
    const destinations = role === 'admin' ? [process.env.PLOTSS_PHASE7_BAY04 === '1' ? '/admin/verification' : '/admin']
      : role.startsWith('broker-') ? ['/dashboard/broker', '/dashboard/buyer']
      : [`/dashboard/${role}`];
    await page.waitForURL((url) => url.origin === baseURL && destinations.includes(url.pathname), {
      timeout: 30_000, waitUntil: 'commit',
    });
    await context.storageState({ path: outFile });
  } catch (error) {
    for (const diagnostic of diagnostics) console.error(diagnostic);
    throw error;
  } finally {
    await context.close();
  }
}

async function seedAccounts(config: FullConfig, seed: LiveSeed) {
  const svc = liveServiceClient();
  const saveSeed = () => writeFileSync(SEED_FILE, JSON.stringify(seed, null, 2));

  const { data: city } = await svc.from('cities').select('id').eq('active', true).limit(1).maybeSingle();
  const { data: category } = await svc.from('categories').select('id').limit(1).maybeSingle();
  if (!city || !category) throw new Error('Live E2E tier needs at least one active city and one category already in the target database.');

  // Two separate client businesses — the whole point is that broker-a must never see clientB's data.
  const { data: clientA, error: clientAErr } = await svc.from('broker_profiles').insert({ name: `${TEST_PREFIX}-client-a`, firm_name: 'E2E Client A' }).select('id').single();
  if (clientAErr || !clientA) throw new Error('Could not seed agency A.');
  seed.clients.push({ id: clientA.id, key: 'client-a', name: `${TEST_PREFIX}-client-a`, firmName: 'E2E Client A' });
  saveSeed();
  const { data: clientB, error: clientBErr } = await svc.from('broker_profiles').insert({ name: `${TEST_PREFIX}-client-b`, firm_name: 'E2E Client B' }).select('id').single();
  if (clientBErr || !clientB) throw new Error('Could not seed agency B.');
  seed.clients.push({ id: clientB.id, key: 'client-b', name: `${TEST_PREFIX}-client-b`, firmName: 'E2E Client B' });
  saveSeed();

  const users: { key: string; email: string; role: 'buyer' | 'seller' | 'broker' | 'admin'; brokerId?: string }[] = [
    { key: 'buyer', email: `${TEST_PREFIX}-buyer@example.com`, role: 'buyer' },
    { key: 'seller', email: `${TEST_PREFIX}-seller@example.com`, role: 'seller' },
    { key: 'broker-a', email: `${TEST_PREFIX}-broker-a@example.com`, role: 'broker', brokerId: clientA.id },
    { key: 'broker-b', email: `${TEST_PREFIX}-broker-b@example.com`, role: 'broker', brokerId: clientB.id },
    { key: 'admin', email: `${TEST_PREFIX}-admin@example.com`, role: 'admin' },
  ];

  for (const u of users) {
    const { data: created, error } = u.key === 'buyer'
      ? await localPublicClient().auth.signUp({ email: u.email, password: TEST_PASSWORD,
        options: { data: { full_name: 'Phase 0A Buyer', phone: '+911234567890' } } })
      : await svc.auth.admin.createUser({ email: u.email, password: TEST_PASSWORD, email_confirm: true });
    if (error || !created.user) throw new Error(`Could not create synthetic ${u.key} account.`);
    seed.users.push({ email: u.email, id: created.user.id, key: u.key });
    saveSeed();
    if (u.key === 'buyer') {
      const { error: confirmation } = await svc.auth.admin.updateUserById(created.user.id, { email_confirm: true });
      if (confirmation) throw new Error('Could not confirm the synthetic buyer email.');
    }
    const { error: profErr } = await svc.from('profiles').update({
      role: u.role === 'admin' ? 'admin' : 'buyer', broker_id: u.brokerId ?? null, onboarded_at: new Date().toISOString(),
    }).eq('id', created.user.id);
    if (profErr) throw new Error(`Could not set role for ${u.email}: ${profErr.message}`);
    if (u.key === 'buyer') continue;
    const { error: capErr } = await svc.from('account_capabilities').update({
      can_sell: u.role === 'seller', is_broker_staff: u.role === 'broker', broker_id: u.brokerId ?? null,
    }).eq('user_id', created.user.id);
    if (capErr) throw new Error('Could not set fixture capabilities.');
  }

  const sellerId = seed.users.find((u) => u.key === 'seller')!.id;

  // Separate review and edit fixtures keep the tests independent of run order.
  for (const purpose of ['pending', 'reject', 'seller-pending']) {
    const { data: pending, error: pendingErr } = await svc.from('properties').insert({
      title: `${TEST_PREFIX} ${purpose} plot`, slug: `${TEST_PREFIX}-${purpose}-${Date.now()}`, listing_type: 'sale',
      category_id: category.id, city_id: city.id, price: 5_00_00_000, area_value: 2, area_unit: 'acre',
      status: 'pending', owner_id: sellerId,
    }).select('id,slug').single();
    if (pendingErr || !pending) throw new Error('Could not seed a pending test listing.');
    seed.properties.push({ id: pending.id, slug: pending.slug, brokerId: null, status: 'pending' });
    saveSeed();
  }

  // One live listing per client, so broker-a and broker-b each have exactly one listing to tell apart.
  for (const [name, client] of [['a', clientA], ['b', clientB]] as const) {
    const { data: prop, error: propErr } = await svc.from('properties').insert({
      title: `${TEST_PREFIX} client-${name} plot`, slug: `${TEST_PREFIX}-client-${name}-${Date.now()}`, listing_type: 'sale',
      category_id: category.id, city_id: city.id, price: 3_00_00_000, area_value: 1.5, area_unit: 'acre',
      status: 'live', broker_id: client.id, owner_id: seed.users.find((u) => u.key === `broker-${name}`)?.id,
    }).select('id,slug').single();
    if (propErr || !prop) throw new Error(`Could not seed client-${name}'s test listing: ${propErr?.message}`);
    seed.properties.push({ id: prop.id, slug: prop.slug, brokerId: client.id, status: 'live' });
    saveSeed();
  }

  const baseURL = config.projects[0]?.use?.baseURL;
  if (baseURL !== `http://127.0.0.1:${appPort}`) throw new Error('Unexpected database browser test app URL.');
  const browser = await chromium.launch();
  try {
    for (const u of seed.users) {
      await captureStorageState(browser, baseURL, u.email, u.key, path.join(AUTH_DIR, `live-${u.key}.json`));
    }
  } finally {
    await browser.close();
  }
}

export default async function globalSetup(config: FullConfig) {
  if (!LIVE_ENABLED) return;
  assertSafeToRunLive();
  const seed: LiveSeed = { users: [], clients: [], properties: [] };
  mkdirSync(AUTH_DIR, { recursive: true });
  writeFileSync(SEED_FILE, JSON.stringify(seed, null, 2), { flag: 'wx' });
  try {
    await seedAccounts(config, seed);
  } catch (error) {
    await globalTeardown();
    throw error;
  }
}
