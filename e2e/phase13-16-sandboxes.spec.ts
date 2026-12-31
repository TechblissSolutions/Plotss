import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { agencyService, createTeam, localAgencyAccount, userApi, warehouseEnquiry } from './support/agency';
import { LIVE_ENABLED, restrictLiveBrowser, signInLiveBrowser } from './support/live-db';

test.skip(!LIVE_ENABLED || process.env.PLOTSS_LOCAL_CONTINUATION !== '1', 'Requires the owned continuation stack.');

test('notification channels persist and the owned worker delivers a due operational reminder', async ({ page }) => {
  test.skip(process.env.PLOTSS_CONTINUATION_FRESH === '1', 'Worker proof uses the forward-upgrade runner.');
  test.setTimeout(90_000);
  const admin = await localAgencyAccount('Notification coordinator');
  const owner = await localAgencyAccount('Notification recipient');
  const buyer = await localAgencyAccount('Notification buyer');
  expect((await agencyService().from('profiles').update({ role: 'admin' }).eq('id', admin.id)).error).toBeNull();
  const agency = await createTeam('Synthetic notification agency', owner.id, await userApi(admin.email));
  const ownerApi = await userApi(owner.email);
  const lead = await warehouseEnquiry(owner.id, buyer.id, agency, 'Synthetic reminder fixture', buyer.email);
  expect((await ownerApi.rpc('agency_assign_enquiry', { lead: lead.id, assignee: owner.id, expected_version: 0 })).data).toBe('ok');
  await restrictLiveBrowser(page.context());
  await signInLiveBrowser(page, owner.email);
  await page.goto('/settings');
  await page.getByLabel('Local email sink').check();
  await page.getByRole('button', { name: 'Save notification preferences' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Notification preferences saved.' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Local email sink')).toBeChecked();
  expect((await ownerApi.rpc('crm_notice_settings')).data.channels).toEqual(['in-app', 'mail-sink']);
  const reminder = { target: lead.id, event: randomUUID(), expected: 0, assigned_version: 1,
    next_stage: 'contacted', next_action: new Date(Date.now() - 60_000).toISOString() };
  expect((await ownerApi.rpc('crm_change_lead', reminder)).data).toBe('applied');
  expect((await ownerApi.rpc('crm_change_lead', reminder)).data).toBe('duplicate');
  const before = await ownerApi.from('notifications').select('id').eq('user_id', owner.id).eq('title', 'Lead follow-up');
  expect(before.data).toEqual([]);
  const worker = await promisify(execFile)(process.execPath, ['scripts/supabase-local.mjs', 'continuation-watch'], {
    env: { ...process.env, PLOTSS_CONTINUATION_WORKER_ROUNDS: '2' }, timeout: 45_000,
  });
  expect(worker.stdout).toMatch(/Completed 2 owned worker rounds: \{"delivered":2\}/);
  const delivered = await ownerApi.from('notifications').select('id').eq('user_id', owner.id).eq('title', 'Lead follow-up');
  expect(delivered.error).toBeNull();
  expect(delivered.data).toHaveLength(1);
  const outside = await (await userApi(buyer.email)).from('notifications').select('id').eq('id', delivered.data?.[0].id);
  expect(outside.data).toEqual([]);
});

test('sponsored preview is separate from organic ranking and concurrent duplicate spend is bounded', async ({ page, baseURL }) => {
  const service = agencyService();
  const admin = await localAgencyAccount('Campaign reviewer');
  const owner = await localAgencyAccount('Campaign owner');
  const viewer = await localAgencyAccount('Campaign viewer');
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', admin.id)).error).toBeNull();
  const adminApi = await userApi(admin.email);
  const ownerApi = await userApi(owner.email);
  const viewerApi = await userApi(viewer.email);
  const agency = await createTeam('Synthetic sponsor agency', owner.id, adminApi);
  const lead = await warehouseEnquiry(owner.id, viewer.id, agency, 'Synthetic campaign fixture', viewer.email);
  const listing = await service.from('properties').select('id,slug,title,cities(name)').eq('id', lead.listing).single();
  expect(listing.error).toBeNull();
  const offer = listing.data!;
  const city = (offer.cities as unknown as { name: string }).name;
  const filters = { city, q: 'Warehouse lease fixture' };
  const organicBefore = await service.rpc('marketplace_search', { filters });
  expect(organicBefore.error).toBeNull();
  const terms = { target: offer.id, starts: new Date(Date.now() - 60_000).toISOString(),
    ends: new Date(Date.now() + 60_000).toISOString(), budget: 100, cost: 100, cap: 1 };
  const draft = await adminApi.rpc('ads_draft', terms);
  expect(draft.error).toBeNull();
  expect(draft.data).toBeTruthy();
  expect((await adminApi.rpc('ads_review', { target: draft.data, activate: true })).data).toBe(true);
  const path = `/search/sponsored?${new URLSearchParams({ city })}`;
  await restrictLiveBrowser(page.context());
  await signInLiveBrowser(page, viewer.email);
  await page.goto(path);
  await expect(page.getByText('No eligible sponsored placement for this city.')).toBeVisible();
  expect((await viewerApi.rpc('ads_owner_consent', { target: draft.data, activate: true })).data).toBe(false);
  expect((await ownerApi.rpc('ads_owner_consent', { target: draft.data, activate: true })).data).toBe(true);
  await page.reload();
  const sponsored = page.getByRole('region', { name: 'Sponsored placement' });
  await expect(sponsored.getByRole('link', { name: offer.title })).toHaveAttribute('href', `/listing/${offer.slug}`);
  await expect(sponsored.getByText('Sponsored', { exact: true })).toBeVisible();
  expect((await service.rpc('marketplace_search', { filters })).data).toEqual(organicBefore.data);
  const eventId = randomUUID();
  const post = () => page.request.post('/api/marketplace/sponsor', {
    headers: { Origin: String(baseURL) }, data: { campaignId: draft.data, eventId },
  });
  const results = await Promise.all([post(), post()]);
  expect((await Promise.all(results.map(response => response.json()))).map(body => body.result).sort())
    .toEqual(['applied', 'duplicate']);
  expect((await ownerApi.rpc('ads_campaign_summary', { target: draft.data })).data)
    .toMatchObject({ spentMinor: '100', budgetMinor: '100', impressions: 1 });
  expect((await viewerApi.rpc('ads_campaign_summary', { target: draft.data })).data).toBeNull();
  await page.reload();
  await expect(page.getByText('No eligible sponsored placement for this city.')).toBeVisible();
  expect((await service.rpc('marketplace_search', { filters })).data).toEqual(organicBefore.data);
});
