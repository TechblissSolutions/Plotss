import { existsSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { LIVE_ENABLED, liveServiceClient, phase, type LiveSeed } from './support/live-db';

const AUTH_DIR = path.join(__dirname, '.auth');
const SEED_FILE = path.join(AUTH_DIR, 'live-seed.json');

export default async function globalTeardown() {
  if (!LIVE_ENABLED || !existsSync(SEED_FILE)) return;
  const seed = JSON.parse(readFileSync(SEED_FILE, 'utf8')) as LiveSeed;
  const svc = liveServiceClient();

  const userIds = seed.users.map(({ id }) => id);
  const propertyIds = new Set(seed.properties.map(({ id }) => id));
  if (userIds.length) {
    const { data, error } = await svc.from('properties').select('id').in('owner_id', userIds);
    if (error) throw new Error('Could not resolve listings submitted by synthetic test accounts.');
    for (const property of data) propertyIds.add(property.id);

    // Enquiry foreign keys do not cascade. Use the owned local container for
    // fixture cleanup so the application service key never needs DELETE here.
    const uuids = (ids: Iterable<string>) => Array.from(ids, (id) => {
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw new Error('Invalid fixture ID.');
      return `'${id}'::uuid`;
    }).join(',');
    const container = JSON.parse(readFileSync(path.join('.supabase-local', phase, 'plotss-local.json'), 'utf8')).container;
    const where = [`buyer_id in (${uuids(userIds)})`];
    if (propertyIds.size) where.push(`property_id in (${uuids(propertyIds)})`);
    execFileSync('docker', ['exec', '-i', container, 'psql', '-Xq', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], {
      input: `delete from public.enquiries where ${where.join(' or ')};`, stdio: ['pipe', 'pipe', 'pipe'],
    });
  }
  if (propertyIds.size) {
    const { error } = await svc.from('properties').delete().in('id', [...propertyIds]);
    if (error) throw new Error('Could not remove synthetic test listings.');
  }
  for (const u of seed.users) {
    const { error } = await svc.auth.admin.deleteUser(u.id);
    if (error && error.status !== 404) throw new Error('Could not remove a synthetic test account.');
  }
  for (const c of seed.clients) {
    const { error } = await svc.from('broker_profiles').delete().eq('id', c.id);
    if (error) throw new Error('Could not remove a synthetic test agency.');
  }

  for (const key of ['buyer', 'seller', 'broker-a', 'broker-b', 'admin']) {
    const f = path.join(AUTH_DIR, `live-${key}.json`);
    if (existsSync(f)) rmSync(f);
  }
  rmSync(SEED_FILE);
}
