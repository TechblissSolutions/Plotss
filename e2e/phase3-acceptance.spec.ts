import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { agencyService, localAgencyAccount, userApi } from './support/agency';
import { LIVE_ENABLED, phase, restrictLiveBrowser, signInLiveBrowser } from './support/live-db';

test.skip(!LIVE_ENABLED || phase !== 'phase3', 'Requires the guarded Phase 3 database.');

test('the twentieth named requirement is atomic and its owner can edit, remove and reuse the slot', async () => {
  const member = await localAgencyAccount('Synthetic capacity buyer');
  const other = await localAgencyAccount('Synthetic capacity second buyer');
  const client = await userApi(member.email);
  const secondSession = await userApi(member.email);
  const otherClient = await userApi(other.email);
  const scope = { kind: 'warehouse', deal: 'rent', cities: ['ghaziabad'], localities: [], criteria: {} };
  const create = (api: typeof client, name: string) => api.rpc('marketplace_change_match_requirement', {
    target: null, expected: null, operation: 'save', title: name, criteria: scope,
  });
  expect((await agencyService().from('buyer_requirements').upsert({ user_id: member.id, city: 'Ghaziabad', category: 'Warehousing',
    min_area_sqft: 20000, max_budget_cr: 0.055, transaction_type: 'lease', budget_period: 'month' }, { onConflict: 'user_id' })).error).toBeNull();
  const generic = await client.from('buyer_requirements').select('*');
  expect(generic.error).toBeNull();
  expect(generic.data).toHaveLength(1);
  for (let index = 1; index <= 19; index++) expect((await create(client, `Capacity fixture ${index}`)).error).toBeNull();

  const raced = await Promise.all([create(client, 'First at boundary'), create(secondSession, 'Second at boundary')]);
  expect(raced.map(({ error }) => error?.code ?? 'ok').sort()).toEqual(['23514', 'ok']);
  const target = raced.find(({ error }) => !error)?.data;
  expect(typeof target).toBe('string');
  expect((await create(client, 'Rejected twenty-first')).error?.code).toBe('23514');
  expect((await otherClient.from('buyer_match_requirements').select('id').eq('id', target)).data).toEqual([]);
  expect((await client.rpc('marketplace_change_match_requirement', { operation: 'save', target, expected: 1, title: 'Edited at capacity', criteria: scope })).error).toBeNull();
  const edited = await client.from('buyer_match_requirements').select('name,revision').eq('id', target).single();
  expect(edited.data).toEqual({ name: 'Edited at capacity', revision: 2 });
  expect((await client.rpc('marketplace_change_match_requirement', { operation: 'remove', target, expected: 2 })).error).toBeNull();
  expect((await create(client, 'Reused position')).error).toBeNull();
  expect((await client.from('buyer_match_requirements').select('id')).data).toHaveLength(20);
  expect((await client.from('buyer_requirements').select('*')).data).toEqual(generic.data);
});

