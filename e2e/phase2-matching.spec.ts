import { expect, test, type Browser } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { agencyService, createTeam, localAgencyAccount, userApi } from './support/agency';
import { assertSafeToRunLive, LIVE_ENABLED, phase, restrictLiveBrowser, signInLiveBrowser } from './support/live-db';

test.skip(!LIVE_ENABLED || !['phase2', 'phase3'].includes(phase), 'Requires the guarded Phase 2 project.');
test.setTimeout(150_000);

async function context(browser: Browser, baseURL: string | undefined, email?: string, width = 390) {
  const session = await browser.newContext({ baseURL, viewport: { width, height: 880 } });
  await restrictLiveBrowser(session);
  const page = await session.newPage();
  if (email) await signInLiveBrowser(page, email);
  return { session, page };
}

async function fixtures() {
  const service = agencyService();
  const [buyer, other, seller, reviewer, broker] = await Promise.all(['Buyer A', 'Buyer B', 'Seller', 'Reviewer', 'Broker'].map(local => localAgencyAccount('Phase 2 '+local)));
  expect((await service.from('profiles').update({ phone: '+12025550119' }).eq('id', buyer.id)).error).toBeNull();
  expect((await service.from('profiles').update({ role: 'admin' }).eq('id', reviewer.id)).error).toBeNull();
  expect((await service.from('account_capabilities').update({ can_sell: true }).eq('user_id', seller.id)).error).toBeNull();
  await createTeam('Synthetic matching agency', broker.id, await userApi(reviewer.email));
  const city = (await service.from('cities').select('id').eq('slug', 'ghaziabad').single()).data!;
  const category = (await service.from('categories').select('id').eq('slug', 'warehousing').single()).data!;
  const locality = 'Test matching ' + randomUUID().slice(0,8);
  const known = { maintenance: { status: 'stated', amount: '2', basis: 'per_sqft', period: 'month' }, other: { status: 'none' } };
  const items = [{ title: 'Comparable warehouse', usable: '18000', docks: 2 },
    { title: 'Unmeasured warehouse', docks: 0 }, { title: 'Larger warehouse', usable: '19000', docks: 0 }];
  const rows = items.map(({ title, usable, docks }) => ({
    id: randomUUID(), slug: 'phase2-warehouse-' + randomUUID(), title, micro_market: locality, listing_type: 'rent', status: 'live',
    owner_id: seller.id, city_id: city.id, category_id: category.id, asking_basis: 'per_sqft', chargeable_area_sqft: 20000,
    billing_period: 'month', price: 25, area_unit: 'sqft', area_value: 20000, lat: 28.634321, lng: 77.445678,
    details: { warehouse_spec: { ...(usable && { usable: { value: usable, unit: 'sqft' } }),
      docks, approach: { value: '9', unit: 'm' }, ...known } },
  }));
  expect((await service.from('properties').insert(rows)).error).toBeNull();
  expect((await service.from('listing_contacts').insert(rows.map((row) => ({
    property_id: row.id, name: 'Synthetic lister', phone: '+919876500128',
  })))).error).toBeNull();
  return { service, buyer, other, seller, reviewer, broker, rows, locality };
}

