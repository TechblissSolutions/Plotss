import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { agencyService, createTeam, localAgencyAccount, userApi, warehouseEnquiry } from './support/agency';
import { LIVE_ENABLED, restrictLiveBrowser, signInLiveBrowser } from './support/live-db';

test.skip(!LIVE_ENABLED || process.env.PLOTSS_LOCAL_CONTINUATION !== '1', 'Requires the owned continuation stack.');

test('authorized organization selection is isolated to its real session and revoked seats fall back to personal access', async ({ browser, baseURL }) => {
  test.setTimeout(150_000);
  const service = agencyService();
  const coordinator = await localAgencyAccount('Organization fixture coordinator');
  const alphaOwner = await localAgencyAccount('Organization Alpha owner');
  const bravoOwner = await localAgencyAccount('Organization Bravo owner');
  const member = await localAgencyAccount('Organization switching member');
  const buyer = await localAgencyAccount('Organization fixture buyer');
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', coordinator.id)).error?.code ?? null).toBeNull();
  const admin = await userApi(coordinator.email);
  const alpha = await createTeam('Organization fixture Alpha', alphaOwner.id, admin);
  const bravo = await createTeam('Organization fixture Bravo', bravoOwner.id, admin);
  const a = await userApi(alphaOwner.email);
  const b = await userApi(bravoOwner.email);
  const actor = await userApi(member.email);
  for (const [owner, inventory] of [[a, true], [b, false]] as const) {
    expect((await owner.rpc('agency_create_invitation', { address: member.email, inventory })).error?.code ?? null).toBeNull();
    const { data } = await actor.rpc('agency_workspace');
    expect((await actor.rpc('agency_decide_invitation', { invite: data.invites[0].id, decision: 'accept' })).data).toBe('accepted');
  }
  const outsider = await userApi(buyer.email);
  expect((await outsider.rpc('agency_select_session', { agency: bravo })).data).toBe(false);

  const firstMessage = `Alpha assigned ${randomUUID()}`;
  const secondMessage = `Bravo assigned ${randomUUID()}`;
  const first = await warehouseEnquiry(alphaOwner.id, buyer.id, alpha, firstMessage);
  const second = await warehouseEnquiry(bravoOwner.id, buyer.id, bravo, secondMessage);
  expect((await a.rpc('agency_assign_enquiry', { lead: first.id, assignee: member.id, expected_version: 0 })).data).toBe('ok');
  expect((await b.rpc('agency_assign_enquiry', { lead: second.id, assignee: member.id, expected_version: 0 })).data).toBe('ok');
  const privateBravo = await service.from('properties').insert({ title: 'Private Bravo fixture', slug: `bravo-context-${randomUUID()}`,
    listing_type: 'sale', owner_id: bravoOwner.id, broker_id: bravo, area_unit: 'acre', status: 'pending' }).select('id').single();
  expect(privateBravo.error?.code ?? null).toBeNull();

  const view = async () => {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 850 } });
    await restrictLiveBrowser(context);
    const page = await context.newPage();
    await signInLiveBrowser(page, member.email);
    await page.goto('/dashboard/broker');
    return { context, page };
  };
  const switching = await view();
  const independent = await view();
  try {
    await expect(switching.page.getByText(firstMessage, { exact: true })).toBeVisible();
    await expect(independent.page.getByText(firstMessage, { exact: true })).toBeVisible();
    const stale = await switching.context.newPage();
    await stale.goto('/dashboard/broker');
    await stale.goto('/settings');
    await switching.page.goto('/settings');
    await switching.page.getByRole('combobox', { name: 'Active organization' }).selectOption(bravo);
    await switching.page.getByRole('button', { name: 'Switch workspace' }).click();
    await expect(switching.page.getByText(secondMessage, { exact: true })).toBeVisible();
    await expect(switching.page.getByText(firstMessage, { exact: true })).toHaveCount(0);
    await expect(switching.page.getByText('Private Bravo fixture', { exact: true })).toHaveCount(0);
    expect((await (await switching.context.request.get('/api/account/export')).json()).profile.id).toBe(member.id);
    await stale.goBack({ waitUntil: 'domcontentloaded' });
    await expect(stale.getByText(secondMessage, { exact: true })).toBeVisible();
    await expect(stale.getByText(firstMessage, { exact: true })).toHaveCount(0);
    await independent.page.reload();
    await expect(independent.page.getByText(firstMessage, { exact: true })).toBeVisible();
    await expect(independent.page.getByText(secondMessage, { exact: true })).toHaveCount(0);

    expect((await b.rpc('agency_change_membership', { target: member.id, operation: 'revoke' })).error?.code ?? null).toBeNull();
    await switching.page.reload();
    await expect(switching.page).toHaveURL(/\/dashboard\/buyer$/);
    await expect(switching.page.getByText(secondMessage, { exact: true })).toHaveCount(0);
    expect((await switching.context.request.get(`/api/agency/crm?lead=${second.id}`)).status()).toBe(404);
    await independent.page.reload();
    await expect(independent.page.getByText(firstMessage, { exact: true })).toBeVisible();

    expect((await a.rpc('agency_change_membership', { target: member.id, operation: 'revoke' })).error?.code ?? null).toBeNull();
    await independent.page.reload();
    await expect(independent.page).toHaveURL(/\/dashboard\/buyer$/);
    expect((await independent.context.request.get('/api/account/export')).status()).toBe(200);
  } finally {
    await switching.context.close();
    await independent.context.close();
  }
});