test('a suggested threshold includes offers beyond page one, cancels cleanly and does not leak private criteria', async ({ browser, baseURL }) => {
  test.setTimeout(90_000);
  const service = agencyService();
  const [buyer, owner] = await Promise.all([localAgencyAccount('Synthetic alternatives buyer'), localAgencyAccount('Synthetic alternatives owner')]);
  expect((await service.from('account_capabilities').update({ can_sell: true }).eq('user_id', owner.id)).error).toBeNull();
  const [cities, category] = await Promise.all([
    service.from('cities').select('id,slug').in('slug', ['ghaziabad', 'noida']),
    service.from('categories').select('id').eq('slug', 'warehousing').single(),
  ]);
  const seed = randomUUID().slice(0, 8);
  const locality = 'Synthetic alternatives zone ' + seed;
  const name = 'Private alternative sentinel ' + seed;
  const ids = Array.from({ length: 27 }, (_, index) => `${seed}-0000-4000-8000-${String(index + 1).padStart(12, '0')}`);
  const near = cities.data?.find((city) => city.slug === 'ghaziabad')?.id;
  const outside = cities.data?.find((city) => city.slug === 'noida')?.id;
  expect(near && outside && category.data?.id).toBeTruthy();
  expect((await service.from('properties').insert(ids.map((id, index) => ({
    id, owner_id: owner.id, city_id: index === 26 ? outside : near, category_id: category.data!.id, slug: `alternative-${seed}-${index + 1}`,
    title: `Synthetic warehouse alternative ${index + 1}`, micro_market: locality, status: 'live', listing_type: 'rent',
    asking_basis: 'total', billing_period: 'month', price: 500000, area_unit: 'sqft', area_value: 20000,
    chargeable_area_sqft: 20000, details: { warehouse_spec: { usable: { value: index < 24 ? '17000' : '17500', unit: 'sqft' } } },
  })))).error).toBeNull();

  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 880 } });
  await restrictLiveBrowser(context);
  await context.addInitScript(() => localStorage.setItem('plotss_consent', 'granted'));
  const tracking: string[] = [];
  context.on('request', (request) => { if (new URL(request.url()).pathname === '/api/track') tracking.push(request.postData() ?? ''); });
  const page = await context.newPage();
  try {
    await signInLiveBrowser(page, buyer.email);
    const account = await userApi(buyer.email);
    await page.goto('/match');
    await expect(page.getByRole('button', { name: 'New requirement', exact: true })).toBeEnabled();
    const citiesGroup = page.getByRole('group', { name: 'Cities', exact: true });
    await citiesGroup.getByRole('checkbox', { name: 'Ghaziabad', exact: true }).check();
    await citiesGroup.getByText('Choose specific localities', { exact: true }).click();
    await citiesGroup.getByRole('checkbox', { name: locality }).check();
    await page.getByRole('combobox', { name: 'Minimum usable area priority', exact: true }).selectOption('required');
    await page.getByRole('textbox', { name: 'Minimum usable area value', exact: true }).fill('18000');
    await page.getByRole('textbox', { name: 'Requirement name', exact: true }).fill(name);
    await page.getByRole('button', { name: 'Preview matching listings' }).click();
    const suggestion = page.getByRole('button', { name: /Preview Minimum usable area at 17,500 sq ft.*2 more in Meets stated requirements/i });
    await expect(suggestion).toBeVisible();
    await page.getByRole('button', { name: 'Outside requirements (26)', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Matching results' }).getByRole('link', { name: /^Synthetic warehouse alternative/ })).toHaveCount(24);
    await expect(page.getByRole('link', { name: 'Synthetic warehouse alternative 25', exact: true })).toHaveCount(0);
    await suggestion.click();
    await expect(page.getByRole('button', { name: 'Meets stated requirements (2)', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Synthetic warehouse alternative 25', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Synthetic warehouse alternative 27', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Cancel suggested change', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Meets stated requirements (0)', exact: true })).toBeVisible();
    expect((await account.from('buyer_match_requirements').select('id')).data).toEqual([]);
    await suggestion.click();
    await page.getByRole('button', { name: 'Save named requirement', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Saved requirements' }).getByRole('button', { name, exact: true })).toBeVisible();
    const saved = (await account.from('buyer_match_requirements').select('id,spec').single()).data!;
    expect(saved.spec.criteria).toEqual({ usable: { value: '17500', unit: 'sqft', priority: 'required' } });
    expect(saved.spec.cities).toEqual(['ghaziabad']);
    expect(saved.spec.localities).toEqual([locality]);
    expect(page.url()).not.toContain(saved.id);
    expect(page.url()).not.toContain(seed);
    expect(tracking.join(' ')).not.toContain(seed);
    expect(tracking.join(' ')).not.toContain(saved.id);
  } finally {
    await context.close();
  }
});
