import { expect, test, type Browser, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { agencyService, createTeam, localAgencyAccount, userApi } from './support/agency';
import { assertSafeToRunLive, LIVE_ENABLED, phase, restrictLiveBrowser, signInLiveBrowser } from './support/live-db';

test.skip(!LIVE_ENABLED || !['phase1c', 'phase2', 'phase3'].includes(phase), 'Requires the guarded verification project.');
test.setTimeout(150_000);
test.use({ actionTimeout: 15_000 });

async function signIn(browser: Browser, baseURL: string | undefined, email: string, width = 1440) {
  const context = await browser.newContext({ baseURL, viewport: { width, height: 900 } });
  await restrictLiveBrowser(context);
  const page = await context.newPage();
  await signInLiveBrowser(page, email);
  return { context, page };
}

async function actors() {
  const service = agencyService();
  const [seller, buyer, reviewer] = await Promise.all([
    localAgencyAccount('Phase 1C seller'), localAgencyAccount('Phase 1C buyer'), localAgencyAccount('Phase 1C reviewer'),
  ]);
  expect((await service.from('account_capabilities').update({ can_sell: true }).eq('user_id', seller.id)).error).toBeNull();
  expect((await service.from('profiles').update({ phone: '+12025550126' }).eq('id', buyer.id)).error).toBeNull();
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', reviewer.id)).error).toBeNull();
  return { service, seller, buyer, reviewer };
}

async function createListing(kind: 'warehouse' | 'land', owner: string, broker?: string) {
  const service = agencyService();
  const { data: category } = await service.from('categories').select('id').eq('slug', kind === 'warehouse' ? 'warehousing' : 'industrial').single();
  const { data: city } = await service.from('cities').select('id').eq('slug', 'ghaziabad').single();
  const slug = `phase1c-${kind}-${randomUUID()}`;
  const title = `Synthetic ${kind} ${slug.slice(-8)}`;
  if (!category || !city) throw new Error('Missing local catalogue references.');
  const warehouse = { listing_type: 'rent', price: 25, area_unit: 'sqft', area_value: 20000,
    asking_basis: 'per_sqft', billing_period: 'month', chargeable_area_sqft: 20000,
    details: { warehouse_spec: { usable: { value: '17500', unit: 'sqft' }, docks: 0,
      maintenance: { status: 'stated', amount: '2', basis: 'per_sqft', period: 'month' } } } };
  const land = { listing_type: 'sale', price: 48000000, area_unit: 'sqm', area_value: 2400, asking_basis: 'total',
    details: { land_spec: { offered: { value: '2400', unit: 'sqm' }, price: { amount: '20000', basis: 'per_unit', unit: 'sqm' },
      activity: 'Fabrication', transfer: 'Pending confirmation', upfront: { status: 'stated', amount: '600000', payer: 'buyer' } } } };
  const { data, error } = await service.from('properties').insert({ title, slug, status: 'live', owner_id: owner, broker_id: broker,
    category_id: category.id, city_id: city.id, zone_type: 'Phase 1C test zone', lat: 28.656789, lng: 77.459876,
    ...(kind === 'warehouse' ? warehouse : land),
  }).select('id').single();
  if (error || !data) throw new Error('Could not create the isolated verification listing.');
  expect((await service.from('listing_contacts').insert({ property_id: data.id, name: 'Synthetic lister', phone: '+919876500124' })).error).toBeNull();
  return { id: data.id as string, title, slug, href: `/listing/${slug}` };
}

function seedStaleStatement(listing: string, seller: string) {
  assertSafeToRunLive();
  if (![listing, seller].every((value) => /^[0-9a-f-]{36}$/.test(value))) throw new Error('Invalid synthetic fixture ID.');
  const { container } = JSON.parse(readFileSync(`.supabase-local/${phase}/plotss-local.json`, 'utf8'));
  execFileSync('docker', ['exec', '-i', container, 'psql', '-XqAt', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1',
    '-v', `listing=${listing}`, '-v', `seller=${seller}`], {
    input: "insert into plotss_journey.availability_events(property_id,actor_id,source,reason,reported_at,revision,terms_version) values (:'listing', :'seller','seller','confirmed',statement_timestamp()-interval '8 days',0,0);",
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

function warehouseWorkspace(page: Page, title: string) {
  return page.getByRole('region', { name: 'Listing availability' }).getByRole('listitem').filter({ hasText: title });
}

test('warehouse availability is separate from the buyer request, asking terms and exact visit', async ({ browser, baseURL }) => {
  const { service, seller, buyer } = await actors();
  const listing = await createListing('warehouse', seller.id);
  seedStaleStatement(listing.id, seller.id);
  const owner = await signIn(browser, baseURL, seller.email);
  const tenant = await signIn(browser, baseURL, buyer.email, 390);
  const buyerApi = await userApi(buyer.email);
  try {
    const listingResponse = await tenant.page.goto(listing.href);
    expect(await listingResponse!.text()).not.toMatch(/CLEAR TITLE|Survey Reference|Max Coverage: 60%/i);
    const visitInfo = tenant.page.getByRole('region', { name: 'Warehouse visit details' });
    await expect(visitInfo.getByText('Availability needs reconfirmation', { exact: true })).toBeVisible();
    await expect(visitInfo.getByText('₹5,40,000', { exact: true })).toBeVisible();
    await visitInfo.getByLabel('Minimum usable area (sq ft)').fill('18000');
    await expect(visitInfo.getByText(/500 sq ft short/)).toBeVisible();
    const visitForm = tenant.page.getByRole('region', { name: 'Site visit or callback' });
    const check = tenant.page.getByRole('button', { name: 'Check availability before travelling' });
    await expect(check).toBeEnabled();
    await check.press('Enter');
    await expect(visitForm.getByRole('textbox', { name: 'Notes or questions' })).toHaveValue(/still available/);
    await visitForm.getByRole('button', { name: 'Discard draft' }).click();
    expect((await buyerApi.from('enquiries').select('id').eq('property_id', listing.id)).data).toEqual([]);
    await visitForm.getByRole('combobox', { name: 'Request type' }).selectOption('visit');
    await visitForm.getByRole('textbox', { name: 'Notes or questions' }).fill('Please confirm the original visit window.');
    await visitForm.getByRole('checkbox').check();
    await visitForm.getByRole('button', { name: 'Request a visit' }).click();
    await expect(visitForm.getByRole('status')).toContainText('Waiting for confirmation');
    const saved = await buyerApi.from('enquiries').select('id,requested_start,requested_end').eq('property_id', listing.id).single();
    const lead = saved.data!.id;
    await owner.page.goto('/dashboard/seller');
    const manage = warehouseWorkspace(owner.page, listing.title);
    await expect(manage.getByText('Availability needs reconfirmation', { exact: true })).toBeVisible();
    await owner.page.getByRole('button', { name: 'Confirm requested time' }).click();
    await expect.poll(async () => (await buyerApi.from('enquiries').select('visit_state').eq('id', lead).single()).data?.visit_state).toBe('confirmed');
    await tenant.page.goto('/dashboard/buyer');
    const card = tenant.page.locator('#enquiries').getByRole('listitem').filter({ hasText: listing.title }).first();
    await expect(card.getByText('Confirmed', { exact: true })).toBeVisible();
    const secondTab = await tenant.context.newPage();
    await secondTab.goto(listing.href);
    await Promise.all([
      card.getByRole('button', { name: 'Check availability before travelling' }).click(),
      secondTab.getByRole('button', { name: 'Check availability before travelling' }).click(),
    ]);
    await expect(card.getByText('Availability update requested. Waiting for the lister.')).toBeVisible();
    await owner.page.reload();
    await expect(manage.getByText('1 buyer update requests waiting')).toBeVisible();
    await manage.getByRole('checkbox', { name: 'Also reconfirm the asking terms shown above' }).check();
    await manage.getByRole('button', { name: 'Still available' }).click();
    await expect(manage.getByText('Price reconfirmed for this offer')).toBeVisible();
    await tenant.page.reload();
    await expect(card.getByText(/The lister responded/)).toBeVisible();
    expect((await buyerApi.from('notifications').select('id').eq('title', 'Availability update')).data).toHaveLength(1);
    const confirmed = await buyerApi.from('enquiries').select('visit_state,requested_start,requested_end').eq('id', lead).single();
    expect(confirmed.data).toMatchObject({ visit_state: 'confirmed', requested_start: saved.data!.requested_start, requested_end: saved.data!.requested_end });
    await manage.getByRole('button', { name: 'Temporarily unavailable' }).click();
    await expect(manage.getByRole('button', { name: 'Restore and confirm availability' })).toBeEnabled();
    await expect(manage.getByText('Temporarily unavailable', { exact: true })).toBeVisible();
    await secondTab.goto(listing.href);
    await expect(secondTab.getByRole('heading', { name: 'Listing temporarily unavailable' })).toBeVisible();
    await expect(secondTab.getByRole('region', { name: 'Site visit or callback' })).toHaveCount(0);
    await tenant.page.reload();
    await expect(card.getByText('Availability needs reconfirmation', { exact: true }).first()).toBeVisible();
    await manage.getByRole('button', { name: 'Restore and confirm availability' }).click();
    await expect(manage.getByText('Recently confirmed by lister')).toBeVisible();
    expect((await buyerApi.from('enquiries').select('visit_state').eq('id', lead).single()).data?.visit_state).toBe('reconfirmation');
    await owner.page.getByRole('button', { name: 'Confirm requested time' }).click();
    await expect.poll(async () => (await service.from('enquiries').select('visit_state').eq('id', lead).single()).data?.visit_state).toBe('confirmed');
    owner.page.once('dialog', (dialog) => dialog.accept());
    await owner.page.getByRole('button', { name: 'Mark as rented' }).click();
    await expect.poll(async () => (await service.from('properties').select('status').eq('id', listing.id).single()).data?.status).toBe('sold');
    await tenant.page.reload();
    await expect(card.getByRole('list', { name: 'Visit history' }).getByRole('listitem').filter({ hasText: 'Cancelled' })).toHaveCount(1);
    await expect(card.getByText('₹5,40,000', { exact: true })).toBeVisible();
  } finally {
    await Promise.all([owner.context.close(), tenant.context.close()]);
  }
});

test('industrial plot review uses the exact private document and area, and complaints remain private', async ({ browser, baseURL }) => {
  const { service, seller, buyer, reviewer } = await actors();
  const listing = await createListing('land', seller.id);
  const key = `${seller.id}/private-phase1c-${randomUUID()}.pdf`;
  const pdf = Buffer.from('%PDF-1.4\nSynthetic site plan measurement: 2400 m2\n%%EOF\n');
  expect((await service.storage.from('listing-docs').upload(key, pdf, { contentType: 'application/pdf' })).error).toBeNull();
  const { data: document } = await service.from('verification_documents').insert({ property_id: listing.id, doc_type: 'Site plan', file_url: key })
    .select('id').single();
  const doc = document!.id;
  const admin = await signIn(browser, baseURL, reviewer.email);
  const owner = await signIn(browser, baseURL, seller.email);
  const customer = await signIn(browser, baseURL, buyer.email, 390);
  const ownerApi = await userApi(seller.email);
  const reviewerApi = await userApi(reviewer.email);
  try {
    const verification = customer.page.getByRole('region', { name: 'Property verification' });
    await customer.page.goto(listing.href);
    await expect(verification.getByText(/Evidence supplied/)).toBeVisible();
    await expect(customer.page.getByRole('region', { name: 'Before you visit' }).getByText('₹4,86,00,000', { exact: true })).toBeVisible();
    const adminPath = `/admin/verification?listing=${listing.id}`;
    await admin.page.goto(adminPath);
    const review = admin.page.getByRole('region', { name: 'Review the reported area' });
    await expect(review.getByText(/Plot area · 2400 m²/)).toBeVisible();
    const storedWorkspace = await reviewerApi.rpc('marketplace_fact_review_workspace', { listing: listing.id });
    const stale = storedWorkspace.data.documents[0].version;
    const privateUrl = `/admin/verification/documents/${doc}`;
    expect((await owner.context.request.get(privateUrl, { maxRedirects: 0 })).status()).toBe(404);
    expect((await customer.context.request.get(privateUrl, { maxRedirects: 0 })).status()).toBe(404);
    const downloaded = await admin.context.request.get(privateUrl, { maxRedirects: 0 });
    expect(downloaded.status()).toBe(200);
    expect(downloaded.headers()['location']).toBeUndefined();
    expect(downloaded.headers()['cache-control']).toContain('no-store');
    expect(downloaded.headers()['content-disposition']).toContain('attachment');
    expect((await downloaded.body()).equals(pdf)).toBe(true);
    await owner.page.goto(`/dashboard/edit/${listing.id}`);
    const evidenceEditor = owner.page.getByRole('region', { name: 'Private area evidence' });
    await evidenceEditor.getByLabel('Site plan file').setInputFiles({ name: 'synthetic-site-plan.pdf', mimeType: 'application/pdf', buffer: pdf });
    if (['phase2', 'phase3'].includes(phase)) {
      let interrupted = false;
      await owner.page.route(`**/dashboard/edit/${listing.id}`, async (route) => {
        if (interrupted || route.request().method() !== 'POST' || !route.request().headers()['next-action']) return route.fallback();
        interrupted = true;
        const response = await route.fetch();
        expect(response.ok()).toBe(true);
        await route.abort();
      });
    }
    await evidenceEditor.getByRole('button', { name: 'Replace evidence' }).click();
    if (['phase2', 'phase3'].includes(phase)) {
      await expect(evidenceEditor.getByRole('status')).toContainText('The response was interrupted');
      const attachment = await service.from('verification_documents').select('file_url').eq('id', doc).single();
      expect(Boolean(attachment.data?.file_url && attachment.data.file_url !== key)).toBe(true);
      const currentFile = await service.storage.from('listing-docs').download(attachment.data!.file_url);
      expect(Boolean(currentFile.data && Buffer.from(await currentFile.data.arrayBuffer()).equals(pdf))).toBe(true);
      expect(Boolean((await service.storage.from('listing-docs').download(key)).data)).toBe(true);
      await owner.page.reload();
      await expect(evidenceEditor.getByText('Attachment on file')).toBeVisible();
    } else await expect(evidenceEditor.getByRole('status')).toHaveText('Private evidence saved for review.');
    expect((await reviewerApi.rpc('marketplace_review_fact', { listing: listing.id, revision: 0, document: doc, expected_evidence: stale,
      previous_decision: null, outcome: 'matched', private_reason: '' })).data).toBe('conflict');
    await admin.page.reload();
    await review.getByLabel('Supporting document').selectOption({ index: 1 });
    await review.getByRole('button', { name: 'Record area match' }).click();
    await expect(review.getByRole('status')).toHaveText('Fact review saved.');
    const publicResponse = await customer.page.reload();
    await expect(verification.getByText(/matched the submitted evidence/)).toBeVisible();
    const html = await publicResponse!.text();
    expect([key, seller.id, '28.656789', '77.459876'].some((value) => html.includes(value))).toBe(false);

    await customer.page.getByRole('link', { name: 'Report an availability, price or detail issue' }).click();
    await customer.page.getByLabel('Category').selectOption('price_differs');
    await customer.page.getByLabel('Description').fill('The seller stated a different asking price in this synthetic visit.');
    await customer.page.getByRole('button', { name: 'Submit report', exact: true }).click();
    await expect(customer.page).toHaveURL(/\/report\/submitted\?ref=/);
    const report = await service.from('reports').select('category,reporter_id').eq('property_id', listing.id).single();
    expect(report.data).toEqual({ category: 'price_differs', reporter_id: buyer.id });
    expect((await ownerApi.from('reports').select('id').eq('property_id', listing.id)).data).toEqual([]);
    await customer.page.goto(listing.href);
    await expect(verification.getByText(/matched the submitted evidence/)).toBeVisible();

    await owner.page.goto(`/dashboard/edit/${listing.id}`);
    await owner.page.getByLabel('Offered area', { exact: true }).fill('2500');
    owner.page.once('dialog', (dialog) => dialog.accept());
    await owner.page.getByRole('button', { name: 'Save changes' }).click();
    await expect(owner.page).toHaveURL(/\/dashboard\/seller$/);
    await admin.page.goto('/admin/listings?status=pending');
    await admin.page.locator('section:visible').filter({ has: admin.page.getByRole('heading', { name: listing.title, exact: true }) })
      .getByRole('button', { name: 'Publish', exact: true }).click();
    await expect.poll(async () => (await service.from('properties').select('status').eq('id', listing.id).single()).data?.status).toBe('live');
    await customer.page.goto(listing.href);
    await expect(verification.getByText(/previous area review is no longer current/)).toBeVisible();
    await expect(customer.page.getByRole('region', { name: 'Before you visit' })
      .getByText(/activity-specific permission needs confirmation/i).filter({ visible: true }).first()).toBeVisible();

    const short = await reviewerApi.storage.from('listing-docs').createSignedUrl(key, 8);
    if (!short.data?.signedUrl) throw new Error('Could not create the short-lived authorized evidence fixture.');
    expect((await fetch(short.data.signedUrl)).ok).toBe(true);
    expect((await service.from('profiles').update({ role: 'buyer' }).eq('id', reviewer.id)).error).toBeNull();
    expect((await admin.context.request.get(privateUrl, { maxRedirects: 0 })).status()).toBe(404);
    await expect.poll(async () => (await fetch(short.data!.signedUrl)).ok, { timeout: 15_000 }).toBe(false);
  } finally {
    await Promise.all([admin.context.close(), owner.context.close(), customer.context.close()]);
  }
});

test('availability authorization follows agency inventory and serializes reassignment and closure', async () => {
  const { service, seller, buyer, reviewer } = await actors();
  const [editor, assignee, outside] = await Promise.all([
    localAgencyAccount('Phase 1C inventory editor'), localAgencyAccount('Phase 1C assigned-only teammate'), localAgencyAccount('Phase 1C outside broker'),
  ]);
  const adminApi = await userApi(reviewer.email);
  const agency = await createTeam('Phase 1C owned agency', seller.id, adminApi);
  await createTeam('Phase 1C outside agency', outside.id, adminApi);
  for (const [actor, inventory] of [[editor, true], [assignee, false]] as const) {
    expect((await service.from('account_capabilities').update({ broker_id: agency, is_broker_staff: true, agency_inventory: inventory,
      agency_status: 'active', agency_role: 'staff' }).eq('user_id', actor.id)).error).toBeNull();
  }
  const listing = await createListing('warehouse', seller.id, agency);
  const [ownerApi, editorApi, assignedApi, outsiderApi, buyerApi] = await Promise.all([seller, editor, assignee, outside, buyer].map((actor) => userApi(actor.email)));
  const getRow = async () => (await ownerApi.rpc('marketplace_availability_workspace')).data.find((row: { id: string }) => row.id === listing.id);
  const action = (event: string | null, key = randomUUID()) => ({ listing: listing.id, expected_revision: 0, previous_event: event, request_key: key, operation: 'confirm' });
  expect((await assignedApi.rpc('marketplace_record_availability', action(null))).error?.code).toBe('42501');
  expect((await outsiderApi.rpc('marketplace_record_availability', action(null))).error?.code).toBe('42501');
  expect((await editorApi.rpc('marketplace_record_availability', action(null))).data).toBe('ok');
  const enquiry = await buyerApi.rpc('marketplace_submit_enquiry', { listing: listing.id, submission: randomUUID(), request: 'callback', note: 'Check access details before I leave.', terms_version: 0, consent: true });
  expect(enquiry.data?.code).toBe('ok');
  const lead = enquiry.data.id;
  await ownerApi.rpc('agency_assign_enquiry', { lead, assignee: assignee.id, expected_version: 0 });
  const raced = await Promise.all([
    buyerApi.rpc('marketplace_request_availability', { lead }),
    buyerApi.rpc('marketplace_request_availability', { lead }),
    ownerApi.rpc('agency_assign_enquiry', { lead, assignee: editor.id, expected_version: 1 }),
  ]);
  expect(raced.map((response) => response.data)).toEqual(['pending', 'pending', 'ok']);
  expect((await assignedApi.from('enquiries').select('id').eq('id', lead)).data).toEqual([]);
  expect((await ownerApi.rpc('agency_change_membership', { target: editor.id, operation: 'revoke' })).error).toBeNull();
  const row = await getRow();
  expect(row.pending).toBe(1);
  expect((await editorApi.rpc('marketplace_record_availability', action(row.event))).error?.code).toBe('42501');
  const competition = await Promise.all([
    ownerApi.rpc('marketplace_close_listing', { listing: listing.id }),
    ownerApi.rpc('marketplace_record_availability', action(row.event)),
  ]);
  expect(competition[0].data).toBe(true);
  expect(['ok', 'unavailable']).toContain(competition[1].data);
  expect((await ownerApi.rpc('marketplace_record_availability', action(row.event))).data).toBe('unavailable');
  expect((await buyerApi.from('enquiries').select('id').eq('property_id', listing.id)).data).toHaveLength(1);
  const history = (await buyerApi.rpc('marketplace_buyer_enquiries')).data.find((row: { id: string }) => row.id === lead);
  expect(history.availabilityRequest.state).toBe(competition[1].data === 'ok' ? 'answered' : 'closed');
});
