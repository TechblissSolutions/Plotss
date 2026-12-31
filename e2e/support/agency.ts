import { createClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { agencyPhase, assertSafeToRunLive, liveEndpoint, liveServiceClient, phase, TEST_PASSWORD, marketplacePhase } from './live-db';

export const providerStaffEmail = 'phase0c-provider-staff@example.com';

export function agencyService() {
  assertSafeToRunLive();
  if (!agencyPhase) throw new Error('Agency fixtures require an owned agency project.');
  return liveServiceClient();
}

export async function localAgencyAccount(name: string, email = 'phase0c-' + randomUUID() + '@example.com') {
  const service = agencyService();
  const result = await service.auth.admin.createUser({
    email, password: TEST_PASSWORD, email_confirm: true, user_metadata: { full_name: name },
  });
  if (!result.data.user || result.error) {
    const status = result.error?.status;
    const code = result.error?.code;
    const detail = typeof status === 'number' ? ` HTTP ${status}` : '';
    const category = code && /^[a-z_]{1,64}$/.test(code) ? ` (${code})` : '';
    throw new Error(`Could not create the synthetic local fixture.${detail}${category}`);
  }
  return { id: result.data.user.id, name, email };
}

export async function providerStaffAccount() {
  const { data, error } = await agencyService().auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw new Error('Could not look up the local provider continuity fixture.');
  return data.users.find((actor) => actor.email === providerStaffEmail);
}

export async function expectProviderLeadReturned(staff: string) {
  const service = agencyService();
  const { data: lead } = await service.from('enquiries')
    .select('id,assignment_version,assignee_id,properties!inner(owner_id,broker_id)')
    .like('message', 'Real Clerk assigned warehouse enquiry %').order('created_at', { ascending: false }).limit(1).single();
  if (!lead || !lead.properties || Array.isArray(lead.properties)) throw new Error('Could not find the provider continuity enquiry.');
  expect({ assignee: lead.assignee_id, version: lead.assignment_version }).toEqual({ assignee: null, version: 2 });
  if (marketplacePhase) {
    const visit = await service.from('enquiries').select('visit_state,confirmed_by').eq('id', lead.id).single();
    expect(visit.error?.code ?? null).toBeNull();
    expect(visit.data).toEqual({ visit_state: 'confirmed', confirmed_by: staff });
  }
  const property = lead.properties as { owner_id: string; broker_id: string };
  const { owner_id: owner, broker_id: agency } = property;
  if (![lead.id, staff, owner, agency].every((id) => /^[0-9a-f-]{36}$/i.test(id))) {
    throw new Error('Invalid local audit identifier.');
  }
  assertSafeToRunLive();
  const { container } = JSON.parse(readFileSync(`.supabase-local/${phase}/plotss-local.json`, 'utf8'));
  const audited = execFileSync('docker', ['exec', '-i', container, 'psql', '-XAtq', '-U', 'postgres', '-d', 'postgres',
    '-v', 'ON_ERROR_STOP=1'], {
    encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'],
    input: `select
      count(*) filter (where actor_id = '${staff}' and target_id = '${staff}' and event = 'membership_changed' and current->>'status' = 'active'),
      count(*) filter (where actor_id = '${owner}' and target_id = '${lead.id}' and event = 'assignment_changed' and current->>'assignee' = '${staff}'),
      count(*) filter (where actor_id = '${owner}' and target_id = '${lead.id}' and event = 'assignment_returned' and previous->>'assignee' = '${staff}'),
      count(*) filter (where actor_id = '${owner}' and target_id = '${staff}' and event = 'membership_changed' and current->>'status' = 'revoked')
      from plotss_agency.history where agency_id = '${agency}';`,
  });
  expect(audited.trim()).toBe('1|1|1|1');
  return lead.id;
}

export async function userApi(email: string) {
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!key || !agencyPhase) throw new Error('Expected the guarded local agency API.');
  const client = createClient(liveEndpoint, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signInWithPassword({ email, password: TEST_PASSWORD });
  if (error) throw new Error('The local synthetic API session could not sign in.');
  return client;
}

export async function createTeam(name: string, owner: string, admin: Awaited<ReturnType<typeof userApi>>) {
  const service = agencyService();
  const { data, error } = await service.from('broker_profiles').insert({ name, user_id: owner, status: 'active' }).select('id').single();
  if (error || !data) throw new Error('Could not seed the local agency fixture.');
  const member = await service.from('account_capabilities').update({ broker_id: data.id, is_broker_staff: true }).eq('user_id', owner);
  expect(member.error?.code ?? null).toBeNull();
  const grant = await admin.rpc('agency_set_owner', { agency: data.id, successor: owner });
  expect(grant.error?.code ?? null).toBeNull();
  return data.id as string;
}

export async function warehouseEnquiry(owner: string, buyer: string, agency: string, message: string, buyerEmail?: string) {
  const service = agencyService();
  const reviewPhase = ['phase1c', 'phase2', 'phase3'].includes(phase);
  const category = reviewPhase ? (await service.from('categories').select('id').eq('slug', 'warehousing').single()).data : null;
  if (reviewPhase && !category) throw new Error('Missing the owned warehouse category.');
  const city = ['phase2', 'phase3'].includes(phase) ? (await service.from('cities').select('id').eq('slug', 'ghaziabad').single()).data : null;
  const listing = await service.from('properties').insert({
    title: 'Warehouse lease fixture', slug: 'phase0c-warehouse-' + randomUUID(), listing_type: 'lease',
    owner_id: owner, broker_id: agency, area_unit: 'acre', status: 'live',
    ...(category && { category_id: category.id }),
    ...(city && { city_id: city.id, micro_market: 'Provider matching district' }),
  }).select('id').single();
  if (!listing.data || listing.error) throw new Error('Could not seed a warehouse listing.');
  if (marketplacePhase && buyerEmail) {
    const contact = await service.from('profiles').update({ phone: '+12025550123' }).eq('id', buyer);
    if (contact.error) throw new Error('Could not prepare the local buyer phone fixture.');
    const client = await userApi(buyerEmail);
    const start = Date.now() + 3 * 86_400_000;
    const { data, error } = await client.rpc('marketplace_submit_enquiry', {
      listing: listing.data.id, submission: randomUUID(), request: 'visit', note: message, consent: true, terms_version: 0,
      starts: new Date(start).toISOString(), ends: new Date(start + 3600_000).toISOString(),
    });
    if (error || data?.code !== 'ok') throw new Error('Could not request the fixture visit through the local buyer API.');
    return { listing: listing.data.id as string, id: data.id as string };
  }
  const enquiry = await service.from('enquiries').insert({
    property_id: listing.data.id, buyer_id: buyer, kind: 'enquiry', message,
    ...(marketplacePhase ? { request_type: 'callback', contact_shared_at: new Date().toISOString() } : {}),
  }).select('id').single();
  if (!enquiry.data || enquiry.error) throw new Error('Could not seed a warehouse enquiry.');
  return { listing: listing.data.id as string, id: enquiry.data.id as string };
}
