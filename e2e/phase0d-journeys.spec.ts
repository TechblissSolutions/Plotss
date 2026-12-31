import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { agencyService, createTeam, localAgencyAccount, userApi } from './support/agency';
import { LIVE_ENABLED, restrictLiveBrowser, signInLiveBrowser, marketplacePhase, warehousePhase } from './support/live-db';

test.skip(!LIVE_ENABLED || !marketplacePhase, 'Requires the owned Phase 0D project.');
test.setTimeout(150_000);
test.use({ actionTimeout: 15_000, navigationTimeout: 20_000 });

async function fixture() {
  const service = agencyService();
  const [tenant, owner, first, second, outsider, anotherBuyer, admin] = await Promise.all([
    localAgencyAccount('Fixture Phase D tenant'), localAgencyAccount('Fixture Phase D owner'),
    localAgencyAccount('Fixture Phase D first agent'), localAgencyAccount('Fixture Phase D second agent'),
    localAgencyAccount('Fixture Phase D outsider'), localAgencyAccount('Fixture Phase D other buyer'),
    localAgencyAccount('Fixture Phase D admin'),
  ]);
  expect((await service.from('profiles').update({ phone: '+12025550123' }).eq('id', tenant.id)).error).toBeNull();
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', admin.id)).error).toBeNull();
  const adminApi = await userApi(admin.email);
  const agency = await createTeam('Fixture Phase D warehouse team', owner.id, adminApi);
  await createTeam('Fixture Phase D other agency', outsider.id, adminApi);
  expect((await service.from('account_capabilities').update({
    broker_id: agency, is_broker_staff: true, agency_inventory: false, agency_status: 'active',
  }).in('user_id', [first.id, second.id])).error).toBeNull();
  const [{ data: city }, { data: otherCity }, { data: category }] = await Promise.all([
    service.from('cities').select('id,name').eq('slug', 'ghaziabad').single(),
    service.from('cities').select('id,name').eq('slug', 'noida').single(),
    service.from('categories').select('id').eq('slug', 'warehousing').single(),
  ]);
  if (!city || !otherCity || !category) throw new Error('Missing local discovery reference data.');
  const ref = randomUUID().slice(0, 8);
  const createListing = async (label: string, type: 'rent' | 'lease' | 'sale', cityId = city.id, knownTerms = true) => {
    const title = `Fixture ${label} ${ref}`;
    const { data, error } = await service.from('properties').insert({
      title, slug: `phase0d-${label.toLowerCase().replaceAll(' ', '-')}-${ref}`, owner_id: owner.id, broker_id: agency,
      status: 'live', city_id: cityId, category_id: category.id, listing_type: type,
      details: cityId === otherCity.id ? { cityLabel: `${city.name} border, ${otherCity.name}` } : {},
      price: type === 'sale' ? 7e7 : 25, area_unit: 'sqft', area_value: 20000,
      asking_basis: type === 'sale' ? 'total' : knownTerms ? 'per_sqft' : null,
      billing_period: type !== 'sale' && knownTerms ? 'month' : null, chargeable_area_sqft: type === 'sale' ? null : 20000,
    }).select('id,slug,title').single();
    if (!data || error) throw new Error('Could not seed a disposable listing.');
    const contact = await service.from('listing_contacts').insert({ property_id: data.id, name: 'Fixture warehouse owner', phone: '+12025550124' });
    expect(contact.error).toBeNull();
    return data as { id: string; slug: string; title: string };
  };
  const listing = await createListing('Warehouse rent', 'rent');
  return { service, tenant, owner, first, second, outsider, anotherBuyer, agency, city, otherCity, listing, createListing };
}

