import { expect, test } from '@playwright/test';
import { agencyService, createTeam, localAgencyAccount, userApi, warehouseEnquiry } from './support/agency';
import { LIVE_ENABLED, restrictLiveBrowser, signInLiveBrowser } from './support/live-db';

test.skip(!LIVE_ENABLED || process.env.PLOTSS_LOCAL_CONTINUATION !== '1', 'Requires the owned continuation stack.');

test('agency pipeline persists a follow-up and filters and denies a stale reassigned editor', async ({ browser, baseURL }, testInfo) => {
  test.setTimeout(150_000);
  const service = agencyService();
  const admin = await localAgencyAccount('CRM fixture coordinator');
  const owner = await localAgencyAccount('CRM fixture owner');
  const staff = await localAgencyAccount('CRM fixture assigned staff');
  const buyer = await localAgencyAccount('CRM fixture buyer');
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', admin.id)).error?.code ?? null).toBeNull();
  const agency = await createTeam('CRM fixture agency', owner.id, await userApi(admin.email));
  const ownerApi = await userApi(owner.email);
  const staffApi = await userApi(staff.email);
  expect((await ownerApi.rpc('agency_create_invitation', { address: staff.email })).error?.code ?? null).toBeNull();
  const workspace = await staffApi.rpc('agency_workspace');
  expect((await staffApi.rpc('agency_decide_invitation', { invite: workspace.data.invites[0].id, decision: 'accept' })).data).toBe('accepted');
  const lead = await warehouseEnquiry(owner.id, buyer.id, agency, 'Synthetic visit request', buyer.email);
  expect((await ownerApi.rpc('agency_assign_enquiry', { lead: lead.id, assignee: staff.id, expected_version: 0 })).data).toBe('ok');
  const open = async (width: number) => {
    const context = await browser.newContext({ baseURL, viewport: { width, height: 850 } });
    await restrictLiveBrowser(context);
    const page = await context.newPage();
    await signInLiveBrowser(page, staff.email);
    await page.goto('/dashboard/broker/crm');
    return { context, page };
  };
  const first = await open(390);
  try {
    await test.step('edit the assigned lead without modifying the observed visit', async () => {
      await expect(first.page.getByText('1 matching leads')).toBeVisible();
      await first.page.getByRole('link', { name: 'Review lead for Warehouse lease fixture' }).click();
      await first.page.getByLabel('Pipeline stage').selectOption('contacted');
      await first.page.getByLabel('Follow-up (UTC)').fill(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
      await first.page.getByLabel('Internal note').fill('Synthetic callback completed.');
      await first.page.getByRole('button', { name: 'Save lead update' }).focus();
      await first.page.keyboard.press('Enter');
      await expect(first.page.getByRole('status')).toContainText('Lead update saved.');
      await expect(first.page.getByText('Synthetic callback completed.')).toBeVisible();
      expect((await ownerApi.rpc('crm_list_leads', { agency })).data.items[0]).toMatchObject({ stage: 'contacted', visit_state: 'requested' });
    });
    await test.step('load saved filters from a separate session', async () => {
      const filterStage = first.page.getByRole('combobox', { name: 'Stage', exact: true });
      await expect(filterStage).toBeVisible();
      await filterStage.selectOption('contacted');
      await first.page.getByLabel('Assigned to me').check();
      await first.page.getByRole('button', { name: 'Save filters' }).click();
      await expect(first.page).toHaveURL(/\/dashboard\/broker\/crm$/);
      const second = await open(1280);
      try {
        await expect(second.page.getByRole('combobox', { name: 'Stage', exact: true })).toHaveValue('contacted');
        await expect(second.page.getByLabel('Assigned to me')).toBeChecked();
        await expect(second.page.getByText('1 matching leads')).toBeVisible();
      } finally { await second.context.close(); }
    });
    await test.step('deny the same form after loss of assignment', async () => {
      await first.page.getByRole('link', { name: 'Review lead for Warehouse lease fixture' }).click();
      await expect(first.page.getByText('Synthetic callback completed.')).toBeVisible();
      expect(await first.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
      await first.page.screenshot({ path: testInfo.outputPath('crm-mobile.png') });
      expect((await ownerApi.rpc('agency_assign_enquiry', { lead: lead.id, assignee: null, expected_version: 1 })).data).toBe('ok');
      await first.page.getByLabel('Internal note').fill('This stale update must not be recorded.');
      await first.page.getByRole('button', { name: 'Save lead update' }).click();
      await expect(first.page.getByRole('alert').filter({ hasText: 'Your access to this lead changed.' })).toBeVisible();
      await expect(first.page.getByText('No leads match these filters.')).toBeVisible();
      expect((await staffApi.rpc('crm_lead_activity', { target: lead.id })).data).toBeNull();
      expect((await ownerApi.rpc('crm_lead_activity', { target: lead.id })).data).toEqual([expect.objectContaining({ note: 'Synthetic callback completed.' })]);
    });
  } finally { await first.context.close(); }
});
