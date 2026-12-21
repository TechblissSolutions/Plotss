import { expect, test } from '@playwright/test';
import { expectProviderLeadReturned, providerStaffAccount, providerStaffEmail, userApi } from './support/agency';
import { LIVE_ENABLED, agencyPhase, restrictLiveBrowser, signInLiveBrowser } from './support/live-db';

test.skip(!LIVE_ENABLED || !agencyPhase || process.env.PLOTSS_AUTH_PROVIDER !== 'supabase'
  || process.env.PLOTSS_AGENCY_ROLLBACK !== '1', 'Requires the guarded Phase 0C rollback command.');
test.setTimeout(90_000);

test('same linked account remains revoked and retains personal access in Supabase mode', async ({ page, context }) => {
  const actor = await providerStaffAccount();
  if (!actor) throw new Error('Run the Clerk staff journey to create the provider continuity fixture.');
  const api = await userApi(providerStaffEmail);
  expect((await api.rpc('current_plotss_account')).data).toBe(actor.id);
  expect((await api.rpc('agency_workspace')).data.membership).toBeNull();
  const { data: caps } = await api.from('account_capabilities').select('can_sell,can_buy,agency_status').single();
  expect(caps).toEqual({ can_sell: true, can_buy: true, agency_status: 'revoked' });
  const lead = await expectProviderLeadReturned(actor.id);
  expect((await api.from('enquiries').select('id').eq('id', lead)).data).toEqual([]);
  await restrictLiveBrowser(context);
  await signInLiveBrowser(page, providerStaffEmail);
  await expect(page).toHaveURL(/\/dashboard\/seller$/);
  await expect(page.getByRole('heading', { name: 'Provider continuity personal inventory' })).toBeVisible();
  const workspace = await context.newPage();
  await workspace.goto('/dashboard/broker', { waitUntil: 'domcontentloaded' });
  await expect(workspace).toHaveURL(/\/dashboard\/seller$/);
  await expect(workspace.getByRole('heading', { name: 'Provider continuity personal inventory' })).toBeVisible();
  expect((await workspace.request.get('/auth/account')).status()).toBe(404);
});
