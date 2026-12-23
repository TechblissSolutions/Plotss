import { clerk, clerkSetup, setupClerkTestingToken } from '@clerk/testing/playwright';
import { createClient } from '@supabase/supabase-js';
import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { getClerkCheckConfig, isSyntheticClerkEmail } from '../config.mjs';
import { agencyService, createTeam, expectProviderLeadReturned, localAgencyAccount, providerStaffAccount, providerStaffEmail, userApi, warehouseEnquiry } from '../../../e2e/support/agency';
import { liveEndpoint as endpoint, TEST_PASSWORD, marketplacePhase } from '../../../e2e/support/live-db';

const email = process.env.PLOTSS_CLERK_TEST_EMAIL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const config = getClerkCheckConfig();
if (!config || !key || !isSyntheticClerkEmail(email) || process.env.NEXT_PUBLIC_SUPABASE_URL !== endpoint) {
  throw new Error('The approved Clerk Development fixture and guarded local API are required.');
}

test.beforeAll(async () => {
  await clerkSetup({ publishableKey: config.publishableKey });
});

async function signIn(page: Page) {
  await setupClerkTestingToken({ page });
  await page.goto('/login');
  await page.waitForFunction(() => window.Clerk?.loaded === true);
  await expect(page.locator('input[name="identifier"]')).toBeVisible();
  try {
    await clerk.signIn({ page, signInParams: { strategy: 'email_code', identifier: email! } });
  } catch {
    throw new Error('The approved Clerk Development email-code sign-in failed.');
  }
  await page.waitForFunction(() => window.Clerk?.session?.status === 'active', undefined, { timeout: 30_000 });
  await page.goto('/auth/account', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: /^(Set up your Plotss account|Buyer dashboard|Seller dashboard)$/ })).toBeVisible({ timeout: 30_000 });
}

async function clerkApi(page: Page) {
  await page.waitForFunction(() => window.Clerk?.loaded === true);
  const token = await page.evaluate(async () => (await window.Clerk?.session?.getToken()) ?? null);
  if (!token) throw new Error('The real Clerk session token is unavailable.');
  return createClient(endpoint, key!, { accessToken: async () => token });
}

