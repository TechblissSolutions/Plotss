import { expect, test } from '@playwright/test';
import { LIVE_ENABLED, localPublicClient, restrictLiveBrowser, TEST_PASSWORD } from './support/live-db';

test.skip(!LIVE_ENABLED || process.env.PLOTSS_LOCAL_DB_PHASE !== 'phase0b2' || process.env.PLOTSS_AUTH_PROVIDER !== 'supabase',
  'Requires the guarded Phase 0B.2 rollback provider.');

test('Supabase rollback retains the linked seller UUID, listing and permissions', async ({ page, context }) => {
  await restrictLiveBrowser(context);
  const email = 'phase0b2-legacy-link@example.com';
  const client = localPublicClient();
  const auth = await client.auth.signInWithPassword({ email, password: TEST_PASSWORD });
  if (auth.error || !auth.data.user) throw new Error('The linked synthetic legacy seller could not sign in.');
  const { data: account, error } = await client.rpc('current_plotss_account');
  expect(error?.code ?? null).toBeNull();
  expect(account).toBe(auth.data.user.id);
  expect((await client.from('account_capabilities').select('can_sell').single()).data).toEqual({ can_sell: true });
  const { data: profile, error: profileError } = await client.from('profiles').select('onboarded_at').single();
  expect(profileError).toBeNull();
  await page.goto('/login');
  await page.getByPlaceholder('your@email.com', { exact: true }).fill(email);
  await page.getByPlaceholder('Your password', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  const destination = profile?.onboarded_at ? '/dashboard/seller' : '/onboarding';
  await expect(page).toHaveURL(new URL(destination, page.url()).href);
  await page.goto('/dashboard/seller');
  await expect(page.getByText('Phase 0B.2 legacy seller fixture', { exact: true })).toBeVisible();
  const clerkOnlyRoute = await page.request.get('/auth/account', { timeout: 10_000 });
  expect(clerkOnlyRoute.status()).toBe(404);
});