test('buyer compares an owned match and consents to one enquiry after a price change and retry', async ({ browser, baseURL }) => {
  const f = await fixtures();
  const buyer = await context(browser, baseURL, f.buyer.email);
  const brokerApi = await userApi(f.broker.email);
  const otherApi = await userApi(f.other.email);
  const buyerApi = await userApi(f.buyer.email);
  try {
    const page = buyer.page;
    await page.goto('/match');
    await expect(page.getByRole('button', { name: 'New requirement', exact: true })).toBeEnabled();
    const cities = page.getByRole('group', { name: 'Cities', exact: true });
    await cities.getByRole('checkbox', { name: 'Ghaziabad', exact: true }).check();
    await cities.getByText('Choose specific localities', { exact: true }).click();
    await cities.getByRole('checkbox', { name: f.locality, exact: true }).check();
    await page.getByRole('combobox', { name: 'Minimum usable area priority', exact: true }).selectOption('required');
    await page.getByRole('textbox', { name: 'Minimum usable area value', exact: true }).fill('18000');
    await page.getByRole('combobox', { name: 'Budget including declared charges priority', exact: true }).selectOption('required');
    await page.getByRole('textbox', { name: 'Budget including declared charges value', exact: true }).fill('550000');
    await page.getByRole('combobox', { name: 'Minimum narrowest approach priority', exact: true }).selectOption('required');
    await page.getByRole('textbox', { name: 'Minimum narrowest approach value', exact: true }).fill('9');
    await page.getByRole('textbox', { name: 'Requirement name', exact: true }).fill('Private warehouse plan');
    await page.getByRole('button', { name: 'Preview matching listings' }).click();
    await expect(page.getByRole('button', { name: 'Meets stated requirements (2)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Needs confirmation (1)' })).toBeVisible();
    await page.getByRole('button', { name: 'Save named requirement' }).click();
    await expect(page.getByRole('button', { name: 'Private warehouse plan', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Comparable warehouse', exact: true })).toBeVisible();

    const first = (await buyerApi.from('buyer_match_requirements').select('id,revision').single()).data!;
    await expect(page.getByRole('region', { name: 'Saved requirements' }).locator('xpath=ancestor::*[@data-no-track][1]')).toHaveAttribute('data-no-track', 'true');
    expect(page.url()).not.toContain(first.id);
    expect((await otherApi.from('buyer_match_requirements').select('id')).data).toEqual([]);
    expect((await brokerApi.from('buyer_match_requirements').select('id')).data).toEqual([]);
    expect((await brokerApi.rpc('marketplace_property_matches', { requirement: first.id })).error?.code).toBe('42501');
    expect((await otherApi.rpc('marketplace_change_match_requirement', { target: first.id, expected: first.revision, operation: 'remove' })).error?.code).toBe('42501');

    await page.getByRole('checkbox', { name: 'Compare Comparable warehouse' }).check();
    await page.getByRole('checkbox', { name: 'Compare Larger warehouse' }).check();
    await page.getByRole('button', { name: 'Compare selected (2/3)' }).click();
    const comparison = page.getByRole('region', { name: 'Selected comparison' });
    await expect(comparison.getByRole('columnheader', { name: 'Comparable warehouse' })).toBeVisible();
    await expect(comparison.getByRole('row', { name: /Budget including/ }).getByText('₹5,40,000.00/month').first()).toBeVisible();
    const opened = buyer.session.waitForEvent('page');
    await page.getByRole('link', { name: 'Comparable warehouse', exact: true }).click();
    const listingTab = await opened;
    await listingTab.getByRole('button', { name: 'Show my requirements' }).click();
    await listingTab.getByRole('combobox', { name: 'Choose a requirement', exact: true }).selectOption(first.id);
    await expect(listingTab.getByRole('region', { name: 'Check a saved requirement' }).getByText('₹5,40,000.00/month')).toBeVisible();
    await listingTab.close();
    await page.getByRole('button', { name: 'Needs confirmation (1)' }).click();
    await page.getByRole('button', { name: 'Ask about missing details' }).click();
    const enquiry = page.getByRole('region', { name: 'Site visit or callback' });
    const consent = enquiry.getByRole('checkbox', { name: /Share my account phone/ });
    await expect(enquiry.getByRole('textbox', { name: 'Notes or questions', exact: true })).toHaveValue(/usable covered area/);
    const leadCount = async () => (await f.service.from('enquiries').select('id', { count: 'exact', head: true })
      .eq('buyer_id', f.buyer.id).eq('property_id', f.rows[1].id).eq('kind','enquiry')).count;
    expect(await leadCount()).toBe(0);
    await enquiry.getByRole('button', { name: 'Discard draft' }).click();
    await expect(enquiry).toHaveCount(0);
    expect(await leadCount()).toBe(0);
    expect((await f.service.from('enquiries').select('id', { count: 'exact', head: true })
      .eq('buyer_id', f.buyer.id).eq('kind', 'unlock')).count).toBe(0);
    await page.getByRole('button', { name: 'Ask about missing details' }).click();
    await expect(enquiry.getByRole('textbox', { name: 'Notes or questions', exact: true })).toHaveValue(/usable covered area/);
    expect((await f.service.from('properties').update({ price: 26 }).eq('id', f.rows[1].id)).error).toBeNull();
    await consent.check();
    await enquiry.getByRole('button', { name: 'Request a callback' }).click();
    await expect(enquiry.getByRole('alert')).toContainText('The asking terms changed');
    await expect(consent).not.toBeChecked();
    expect(await leadCount()).toBe(0);
    await consent.check();
    let interrupted = false;
    await page.route('**/match', async (route) => {
      if (interrupted || route.request().method() !== 'POST' || !route.request().headers()['next-action']) return route.fallback();
      interrupted = true;
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      await route.abort();
    });
    await enquiry.getByRole('button', { name: 'Request a callback' }).click();
    await expect(enquiry.getByRole('alert')).toContainText('response was interrupted');
    expect(await leadCount()).toBe(1);
    await enquiry.getByRole('button', { name: 'Retry same request' }).click();
    await expect(enquiry.getByRole('status')).toContainText('Callback requested');
    expect(await leadCount()).toBe(1);
  } finally {
    await buyer.session.close();
  }
});

test('a buyer manages two requirements across sign-out and an independent account in the same browser', async ({ browser, baseURL }) => {
  const f = await fixtures();
  const buyer = await context(browser, baseURL, f.buyer.email);
  const buyerApi = await userApi(f.buyer.email);
  try {
    const page = buyer.page;
    await page.goto('/match');
    const cities = page.getByRole('group', { name: 'Cities', exact: true });
    const city = cities.getByRole('checkbox', { name: 'Ghaziabad', exact: true });
    const requirements = page.getByRole('region', { name: 'Saved requirements' });
    await expect(requirements.getByRole('button', { name: 'New requirement', exact: true })).toBeEnabled();
    await city.check();
    await cities.getByText('Choose specific localities', { exact: true }).click();
    await cities.getByRole('checkbox', { name: f.locality, exact: true }).check();
    await page.getByRole('combobox', { name: 'Minimum usable area priority', exact: true }).selectOption('required');
    const usableArea = page.getByRole('textbox', { name: 'Minimum usable area value', exact: true });
    const requirementName = page.getByRole('textbox', { name: 'Requirement name', exact: true });
    await usableArea.fill('18000');
    await requirementName.fill('Private warehouse plan');
    await page.getByRole('button', { name: 'Preview matching listings' }).click();
    await expect(page.getByRole('button', { name: 'Meets stated requirements (2)' })).toBeVisible();
    await page.getByRole('button', { name: 'Save named requirement' }).click();
    await expect(requirements.getByRole('button', { name: 'Private warehouse plan', exact: true })).toBeVisible();
    const first = (await buyerApi.from('buyer_match_requirements').select('id').single()).data!;

    if (phase === 'phase3') await page.getByRole('button', { name: 'Edit requirements', exact: true }).click();
    await usableArea.fill('18500');
    await page.getByRole('button', { name: 'Preview matching listings' }).click();
    await expect(page.getByRole('button', { name: 'Meets stated requirements (1)' })).toBeVisible();
    await page.getByRole('button', { name: 'Save named requirement' }).click();
    await expect.poll(async () => (await buyerApi.from('buyer_match_requirements').select('revision').eq('id', first.id).single()).data?.revision).toBe(2);
    await page.getByRole('button', { name: 'Pause requirement' }).click();
    await expect(page.getByRole('button', { name: 'Private warehouse plan · Paused' })).toBeVisible();
    await page.getByRole('button', { name: 'Resume requirement' }).click();
    await expect(page.getByRole('button', { name: 'Meets stated requirements (1)' })).toBeVisible();

    await page.getByRole('button', { name: 'New requirement' }).click();
    await city.check();
    await requirementName.fill('Second named requirement');
    await page.getByRole('button', { name: 'Preview matching listings' }).click();
    await page.getByRole('button', { name: 'Save named requirement' }).click();
    await expect(page.getByRole('button', { name: 'Second named requirement' })).toBeVisible();
    await page.goto('/dashboard/buyer');
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page).not.toHaveURL(/\/dashboard\/buyer/);
    await page.goto('/match');
    await expect(page.getByRole('button', { name: 'Private warehouse plan' })).toHaveCount(0);
    await signInLiveBrowser(page, f.other.email);
    await page.goto('/match');
    await expect(page.getByRole('button', { name: 'Second named requirement' })).toHaveCount(0);
    await page.goto('/dashboard/buyer');
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page).not.toHaveURL(/\/dashboard\/buyer/);
    await signInLiveBrowser(page, f.buyer.email);
    await page.goto('/match');
    await expect(page.getByRole('button', { name: 'Private warehouse plan' })).toBeVisible();
    const second = requirements.getByRole('button', { name: 'Second named requirement', exact: true });
    await second.click();
    await expect(second).toHaveAttribute('aria-pressed', 'true');
    page.once('dialog', (dialog) => dialog.accept());
    await requirements.getByRole('button', { name: 'Remove requirement' }).click();
    await expect(second).toHaveCount(0);
    await expect(requirements.getByRole('button', { name: 'Private warehouse plan', exact: true })).toBeVisible();
    expect((await buyerApi.from('buyer_match_requirements').select('id')).data).toEqual([{ id: first.id }]);
  } finally {
    await buyer.session.close();
  }
});

test('an open listing rechecks its next freshness deadline without cancelling an appointment', async ({ browser, baseURL }) => {
  const f = await fixtures();
  const listing = f.rows[0];
  assertSafeToRunLive();
  const { container } = JSON.parse(readFileSync(`.supabase-local/${phase}/plotss-local.json`,'utf8'));
  const stamp = (expired: boolean) => execFileSync('docker',['exec','-i',container,'psql','-XqAt','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-v','listing='+listing.id], {
    input: expired
      ? "update plotss_journey.availability_events set reported_at=statement_timestamp()-interval '8 days' where property_id=:'listing'::uuid;"
      : "insert into plotss_journey.availability_events(property_id,source,reason,reported_at,revision,terms_version) values (:'listing','seller','confirmed',statement_timestamp()-interval '6 days 23 hours',0,0);",
    stdio: ['pipe','pipe','pipe'],
  });
  stamp(false);
  const buyerApi = await userApi(f.buyer.email);
  const seller = await userApi(f.seller.email);
  const start = new Date(Date.now()+3*86_400_000);
  const ends = new Date(start.getTime()+3_600_000);
  const enquiry = await buyerApi.rpc('marketplace_submit_enquiry', { listing: listing.id, submission: randomUUID(), request: 'visit',
    note: 'Please confirm dock access.', terms_version: 0, starts: start.toISOString(), ends: ends.toISOString(), consent: true });
  expect(enquiry.data?.code).toBe('ok');
  expect((await seller.rpc('marketplace_change_visit', { lead: enquiry.data.id, action: 'confirm', version: 0, assignment: 0 })).data?.code).toBe('ok');
  const visitor = await context(browser, baseURL, undefined, 1440);
  try {
    await visitor.page.goto('/match');
    const cities = visitor.page.getByRole('group', { name: 'Cities', exact: true });
    await cities.getByRole('checkbox', { name: 'Ghaziabad', exact: true }).check();
    await cities.getByText('Choose specific localities', { exact: true }).click();
    await cities.getByRole('checkbox', { name: f.locality, exact: true }).check();
    await visitor.page.getByRole('button', { name: 'Preview matching listings' }).click();
    await expect(visitor.page.getByRole('button', { name: 'Eligible options (3)' })).toBeVisible();
    await expect(visitor.page.getByRole('button', { name: 'Save named requirement' })).toHaveCount(0);
    await visitor.page.clock.install();
    await visitor.page.goto('/listing/'+listing.slug);
    const detail = visitor.page.getByRole('region', { name: 'Warehouse visit details' });
    await expect(detail.getByText('Recently confirmed by lister')).toBeVisible();
    await expect(visitor.page.getByRole('button', { name: 'Check availability before travelling' })).toBeEnabled();
    stamp(true);
    await visitor.page.clock.fastForward(3_600_500);
    await expect(detail.getByText('Availability needs reconfirmation')).toBeVisible();
    expect((await buyerApi.from('enquiries').select('visit_state').eq('id', enquiry.data.id).single()).data?.visit_state).toBe('confirmed');
  } finally { await visitor.session.close(); }
});