test('real Clerk staff invitation accepts, reads assigned enquiries, and loses access in the same session', async ({ page }) => {
  const service = agencyService();
  const existing = await providerStaffAccount();
  const local = existing ?? await localAgencyAccount('Provider continuity seller', providerStaffEmail);
  const capability = await service.from('account_capabilities').update({ can_sell: true }).eq('user_id', local.id);
  expect(capability.error?.code ?? null).toBeNull();
  const profile = await service.from('profiles').update({ onboarded_at: new Date().toISOString() }).eq('id', local.id);
  expect(profile.error?.code ?? null).toBeNull();

  await signIn(page);
  if (await page.getByRole('heading', { name: 'Set up your Plotss account' }).isVisible()) {
    await page.getByLabel('Existing email').fill(providerStaffEmail);
    await page.getByLabel('Existing password').fill(TEST_PASSWORD);
    await page.getByRole('button', { name: 'Link existing account' }).click();
    await page.waitForURL(/\/dashboard\/seller$/, { waitUntil: 'domcontentloaded', timeout: 20_000 });
  }
  const initial = await clerkApi(page);
  expect((await initial.rpc('current_plotss_account')).data).toBe(local.id);
  const [owner, buyer, admin] = await Promise.all([
    localAgencyAccount('Different Supabase agency owner'),
    localAgencyAccount('Local Clerk-scenario buyer'),
    localAgencyAccount('Local Clerk-scenario admin'),
  ]);
  const adminRole = await service.from('profiles').update({ role: 'admin' }).eq('id', admin.id);
  expect(adminRole.error?.code ?? null).toBeNull();
  const agencyName = `Fixture Clerk staff agency ${randomUUID().slice(0, 8)}`;
  const agency = await createTeam(agencyName, owner.id, await userApi(admin.email));
  const previous = await service.from('account_capabilities').select('broker_id,agency_status').eq('user_id', local.id).single();
  if (previous.data?.broker_id && previous.data.agency_status === 'active') {
    throw new Error('The existing local staff fixture needs its previous membership explicitly revoked.');
  }
  const personalTitle = 'Provider continuity personal inventory';
  const personal = await service.from('properties').select('id')
    .eq('owner_id', local.id).is('broker_id', null).eq('title', personalTitle).maybeSingle();
  if (personal.error) throw new Error('Could not look up the Clerk personal listing fixture.');
  if (!personal.data) {
    const inserted = await service.from('properties').insert({
      title: personalTitle, slug: 'phase0c-clerk-personal-' + randomUUID(),
      listing_type: 'sale', owner_id: local.id, area_unit: 'acre', status: 'pending',
    });
    if (inserted.error) throw new Error('Could not seed the Clerk personal listing fixture.');
  }

  const message = 'Real Clerk assigned warehouse enquiry ' + randomUUID();
  const warehouse = await warehouseEnquiry(owner.id, buyer.id, agency, message, buyer.email);
  const path = owner.id + '/phase0c-provider-' + randomUUID() + '.pdf';
  const { error: uploadError } = await service.storage.from('listing-docs')
    .upload(path, Buffer.from('%PDF-1.4\n%%EOF\n'), { contentType: 'application/pdf' });
  expect(uploadError?.message ?? null).toBeNull();
  const doc = await service.from('verification_documents').insert({ property_id: warehouse.listing, doc_type: 'Private fixture', file_url: path });
  expect(doc.error?.code ?? null).toBeNull();
  const ownerApi = await userApi(owner.email);
  const invite = await ownerApi.rpc('agency_create_invitation', { address: providerStaffEmail, inventory: true });
  expect(invite.error?.code ?? null).toBeNull();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dashboard/invitations');
  const pendingInvitation = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: agencyName, exact: true }) });
  await expect(pendingInvitation.getByText('Agency inventory and assigned enquiries')).toBeVisible();
  const before = await clerkApi(page);
  expect((await before.rpc('agency_workspace')).data.membership).toBeNull();
  expect((await before.from('enquiries').select('id').eq('id', warehouse.id)).data).toEqual([]);
  await pendingInvitation.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByText('Invitation accepted.')).toBeVisible();
  await page.goto('/dashboard/broker');
  await expect(page.getByText(message, { exact: true })).toHaveCount(0);
  const assignment = await ownerApi.rpc('agency_assign_enquiry', {
    lead: warehouse.id, assignee: local.id, expected_version: 0,
  });
  expect(assignment.data).toBe('ok');
  await page.reload({ waitUntil: 'commit' });
  await expect(page.getByText(message, { exact: true })).toBeVisible();
  if (marketplacePhase) {
    await page.getByRole('button', { name: 'Confirm requested time' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: message }).getByText('Confirmed', { exact: true })).toBeVisible();
    const buyerApi = await userApi(buyer.email);
    const saved = await buyerApi.from('enquiries').select('visit_state,requested_start').eq('id', warehouse.id).single();
    expect(saved.data?.visit_state).toBe('confirmed');
    expect(Boolean(saved.data?.requested_start)).toBe(true);
  }
  const assigned = await clerkApi(page);
  expect((await assigned.rpc('current_plotss_account')).data).toBe(local.id);
  expect((await assigned.from('enquiries').select('message').eq('id', warehouse.id).single()).data).toEqual({ message });
  await page.waitForFunction(() => Boolean(window.Clerk?.user?.id));
  const subject = await page.evaluate(() => window.Clerk?.user?.id);
  if (!subject) throw new Error('The approved authenticated identity is unavailable.');
  if (['phase1c', 'phase2', 'phase3'].includes(process.env.PLOTSS_LOCAL_DB_PHASE ?? '')) {
    const buyerApi = await userApi(buyer.email);
    expect((await buyerApi.rpc('marketplace_request_availability', { lead: warehouse.id })).data).toBe('pending');
    await page.reload();
    const offer = page.getByRole('region', { name: 'Listing availability' }).getByRole('listitem').filter({ hasText: 'Warehouse lease fixture' });
    await expect(offer.getByText('1 buyer update requests waiting')).toBeVisible();
    await offer.getByRole('button', { name: 'Still available' }).click();
    await expect(offer.getByText('Recently confirmed by lister')).toBeVisible();
    const items = (await buyerApi.rpc('marketplace_buyer_enquiries')).data;
    expect(items.find((item: { id: string }) => item.id === warehouse.id)?.availabilityRequest.state).toBe('answered');
  }
  if (['phase2', 'phase3'].includes(process.env.PLOTSS_LOCAL_DB_PHASE ?? '')) {
    const spec = { kind: 'warehouse', deal: 'lease', cities: ['ghaziabad'], localities: ['Provider matching district'],
      criteria: { recent: { value: 'yes', unit: 'yes', priority: 'required' } } };
    const { data: requirement, error } = await assigned.rpc('marketplace_change_match_requirement', {
      target: null, expected: null, operation: 'save', title: 'Provider private matching', criteria: spec,
    });
    expect(error?.code ?? null).toBeNull();
    const buyerApi = await userApi(buyer.email);
    expect((await buyerApi.rpc('marketplace_property_matches', { requirement })).error?.code).toBe('42501');
    await page.goto('/match');
    await page.getByRole('button', { name: 'Provider private matching', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Warehouse lease fixture', exact: true })).toBeVisible();
    await page.goto('/dashboard/broker');
  }
  expect((await assigned.storage.from('listing-docs').download(path)).error?.message ?? null).toBeNull();
  const relink = await assigned.rpc('link_clerk_account', {
    p_issuer: config.issuer, p_subject: subject, p_legacy_id: buyer.id, p_verified_email: null, p_display_name: null,
  });
  expect(Boolean(relink.error)).toBe(true);

  const revoke = await ownerApi.rpc('agency_change_membership', { target: local.id, operation: 'revoke' });
  expect(revoke.error?.code ?? null).toBeNull();
  expect((await assigned.from('enquiries').select('id,message').eq('id', warehouse.id)).data).toEqual([]);
  expect(Boolean((await assigned.storage.from('listing-docs').download(path)).error)).toBe(true);
  if (['phase1c', 'phase2', 'phase3'].includes(process.env.PLOTSS_LOCAL_DB_PHASE ?? '')) {
    const denied = await assigned.rpc('marketplace_record_availability', {
      listing: warehouse.listing, expected_revision: 0, previous_event: null, request_key: randomUUID(), operation: 'confirm',
    });
    expect(denied.error?.code).toBe('42501');
  }
  expect((await assigned.rpc('current_plotss_account')).data).toBe(local.id);
  await page.reload({ waitUntil: 'commit' });
  await expect(page).toHaveURL(/\/dashboard\/seller$/);
  await expect(page.getByText(message, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Provider continuity personal inventory' })).toBeVisible();
  const returned = await ownerApi.from('enquiries').select('assignee_id,assignment_version').eq('id', warehouse.id).single();
  expect(returned.data).toEqual({ assignee_id: null, assignment_version: 2 });
  await expectProviderLeadReturned(local.id);
});

test('real Clerk agency continuity keeps the same revoked membership after provider rollback', async ({ page }) => {
  const local = await providerStaffAccount();
  if (!local) throw new Error('The signed-in provider continuity fixture is missing.');
  await signIn(page);
  await expect(page).toHaveURL(/\/dashboard\/seller$/);
  const api = await clerkApi(page);
  expect((await api.rpc('current_plotss_account')).data).toBe(local.id);
  expect((await api.rpc('agency_workspace')).data.membership).toBeNull();
  const caps = await api.from('account_capabilities').select('can_sell,can_buy,agency_status').single();
  expect(caps.data).toEqual({ can_sell: true, can_buy: true, agency_status: 'revoked' });
  const lead = await expectProviderLeadReturned(local.id);
  expect((await api.from('enquiries').select('id').eq('id', lead)).data).toEqual([]);
  if (['phase2', 'phase3'].includes(process.env.PLOTSS_LOCAL_DB_PHASE ?? '')) {
    const personal = await api.from('buyer_match_requirements').select('name,active').eq('name', 'Provider private matching').single();
    expect(personal.data).toEqual({ name: 'Provider private matching', active: true });
  }
  await expect(page.getByRole('heading', { name: 'Provider continuity personal inventory' })).toBeVisible();
});