test('warehouse renter finds the right units, saves a requirement and reconciles a lost visit response', async ({ browser, baseURL }) => {
  const f = await fixture();
  const [lease, sale, other, unknown] = await Promise.all([
    f.createListing('Warehouse lease', 'lease'), f.createListing('Warehouse sale', 'sale'),
    f.createListing('Other city rent', 'rent', f.otherCity.id), f.createListing('Unverified rent', 'rent', f.city.id, false),
  ]);
  const open = async (email: string, width: number) => {
    const context = await browser.newContext({ baseURL, viewport: { width, height: 900 } });
    await restrictLiveBrowser(context);
    const page = await context.newPage();
    await signInLiveBrowser(page, email);
    return { context, page };
  };
  const tenant = await open(f.tenant.email, 1440);
  const contexts = [tenant.context];
  const [buyerApi, ownerApi, firstApi, secondApi, outsiderApi, otherBuyerApi] = await Promise.all(
    [f.tenant, f.owner, f.first, f.second, f.outsider, f.anotherBuyer].map((actor) => userApi(actor.email))
  );
  try {
    const searchResult = (listing: { title: string }) => tenant.page.getByRole('link', { name: listing.title, exact: true });
    await tenant.page.goto('/search', { waitUntil: 'domcontentloaded' });
    await tenant.page.getByRole('combobox', { name: 'City', exact: true }).selectOption(f.city.name);
    await tenant.page.getByRole('button', { name: 'Rent', exact: true }).click();
    await expect(tenant.page).toHaveURL(/type=rent/);
    expect(new URL(tenant.page.url()).searchParams.get('city')).toBe(f.city.name);
    await tenant.page.reload({ waitUntil: 'domcontentloaded' });
    await expect(tenant.page.getByRole('button', { name: 'Rent', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(searchResult(f.listing)).toBeVisible();
    for (const unrelated of [sale, lease, other]) await expect(searchResult(unrelated)).toHaveCount(0);
    const searchCard = (listing: { title: string }) => tenant.page.locator('[id^="search-card-"]:visible').filter({ has: searchResult(listing) });
    await expect(searchCard(f.listing).getByText(/5,00,000.*base per month/)).toBeVisible();
    await expect(searchCard(unknown).getByText(/basis and billing period unverified/)).toBeVisible();
    await searchResult(f.listing).click();
    await tenant.page.waitForURL(url => url.pathname === `/listing/${f.listing.slug}`, { waitUntil: 'domcontentloaded' });
    await expect(tenant.page.locator('#property-detail-page:visible')).toHaveCount(1);
    await expect(tenant.page.locator('#key-facts-strip:visible').getByText('Rent asking terms', { exact: true })).toBeVisible();
    await tenant.page.goBack({ waitUntil: 'domcontentloaded' });
    await expect(tenant.page.getByRole('button', { name: 'Rent', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(tenant.page.getByRole('combobox', { name: 'City', exact: true })).toHaveValue(f.city.name);
    await tenant.page.getByRole('button', { name: 'Lease', exact: true }).click();
    await expect(tenant.page.getByRole('button', { name: 'Lease', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(searchResult(lease)).toBeVisible();
    await expect(searchResult(f.listing)).toHaveCount(0);
    await tenant.page.getByRole('button', { name: 'Sale', exact: true }).click();
    await expect(searchResult(sale)).toBeVisible();
    await expect(searchResult(lease)).toHaveCount(0);
    await tenant.page.goto('/search?city=Ghaziabad&type=rent&rentBudget=1&period=month');
    await expect(tenant.page.getByRole('heading', { name: 'No matching parcels for current filters' })).toBeVisible();
    await tenant.page.close();

    const buyerDashboard = await tenant.context.newPage();
    await buyerDashboard.goto('/dashboard/buyer', { waitUntil: 'domcontentloaded' });
    const requirement = buyerDashboard.getByRole('region', { name: 'What are you looking for?' });
    await expect(requirement).toBeVisible();
    const requirementCity = requirement.getByRole('combobox', { name: 'City', exact: true });
    await expect(requirementCity).toBeEnabled();
    await requirementCity.selectOption(f.city.name);
    await requirement.getByRole('combobox', { name: 'Type of land' }).selectOption('Warehousing');
    await requirement.getByRole('combobox', { name: 'Transaction', exact: true }).selectOption('rent');
    await requirement.getByRole('combobox', { name: 'Budget billing period' }).selectOption('month');
    await requirement.getByLabel('Highest budget', { exact: false }).fill('500000');
    await requirement.getByLabel('Minimum area (sq ft)').fill('19000');
    await expect(requirementCity).toHaveValue(f.city.name);
    await requirement.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(requirement.getByRole('status')).toHaveText('Requirement saved.');
    const savedRequirement = await buyerApi.from('buyer_requirements')
      .select('city,category,transaction_type,budget_period,max_budget_cr,min_area_sqft').eq('user_id', f.tenant.id).single();
    expect(savedRequirement.error).toBeNull();
    expect(savedRequirement.data).toEqual({ city: f.city.name, category: 'Warehousing', transaction_type: 'rent',
      budget_period: 'month', max_budget_cr: 0.05, min_area_sqft: 19000 });
    const fresh = await open(f.tenant.email, 390);
    try {
      await fresh.page.goto('/dashboard/buyer', { waitUntil: 'domcontentloaded' });
      const matches = fresh.page.getByRole('region', { name: 'New matches for you' });
      await expect(matches.locator(`a[href="/listing/${f.listing.slug}"]:visible`)).toHaveCount(1);
      for (const unrelated of [sale, lease, other, unknown]) {
        await expect(matches.locator(`a[href="/listing/${unrelated.slug}"]:visible`)).toHaveCount(0);
      }
      expect(await fresh.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const search = await fresh.context.newPage();
      await search.goto('/search', { waitUntil: 'domcontentloaded' });
      await search.getByRole('button', { name: 'Filters', exact: true }).click();
      await search.getByRole('combobox', { name: 'Region', exact: true }).selectOption(f.city.name);
      await search.getByRole('combobox', { name: 'Transaction type', exact: true }).selectOption('Rent');
      await search.getByRole('button', { name: /Apply Filters/ }).click();
      await expect(search.getByRole('link', { name: f.listing.title, exact: true })).toBeVisible();
      await expect(search.getByRole('link', { name: other.title, exact: true })).toHaveCount(0);
    } finally { await fresh.context.close(); }

    const url = `/listing/${f.listing.slug}`;
    const listingPage = await tenant.context.newPage();
    await listingPage.goto(url, { waitUntil: 'domcontentloaded' });
    await listingPage.getByRole('button', { name: /unlock contact details/i }).click();
    await expect(listingPage.getByText('Direct Access Unlocked', { exact: true }).filter({ visible: true })).toBeVisible();
    const privateRows = (api: typeof buyerApi) => api.from('enquiries').select('id,message,visit_state').eq('property_id', f.listing.id);
    expect((await privateRows(ownerApi)).data).toEqual([]);

    const form = listingPage.getByRole('region', { name: 'Site visit or callback' });
    const note = 'Warehouse visit to check the loading area.';
    await form.getByRole('textbox', { name: 'Notes or questions' }).fill(note);
    await form.getByRole('checkbox').check();
    let interrupted = false;
    await listingPage.route(`**${url}`, async (route) => {
      if (interrupted || route.request().method() !== 'POST' || !route.request().headers()['next-action']) return route.fallback();
      interrupted = true;
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      await route.abort();
    });
    await form.getByRole('button', { name: 'Request a visit', exact: true }).evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });
    await expect(form.getByRole('alert')).toContainText('response was interrupted');
    const savedVisit = async () => {
      const { data } = await buyerApi.from('enquiries').select('id,requested_start,requested_end,visit_version,visit_state')
        .eq('property_id', f.listing.id).eq('kind', 'enquiry').single();
      return data;
    };
    const original = await savedVisit();
    if (!original) throw new Error('The browser request did not persist before the simulated loss.');
    await form.getByRole('button', { name: 'Retry same request' }).click();
    await expect(form.getByRole('status').filter({ hasText: 'Waiting for confirmation' })).toBeVisible();
    expect((await savedVisit())?.id).toBe(original.id);
    expect((await privateRows(outsiderApi)).data).toEqual([]);
    expect((await privateRows(secondApi)).data).toEqual([]);
    expect((await privateRows(otherBuyerApi)).data).toEqual([]);
    expect((await otherBuyerApi.rpc('marketplace_change_visit', { lead: original.id, action: 'cancel', version: 0 })).error?.code).toBe('42501');

    const owner = await open(f.owner.email, 1440);
    contexts.push(owner.context);
    await owner.page.goto('/dashboard/broker', { waitUntil: 'domcontentloaded' });
    const ownerLead = owner.page.getByRole('listitem').filter({ hasText: note });
    await ownerLead.getByLabel('Responsible teammate').selectOption(f.first.id);
    await ownerLead.getByRole('button', { name: 'Save assignment' }).click();
    await expect(ownerLead.getByText('Responsible: Fixture Phase D first agent')).toBeVisible();
    const first = await open(f.first.email, 390);
    contexts.push(first.context);
    await first.page.goto('/dashboard/broker', { waitUntil: 'domcontentloaded' });
    const firstLead = first.page.getByRole('listitem').filter({ hasText: note });
    await firstLead.getByRole('button', { name: 'Confirm requested time' }).click();
    await expect(firstLead.getByText('Confirmed', { exact: true })).toBeVisible();
    expect(await savedVisit()).toMatchObject({ id: original.id, requested_start: original.requested_start,
      requested_end: original.requested_end, visit_state: 'confirmed' });

    await owner.page.reload({ waitUntil: 'domcontentloaded' });
    await ownerLead.getByLabel('Responsible teammate').selectOption(f.second.id);
    await ownerLead.getByRole('button', { name: 'Save assignment' }).click();
    await expect(ownerLead.getByText('Responsible: Fixture Phase D second agent')).toBeVisible();
    expect((await privateRows(firstApi)).data).toEqual([]);
    await firstLead.getByRole('button', { name: 'Cancel visit' }).click();
    await expect(first.page.getByText(note, { exact: true })).toHaveCount(0);
    expect((await privateRows(secondApi)).data).toEqual([{ id: original.id, message: note, visit_state: 'confirmed' }]);
    const revoked = await ownerApi.rpc('agency_change_membership', { target: f.second.id, operation: 'revoke' });
    expect(revoked.error).toBeNull();
    expect((await privateRows(secondApi)).data).toEqual([]);
    await owner.page.reload({ waitUntil: 'domcontentloaded' });
    await expect(ownerLead.getByText('Responsible: Unassigned (owner queue)')).toBeVisible();
    await buyerDashboard.reload({ waitUntil: 'domcontentloaded' });
    const timeline = buyerDashboard.locator('#enquiries').getByRole('listitem').filter({ hasText: f.listing.title }).first();
    await expect(timeline.getByText('Confirmed', { exact: true })).toBeVisible();
    await expect(timeline.getByRole('list', { name: 'Visit history' }).getByRole('listitem')).toHaveCount(2);
    if (warehousePhase) {
      const edit = `/dashboard/edit/${f.listing.id}`;
      const editorAccount = await localAgencyAccount('Fixture warehouse inventory editor');
      expect((await f.service.from('account_capabilities').update({ broker_id: f.agency, is_broker_staff: true,
        agency_inventory: true, agency_status: 'active', agency_role: 'staff' }).eq('user_id', editorAccount.id)).error).toBeNull();
      const editor = await open(editorAccount.email, 1440);
      contexts.push(editor.context);
      await editor.page.goto(edit);
      await expect(editor.page.getByRole('region', { name: 'Warehouse specifications' })).toBeVisible();
      const agencyEdit = await f.createListing('Agency warehouse edit', 'lease', f.city.id, false);
      await editor.page.goto('/dashboard/broker');
      const legacyRow = editor.page.locator('div.py-4').filter({ has: editor.page.getByRole('heading', { name: agencyEdit.title, exact: true }) });
      await legacyRow.getByRole('link', { name: 'Edit listing', exact: true }).click();
      await expect(editor.page).toHaveURL(new RegExp(`/dashboard/edit/${agencyEdit.id}$`));
      await editor.page.getByLabel('Usable covered area', { exact: true }).fill('18500');
      await editor.page.getByLabel('Chargeable area (sq ft)', { exact: true }).fill('19000');
      editor.page.once('dialog', (dialog) => dialog.accept());
      await editor.page.getByRole('button', { name: 'Save changes' }).click();
      await expect(editor.page).toHaveURL(/\/dashboard\/broker$/);
      const saved = await f.service.from('properties').select('status,warehouse_usable_sqft,chargeable_area_sqft,billing_period,asking_basis').eq('id', agencyEdit.id).single();
      expect(saved.data).toEqual({ status: 'pending', warehouse_usable_sqft: 18500, chargeable_area_sqft: 19000, billing_period: null, asking_basis: null });
      expect((await f.service.from('properties').update({ chargeable_area_sqft: 19000.125 }).eq('id', agencyEdit.id)).error).toBeNull();
      await editor.page.goto(`/dashboard/edit/${agencyEdit.id}`);
      await expect(editor.page.getByLabel('Chargeable area (sq ft)', { exact: true })).toHaveValue('19000.125');
      await editor.page.getByLabel('Description', { exact: false }).fill('Synthetic description updated without changing legacy billed area.');
      await editor.page.getByRole('button', { name: 'Save changes' }).click();
      await expect(editor.page).toHaveURL(/\/dashboard\/broker$/);
      const precision = await f.service.from('properties').select('chargeable_area_sqft').eq('id', agencyEdit.id).single();
      expect(precision.data?.chargeable_area_sqft).toBe(19000.125);
      for (const [actor, api] of [[first.page, firstApi], [(await open(f.outsider.email, 1440)).page, outsiderApi]] as const) {
        if (actor !== first.page) contexts.push(actor.context());
        await actor.goto('/dashboard/broker');
        await expect(actor.locator(`a[href="${edit}"]`)).toHaveCount(0);
        await actor.goto(edit);
        await expect(actor.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
        const denied = await api.from('properties').update({ details: { warehouse_spec: { docks: 3 } } }).eq('id', f.listing.id);
        expect(denied.error?.code).toBe('42501');
      }
      const confirmed = await f.service.from('enquiries').select('confirmed_by,assignee_id').eq('id', original.id).single();
      expect(confirmed.data).toEqual({ confirmed_by: f.first.id, assignee_id: null });
      const stale = await tenant.context.newPage();
      await stale.goto(url);
      const staleForm = stale.getByRole('region', { name: 'Site visit or callback' });
      await staleForm.getByRole('combobox', { name: /^Request type/ }).selectOption('callback');
      await staleForm.locator('textarea').fill('Please confirm that this space is still available.');
      await staleForm.getByRole('checkbox').check();
      const warehouseRow = owner.page.locator('div.py-4').filter({ has: owner.page.getByRole('heading', { name: f.listing.title, exact: true }) });
      owner.page.once('dialog', (dialog) => dialog.accept());
      await warehouseRow.getByRole('button', { name: 'Mark as rented', exact: true }).click();
      await expect(warehouseRow.getByText('Rented', { exact: true }).first()).toBeVisible();
      await staleForm.getByRole('button', { name: 'Request a callback' }).click();
      await expect(staleForm.getByRole('alert')).toHaveText('This listing is unavailable.');
      await buyerDashboard.reload({ waitUntil: 'domcontentloaded' });
      await expect(timeline.getByText('Cancelled', { exact: true }).first()).toBeVisible();
      await listingPage.goto(url);
      await expect(listingPage.locator('#enquiry-schedule-form')).toHaveCount(0);
    }
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

test('ordinary concurrent requests cannot double charge, confirm a stale version or leave a closed visit active', async () => {
  const f = await fixture();
  const [buyer, owner, duplicate] = await Promise.all([userApi(f.tenant.email), userApi(f.owner.email), userApi(f.tenant.email)]);
  const nextDay = Date.now() + 2 * 86_400_000;
  const window = { starts: new Date(nextDay).toISOString(), ends: new Date(nextDay + 3600_000).toISOString() };
  const payload = { listing: f.listing.id, submission: randomUUID(), request: 'visit', note: 'Concurrent visit fixture',
    consent: true, terms_version: 0, ...window };
  const submits = await Promise.all([buyer.rpc('marketplace_submit_enquiry', payload), duplicate.rpc('marketplace_submit_enquiry', payload)]);
  expect(submits.every((r) => r.data?.code === 'ok')).toBe(true);
  expect(submits[0].data.id).toBe(submits[1].data.id);
  expect(submits.filter((r) => r.data.replayed)).toHaveLength(1);
  expect((await buyer.rpc('marketplace_submit_enquiry', { ...payload, note: 'Changed payload' })).data?.code).toBe('reused');
  const lead = submits[0].data.id;
  const conflicts = await Promise.all([
    owner.rpc('marketplace_change_visit', { lead, action: 'confirm', version: 0, assignment: 0 }),
    buyer.rpc('marketplace_change_visit', { lead, action: 'cancel', version: 0 }),
  ]);
  expect(conflicts.map((r) => r.data?.code).sort()).toEqual(['conflict', 'ok']);
  const next = await f.createListing('Closure race', 'lease');
  const request = await buyer.rpc('marketplace_submit_enquiry', { ...payload, listing: next.id, submission: randomUUID() });
  expect(request.data?.code).toBe('ok');
  const [confirmation, closure] = await Promise.all([
    owner.rpc('marketplace_change_visit', { lead: request.data.id, action: 'confirm', version: 0, assignment: 0 }),
    owner.rpc('marketplace_close_listing', { listing: next.id }),
  ]);
  expect(closure.data).toBe(true);
  expect(['ok', 'conflict']).toContain(confirmation.data?.code);
  const closed = await buyer.from('enquiries').select('visit_state').eq('id', request.data.id).single();
  expect(closed.data?.visit_state).toBe('cancelled');
  const unavailable = await buyer.rpc('marketplace_reveal_contact', { listing: next.id });
  expect(unavailable.data).toEqual({ code: 'unavailable' });
});
