import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { agencyService, createTeam, localAgencyAccount, userApi, warehouseEnquiry } from './support/agency';
import { LIVE_ENABLED, agencyPhase, restrictLiveBrowser, signInLiveBrowser } from './support/live-db';

test.skip(!LIVE_ENABLED || !agencyPhase, 'Requires an owned agency project.');
test.setTimeout(150_000);

test('two agencies enforce real invites, an enquiry handoff, revocation and private Storage', async ({ browser, baseURL }) => {
  const service = agencyService();
  const [owner, secondOwner, first, second, peer, buyer, seller, admin] = await Promise.all([
    localAgencyAccount('Fixture Alpha owner'), localAgencyAccount('Fixture Bravo owner'),
    localAgencyAccount('Fixture Alpha One'), localAgencyAccount('Fixture Alpha Two'),
    localAgencyAccount('Fixture Bravo staff'), localAgencyAccount('Fixture personal buyer'),
    localAgencyAccount('Fixture personal seller'), localAgencyAccount('Fixture platform admin'),
  ]);
  const adminRole = await service.from('profiles').update({ role: 'admin' }).eq('id', admin.id);
  expect(adminRole.error?.code ?? null).toBeNull();
  const adminApi = await userApi(admin.email);
  const alpha = await createTeam('Fixture Agency Alpha', owner.id, adminApi);
  const bravo = await createTeam('Fixture Agency Bravo', secondOwner.id, adminApi);
  const personalRole = await service.from('account_capabilities').update({ can_sell: true }).in('user_id', [first.id, second.id, seller.id]);
  expect(personalRole.error?.code ?? null).toBeNull();
  const peerRole = await service.from('account_capabilities').update({ is_broker_staff: true, broker_id: bravo }).eq('user_id', peer.id);
  expect(peerRole.error?.code ?? null).toBeNull();
  const buyerPhone = '+12025550123';
  const buyerContact = await service.from('profiles').update({ phone: buyerPhone }).eq('id', buyer.id);
  expect(buyerContact.error?.code ?? null).toBeNull();
  const message = 'Warehouse lease handoff ' + randomUUID();
  const warehouse = await warehouseEnquiry(owner.id, buyer.id, alpha, message);
  const hidden = await service.from('properties').insert({
    title: 'Private industrial land fixture', slug: 'phase0c-industrial-' + randomUUID(), listing_type: 'sale',
    owner_id: owner.id, broker_id: alpha, area_unit: 'acre', status: 'pending',
  }).select('id').single();
  const personal = await service.from('properties').insert({
    title: 'Personal industrial land fixture', slug: 'phase0c-personal-' + randomUUID(), listing_type: 'sale',
    owner_id: second.id, area_unit: 'acre', status: 'pending',
  }).select('id').single();
  if (!hidden.data || !personal.data) throw new Error('Could not create test inventory.');
  const key = owner.id + '/phase0c-' + randomUUID() + '.pdf';
  const file = Buffer.from('%PDF-1.4\n% Synthetic agency verification fixture\n%%EOF\n');
  const upload = await service.storage.from('listing-docs').upload(key, file, { contentType: 'application/pdf' });
  expect(upload.error?.message ?? null).toBeNull();
  const doc = await service.from('verification_documents').insert({ property_id: hidden.data.id, doc_type: 'Title', file_url: key });
  expect(doc.error?.code ?? null).toBeNull();

  const [ownerApi, firstApi, secondApi, peerApi, buyerApi, sellerApi, bravoApi] = await Promise.all(
    [owner, first, second, peer, buyer, seller, secondOwner].map((actor) => userApi(actor.email)),
  );
  const makePage = async () => {
    const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
    await restrictLiveBrowser(context);
    return { context, page: await context.newPage() };
  };
  const [ownerBrowser, firstBrowser, secondBrowser] = await Promise.all([makePage(), makePage(), makePage()]);
  const ownerPage = ownerBrowser.page;
  const firstPage = firstBrowser.page;
  const secondPage = secondBrowser.page;
  await secondPage.setViewportSize({ width: 390, height: 844 });
  const privateRows = async (client: typeof firstApi) => {
    const result = await client.from('enquiries').select('id,message').eq('id', warehouse.id);
    expect(result.error?.code ?? null).toBeNull();
    return result.data;
  };
  try {
    const site = await ownerPage.goto('/blog', { waitUntil: 'commit' });
    expect(site?.status()).toBe(200);
    await expect(ownerPage.getByRole('main')).toBeVisible();

    await signInLiveBrowser(ownerPage, owner.email);
    await ownerPage.goto('/dashboard/broker');
    await expect(ownerPage.getByText(message, { exact: true })).toBeVisible();
    await ownerPage.getByRole('textbox', { name: 'Teammate email' }).fill(first.email);
    await ownerPage.getByRole('button', { name: 'Send invitation' }).click();
    await expect(ownerPage.getByRole('status').filter({ hasText: 'If the account can be invited' })).toBeVisible();
    const sent = await ownerApi.rpc('agency_workspace');
    const invite = sent.data.sent[0].id;
    expect(sent.data.sent[0].recipient_name).toBeNull();
    expect((await peerApi.rpc('agency_decide_invitation', { invite, decision: 'accept' })).error?.code).toBe('42501');
    expect((await peerApi.rpc('agency_set_owner', { agency: bravo, successor: peer.id })).error?.code).toBe('42501');
    expect((await firstApi.rpc('agency_workspace')).data.membership).toBeNull();
    expect(await privateRows(firstApi)).toEqual([]);
    expect(await privateRows(peerApi)).toEqual([]);
    expect(await privateRows(sellerApi)).toEqual([]);
    expect(await privateRows(buyerApi)).toEqual([{ id: warehouse.id, message }]);
    expect((await bravoApi.from('properties').select('id').eq('id', hidden.data.id)).data).toEqual([]);
    expect((await bravoApi.from('properties').select('id').eq('id', warehouse.listing)).data).toEqual([{ id: warehouse.listing }]);
    expect((await bravoApi.from('verification_documents').select('id').eq('property_id', hidden.data.id)).data).toEqual([]);
    expect(Boolean((await bravoApi.storage.from('listing-docs').download(key)).error)).toBe(true);
    const ownerDownload = await ownerApi.storage.from('listing-docs').download(key);
    if (!ownerDownload.data) throw new Error('Agency owner could not read the private fixture.');
    expect(Buffer.from(await ownerDownload.data.arrayBuffer()).equals(file)).toBe(true);

    await signInLiveBrowser(firstPage, first.email);
    await firstPage.goto('/dashboard/invitations');
    await expect(firstPage.getByRole('heading', { name: 'Fixture Agency Alpha' })).toBeVisible();
    await expect(firstPage.getByText('Assigned enquiries only')).toBeVisible();
    await firstPage.getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(firstPage.getByText('Invitation accepted.')).toBeVisible();
    await firstPage.goto('/dashboard/broker');
    await expect(firstPage).toHaveURL(/\/dashboard\/broker$/);
    await expect(firstPage.getByText('No leads yet', { exact: true })).toBeVisible();
    await expect(firstPage.getByText(message, { exact: true })).toHaveCount(0);

    const send = await ownerApi.rpc('agency_create_invitation', { address: second.email, inventory: true });
    expect(send.error?.code ?? null).toBeNull();
    const next = (await secondApi.rpc('agency_workspace')).data.invites[0].id;
    const secondSession = await userApi(second.email);
    const replies = await Promise.all([secondApi, secondSession].map((api) => api.rpc('agency_decide_invitation', { invite: next, decision: 'accept' })));
    expect(replies.map((reply) => reply.data)).toEqual(['accepted', 'accepted']);
    await signInLiveBrowser(secondPage, second.email);
    await secondPage.goto('/dashboard/broker');
    await expect(secondPage.getByText('No leads yet', { exact: true })).toBeVisible();
    await expect(secondPage.getByText(message, { exact: true })).toHaveCount(0);

    await ownerPage.reload({ waitUntil: 'commit' });
    await ownerPage.getByLabel('Responsible teammate').selectOption(first.id);
    await ownerPage.getByRole('button', { name: 'Save assignment' }).click();
    await expect(ownerPage.getByText('Responsible: Fixture Alpha One')).toBeVisible();
    await firstPage.reload({ waitUntil: 'commit' });
    await expect(firstPage.getByText(message, { exact: true })).toBeVisible();
    await expect(firstPage.getByRole('link', { name: 'Call Fixture personal buyer' })).toHaveAttribute('href', `tel:${buyerPhone}`);
    expect(await privateRows(firstApi)).toEqual([{ id: warehouse.id, message }]);
    expect(await privateRows(secondApi)).toEqual([]);
    expect(Boolean((await firstApi.storage.from('listing-docs').download(key)).error)).toBe(true);

    await ownerPage.getByLabel('Responsible teammate').selectOption(second.id);
    await ownerPage.getByRole('button', { name: 'Save assignment' }).click();
    await expect(ownerPage.getByText('Responsible: Fixture Alpha Two')).toBeVisible();
    await firstPage.reload({ waitUntil: 'commit' });
    await expect(firstPage.getByText('No leads yet', { exact: true })).toBeVisible();
    await expect(firstPage.getByText(message, { exact: true })).toHaveCount(0);
    await expect(firstPage.getByRole('link', { name: 'Call Fixture personal buyer' })).toHaveCount(0);
    expect(await privateRows(firstApi)).toEqual([]);
    expect((await firstApi.rpc('update_enquiry_status', { lead: warehouse.id, next_status: 'closed' })).error?.code).toBe('42501');
    await secondPage.reload({ waitUntil: 'commit' });
    await expect(secondPage.getByText(message, { exact: true })).toBeVisible();
    const overflow = await secondPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    const signed = await secondApi.storage.from('listing-docs').createSignedUrl(key, 12);
    if (!signed.data) throw new Error('Authorized staff could not sign the private fixture.');
    expect((await fetch(signed.data.signedUrl)).ok).toBe(true);
    const teammate = ownerPage.getByRole('region', { name: 'Agency team' })
      .getByRole('listitem').filter({ hasText: 'Fixture Alpha Two' });
    await teammate.getByRole('button', { name: 'Revoke membership' }).click();
    await expect(ownerPage.getByRole('status').filter({ hasText: 'Agency membership updated.' })).toBeVisible();
    expect((await fetch(signed.data.signedUrl)).ok).toBe(true);
    expect(await privateRows(secondApi)).toEqual([]);
    expect(Boolean((await secondApi.storage.from('listing-docs').download(key)).error)).toBe(true);
    expect(Boolean((await secondApi.storage.from('listing-docs').createSignedUrl(key, 12)).error)).toBe(true);
    await secondPage.reload({ waitUntil: 'commit' });
    await expect(secondPage).toHaveURL(/\/dashboard\/seller$/);
    await expect(secondPage.getByText('Personal industrial land fixture', { exact: true })).toBeVisible();
    await expect(secondPage.getByText(message, { exact: true })).toHaveCount(0);
    await expect.poll(async () => (await fetch(signed.data.signedUrl)).ok, { timeout: 17_000 }).toBe(false);
    await ownerPage.reload({ waitUntil: 'commit' });
    await expect(ownerPage.getByText('Responsible: Unassigned (owner queue)')).toBeVisible();
    await secondPage.goto('/dashboard/seller');
    await expect(secondPage.getByText('Personal industrial land fixture', { exact: true })).toBeVisible();
    const retained = await ownerApi.from('enquiries').select('assignee_id,assignment_version,status').eq('id', warehouse.id).single();
    expect(retained.data).toEqual({ assignee_id: null, assignment_version: 3, status: 'open' });

    const suspend = await service.from('profiles').update({ suspended_at: new Date().toISOString() }).eq('id', first.id);
    expect(suspend.error?.code ?? null).toBeNull();
    expect((await firstApi.rpc('agency_workspace')).error?.code).toBe('42501');
    await firstPage.reload({ waitUntil: 'commit' });
    await expect(firstPage).toHaveURL(/\/login\?error=account_suspended/);
    const freeze = await service.from('broker_profiles').update({ status: 'suspended' }).eq('id', alpha);
    expect(freeze.error?.code ?? null).toBeNull();
    expect(await privateRows(ownerApi)).toEqual([]);
    expect(Boolean((await ownerApi.storage.from('listing-docs').download(key)).error)).toBe(true);
    expect((await ownerApi.rpc('agency_assign_enquiry', { lead: warehouse.id, assignee: null, expected_version: 3 })).error?.code).toBe('42501');
    await ownerPage.reload({ waitUntil: 'commit' });
    await expect(ownerPage).toHaveURL(/\/dashboard\/buyer$/);
  } finally {
    await Promise.all([ownerBrowser.context.close(), firstBrowser.context.close(), secondBrowser.context.close()]);
    const removed = await service.storage.from('listing-docs').remove([key]);
    expect(Boolean(removed.error)).toBe(false);
  }
});
