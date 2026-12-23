import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { LIVE_ENABLED, liveServiceClient, type LiveSeed } from './support/live-db';
import { listingDraftsEnabled } from './support/listing-review';

test.describe('admin panel — structure (demo mode)', () => {
  test.skip(LIVE_ENABLED, 'Demo account fixture.');
  test.use({ storageState: path.join(__dirname, '.auth', 'admin.json') });

  test.beforeEach(async ({ context, baseURL }) => {
    if (!baseURL) throw new Error('The demo fixture requires a local app.');
    const origin = new URL(baseURL).origin;
    await context.route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  });
  for (const [path, heading, empty] of [
    ['/admin/listings', 'Approval queue', 'You are all caught up.'],
    ['/admin/clients', 'Clients', 'No clients yet'],
    ['/admin/users', 'People & Accounts', 'No people found'],
  ]) {
    test(`${heading} loads its empty state`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
      await expect(page.getByText(empty)).toBeVisible();
    });
  }

  // NOTE: there is deliberately no "non-admin is redirected away from /admin" test in this demo-mode
  // block. lib/auth.ts's requireAdmin() reads: `if (!isSupabaseConfigured) { if (NODE_ENV === "production")
  // redirect("/"); return; }` — i.e. it's an intentional local-dev-only bypass that lets anyone (even a
  // signed-out visitor) reach /admin/* when Supabase isn't configured, specifically so admin pages are
  // browsable without a database during local development. It cannot fire in production (NODE_ENV check)
  // and demo mode is never how the deployed app runs, so this isn't exploitable — but it does mean role
  // enforcement for /admin can only be proven against a real Supabase-configured server. See below.
});

test.describe('admin panel — access control (live tier)', () => {
  test.skip(!LIVE_ENABLED, 'requireAdmin() only enforces role when Supabase is configured — see the note above.');

  test('a non-admin role is redirected away from /admin', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: path.join(__dirname, '.auth', 'live-buyer.json') });
    const page = await ctx.newPage();
    await page.goto('/admin/listings');
    await expect(page).not.toHaveURL(/\/admin/);
    await ctx.close();
  });
});

test.describe('admin panel — real actions (live tier)', () => {
  test.skip(!LIVE_ENABLED, 'Requires a real Supabase project — run with E2E_RUN_LIVE=true (see e2e/README.md).');
  test.use({ storageState: path.join(__dirname, '.auth', 'live-admin.json') });

  const seedFile = path.join(__dirname, '.auth', 'live-seed.json');
  let seed: LiveSeed;
  test.beforeAll(() => {
    if (!existsSync(seedFile)) throw new Error('live-seed.json missing — global-setup did not run before this spec.');
    seed = JSON.parse(readFileSync(seedFile, 'utf8'));
  });

  test('approve the seeded pending listing, then reject a fresh one', async ({ page }) => {
    const pending = seed.properties.find((p) => p.status === 'pending' && !p.slug.includes('-seller-') && !p.slug.includes('-reject-'))!;
    const rejected = seed.properties.find((p) => p.slug.includes('-reject-'))!;
    const card = (id: string) => page.locator('section:visible').filter({ has: page.locator(`input[name="id"][value="${id}"]`) });
    const store = liveServiceClient();
    if (listingDraftsEnabled) {
      const admin = seed.users.find((user) => user.key === 'admin')!;
      const seller = seed.users.find((user) => user.key === 'seller')!;
      expect((await store.from('properties').update({ owner_id: admin.id }).eq('id', pending.id)).error).toBeNull();
      try {
        await page.goto('/admin/listings?status=pending');
        const submitted = page.waitForResponse((response) => new URL(response.url()).pathname === '/admin/listings' &&
          response.request().method() === 'POST');
        await card(pending.id).getByRole('button', { name: 'Publish', exact: true }).click();
        expect((await submitted).ok()).toBe(true);
        expect((await store.from('properties').select('status').eq('id', pending.id).single()).data?.status).toBe('pending');
      } finally {
        expect((await store.from('properties').update({ owner_id: seller.id }).eq('id', pending.id)).error).toBeNull();
      }
    }
    await page.goto('/admin/listings?status=pending');
    await card(pending.id).getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(card(pending.id)).toHaveCount(0);
    await card(rejected.id).getByRole('button', { name: 'Reject', exact: true }).click();
    await expect(card(rejected.id)).toHaveCount(0);
    const { data } = await store.from('properties').select('id,status').in('id', [pending.id, rejected.id]);
    expect(data).toEqual(expect.arrayContaining([{ id: pending.id, status: 'live' }, { id: rejected.id, status: 'rejected' }]));
    await page.goto(`/listing/${pending.slug}`);
    await expect(page.locator('#property-detail-page:visible')).toHaveCount(1);
  });

  test('suspending a client hides its listing from public search, reactivating restores it', async ({ page }) => {
    const clientA = seed.clients.find((c) => c.key === 'client-a')!;
    const clientAListing = seed.properties.find((p) => p.brokerId === clientA.id)!;

    await page.goto(`/listing/${clientAListing.slug}`);
    await expect(page.locator('#property-detail-page:visible')).toHaveCount(1);

    await page.goto('/admin/clients');
    const row = page.locator('tr').filter({ hasText: 'E2E Client A' });
    await row.getByRole('button', { name: /Suspend/ }).click();
    await expect(row.getByText('Suspended')).toBeVisible();

    // properties_public_read (migration 0004) requires the owning broker_profiles.status = 'active';
    // suspending it should make the listing 404 for a signed-out visitor immediately.
    const anonCtx = await page.context().browser()!.newContext();
    const anonPage = await anonCtx.newPage();
    const listingPath = `/listing/${clientAListing.slug}`;
    try {
      await anonPage.goto(listingPath);
      await expect(anonPage.getByRole('heading', { name: 'Page unavailable', exact: true })).toBeVisible();
      await expect(anonPage.locator('#property-detail-page')).toHaveCount(0);
    } finally {
      await row.getByRole('button', { name: /Reactivate/ }).click();
      await expect(row.getByText('Active')).toBeVisible();
      await anonCtx.close();
    }
    await page.goto(listingPath);
    await expect(page.locator('#property-detail-page:visible')).toHaveCount(1);
  });

  test('granting and revoking agency staff uses the canonical account capability', async ({ page }) => {
    const buyer = seed.users.find((u) => u.key === 'buyer')!;
    const clientB = seed.clients.find((c) => c.key === 'client-b')!;

    await page.goto(`/admin/users/${buyer.id}`);
    const agency = page.locator('form').filter({ has: page.locator('input[name="capability"][value="is_broker_staff"]') });
    await agency.locator('select[name="brokerId"]').selectOption(clientB.id);
    await agency.getByRole('button', { name: 'Grant', exact: true }).click();
    await expect(page.getByText(clientB.name, { exact: true })).toBeVisible();
    const store = liveServiceClient();
    const membership = () => store.from('account_capabilities').select('is_broker_staff,broker_id,can_buy').eq('user_id', buyer.id).single();
    expect((await membership()).data).toEqual({ is_broker_staff: true, broker_id: clientB.id, can_buy: true });
    await agency.getByRole('button', { name: 'Revoke', exact: true }).click();
    await expect(agency.getByRole('button', { name: 'Grant', exact: true })).toBeVisible();
    expect((await membership()).data).toEqual({ is_broker_staff: false, broker_id: null, can_buy: true });
  });
});
