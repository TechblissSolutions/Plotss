import { createClient } from '@supabase/supabase-js';
import { expect, type BrowserContext, type Page } from '@playwright/test';

import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { resolve, join } from 'node:path';

/** The database tier may write only to the marked disposable local stack. */
export const LIVE_ENABLED = process.env.E2E_RUN_LIVE === 'true';
export const phase = process.env.PLOTSS_LOCAL_DB_PHASE === 'phase3' ? 'phase3'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase2' ? 'phase2'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase1c' ? 'phase1c'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase1b' ? 'phase1b'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase1b-baseline' ? 'phase1b-baseline'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase1a' ? 'phase1a'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase0e' ? 'phase0e'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase0d' ? 'phase0d'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase0c' ? 'phase0c'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase0b2' ? 'phase0b2' : 'phase0a';
export const matchingPhase = phase === 'phase2' || phase === 'phase3';
export const warehousePhase = phase === 'phase1a' || phase === 'phase1b-baseline' || phase === 'phase1b' || phase === 'phase1c' || matchingPhase;
export const marketplacePhase = phase === 'phase0d' || phase === 'phase0e' || warehousePhase;
export const agencyPhase = phase === 'phase0c' || marketplacePhase;
const parallelPhase6 = phase === 'phase3' && process.env.PLOTSS_PHASE6_LOCAL === '1';
const parallelPhase8 = phase === 'phase3' && process.env.PLOTSS_PHASE8_LOCAL === '1';
const continuation = parallelPhase8 && process.env.PLOTSS_LOCAL_CONTINUATION === '1';
const fresh = continuation && process.env.PLOTSS_CONTINUATION_FRESH === '1';
export const apiPort = fresh ? 55731 : continuation ? 55831 : parallelPhase8 ? 55931 : parallelPhase6 ? 56031 : matchingPhase ? 56131 : phase === 'phase1c' ? 56031 : phase === 'phase1b' ? 55931 : warehousePhase ? 55831 : phase === 'phase0e' ? 55631 : phase === 'phase0d' ? 55531 : 55431;
export const dbPort = apiPort + 1;
export const appPort = fresh ? 43246 : continuation ? 43245 : parallelPhase8 ? 43243 : parallelPhase6 ? 43237 : phase === 'phase3' ? 43236 : phase === 'phase2' ? 43235 : phase === 'phase1c' ? 43234 : phase === 'phase1b' ? 43233 : phase === 'phase1b-baseline' ? 43232
  : phase === 'phase1a' ? 43231 : phase === 'phase0e' ? 43226 : phase === 'phase0d' ? 43223 : 43220;
export const liveEndpoint = `http://127.0.0.1:${apiPort}`;

/** Keep the local browser journeys independent of external assets and providers. */
export async function restrictLiveBrowser(context: BrowserContext) {
  const allowed = new Set([`http://127.0.0.1:${appPort}`, liveEndpoint]);
  await context.route('**/*', (route) => allowed.has(new URL(route.request().url()).origin)
    ? route.continue()
    : route.abort());
}

export function assertSafeToRunLive() {
  if (!LIVE_ENABLED) return;
  const endpoint = liveEndpoint;
  const appKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (process.env.E2E_CONFIRM_NOT_PRODUCTION !== 'true' ||
      process.env.EMAIL_PROVIDER !== 'local-stub' || process.env.WHATSAPP_PROVIDER !== 'local-stub' ||
      process.env.GROQ_API_KEY !== '' || process.env.XAI_API_KEY !== '' ||
      process.env.NEXT_PUBLIC_SUPABASE_URL !== endpoint ||
      (process.env.E2E_SUPABASE_URL ?? endpoint) !== endpoint ||
      !appKey || (process.env.E2E_SUPABASE_SERVICE_ROLE_KEY ?? appKey) !== appKey) {
    throw new Error('Database browser tests require matching configuration for the owned Phase 0A local stack.');
  }
  try {
    const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const host = process.env.DOCKER_HOST || docker('context', 'inspect', '--format', '{{.Endpoints.docker.Host}}');
    const work = realpathSync(resolve('.supabase-local', phase));
    const state: { work: string; id: string; container: string } = JSON.parse(readFileSync(join(work, 'plotss-local.json'), 'utf8'));
    const desktop = process.platform !== 'win32' || (!process.env.DOCKER_HOST && /^npipe:\/{4}\.\/pipe\/dockerDesktopLinuxEngine$/.test(host));
    if (!desktop || !/^(npipe:|unix:)\//.test(host) || state.work !== work || !new RegExp(`^plotss-${phase}-[a-f0-9]{12}$`).test(state.id) ||
        !/^[a-f0-9]{64}$/.test(state.container)) throw new Error('Unexpected local stack identity');
    const container = 'supabase_db_' + state.id;
    const gateway = 'supabase_kong_' + state.id;
    const projectLabel = '{{index .Config.Labels "com.supabase.cli.project"}}';
    const binding = (name: string, port: string, expected: number) => {
      const bindings = docker('port', name, port).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      return bindings.some((line) => line.endsWith(`:${expected}`)) &&
        ((!phase.startsWith('phase1b') && phase !== 'phase1c' && !matchingPhase) || bindings.every((line) => line === `127.0.0.1:${expected}`));
    };
    if (docker('inspect', '--format', `{{.Id}} {{.State.Running}} ${projectLabel}`, container) !== `${state.container} true ${state.id}` ||
        !binding(container, '5432/tcp', dbPort) ||
        docker('inspect', '--format', `{{.State.Running}} ${projectLabel}`, gateway) !== `true ${state.id}` ||
        !binding(gateway, '8000/tcp', apiPort)) {
      throw new Error('Container or database port mismatch');
    }
  } catch {
    throw new Error('Database browser tests refused to run. Start the owned Phase 0A stack first.');
  }
}

export function liveServiceClient() {
  if (!LIVE_ENABLED) throw new Error('Database browser tests are disabled.');
  assertSafeToRunLive();
  const url = process.env.E2E_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.E2E_SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Live E2E tier needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or their E2E_-prefixed overrides).');
  return createClient(url, key, { auth: { persistSession: false } });
}

export function localPublicClient() {
  if (!LIVE_ENABLED) throw new Error('Database browser tests are disabled.');
  assertSafeToRunLive();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Local browser tests need the public API configuration.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const TEST_PASSWORD = 'PlotssE2E!2026';

export async function signInLiveBrowser(page: Page, email: string) {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('your@email.com', { exact: true }).fill(email);
  await page.getByPlaceholder('Your password', { exact: true }).fill(TEST_PASSWORD);
  const login = page.getByRole('button', { name: 'Login', exact: true });
  await expect(login).toBeEnabled();
  await login.click();
  await page.waitForURL((url) => url.pathname !== '/login', { waitUntil: 'domcontentloaded' });
}

/** Every seeded row/user carries this prefix so teardown (and a human skimming the DB) can identify them at a glance. */
export const TEST_PREFIX = 'e2e-plotss-test';

export type LiveSeed = {
  /** `key` names the storageState file (live-<key>.json) — 'buyer' | 'seller' | 'broker-a' | 'broker-b' | 'admin'. */
  users: { email: string; id: string; key: string }[];
  /** `key` is the logical 'client-a' / 'client-b' identifier; `name`/`firmName` are the actual DB columns (what the UI renders). */
  clients: { id: string; key: string; name: string; firmName: string }[];
  properties: { id: string; slug: string; brokerId: string | null; status: string }[];
};
