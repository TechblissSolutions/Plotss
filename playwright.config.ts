import { defineConfig, devices } from '@playwright/test';
import { appPort, assertSafeToRunLive, LIVE_ENABLED as LIVE } from './e2e/support/live-db';

/**
 * Two tiers of E2E coverage:
 *  - Default (no secrets needed): runs against `next dev` with no Supabase env vars, so the app falls back
 *    to demo mode. This exercises UI structure, role-based routing and client-side (localStorage) behaviour.
 *  - Database tier (supabase:local -- browser): seeds test users/clients/listings via the verified local service role, logs in
 *    through the real UI to capture storageState per role, and tears everything down afterwards. This is
 *    the only tier that can prove RLS-backed multi-tenant isolation, since RLS is a Postgres feature.
 *    See e2e/global-setup.ts / e2e/global-teardown.ts and e2e/README.md.
 */
if (LIVE) assertSafeToRunLive();
const seedSharedFixtures = LIVE && process.env.PLOTSS_LOCAL_BROWSER_OWN_FIXTURES !== '1';
const demoPort = process.env.PLOTSS_ISOLATED_DEMO === '1' ? 43229 : 3000;
const demoHost = demoPort === 43229 ? '127.0.0.1' : 'localhost';
const demoBundler = process.platform === 'win32' ? ' --webpack' : '';
const appUrl = LIVE ? `http://127.0.0.1:${appPort}` : `http://${demoHost}:${demoPort}`;
const windows = process.platform === 'win32';
const liveCommand = process.env.PLOTSS_LOCAL_BROWSER_BUILD === '1' ? 'npm run start --' : 'npm run dev --';
const liveBundler = windows && process.env.PLOTSS_LOCAL_BROWSER_BUILD !== '1' ? ' --webpack' : '';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: !LIVE,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: LIVE || process.env.CI ? 1 : undefined,
  reporter: LIVE ? 'line' : 'html',
  globalSetup: seedSharedFixtures ? './e2e/global-setup.ts' : undefined,
  globalTeardown: seedSharedFixtures ? './e2e/global-teardown.ts' : undefined,
  use: {
    baseURL: appUrl,
    reducedMotion: 'reduce',
    trace: LIVE ? 'off' : 'on-first-retry',
  },

  projects: [
    // Generates e2e/.auth/*.json storage states via dev-login (demo mode) before the role-scoped projects run.
    ...(LIVE ? [] : [{ name: 'setup-demo-auth', testMatch: /auth\.setup\.ts/ }]),

    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      dependencies: LIVE ? [] : ['setup-demo-auth'],
      testIgnore: /\.setup\.ts$/,
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
      dependencies: LIVE ? [] : ['setup-demo-auth'],
      testIgnore: /\.setup\.ts$/,
    },
  ],

  webServer: {
    cwd: LIVE ? process.env.PLOTSS_LOCAL_VERIFIED_APP_ROOT : undefined,
    command: LIVE
      ? `${liveCommand} --hostname 127.0.0.1 --port ${appPort}${liveBundler}`
      : `npm run dev -- --hostname ${demoHost} --port ${demoPort}${demoBundler}`,
    url: !LIVE && demoPort === 43229 ? `${appUrl}/corridor/corridor-small.webp` : appUrl,
    reuseExistingServer: false,
    timeout: 120_000,
    // Deliberately no Supabase env vars for the default tier: this forces demo mode so dev-login works
    // and no test ever touches a real database unless E2E_RUN_LIVE=true is set (see notes above).
    env: LIVE ? (process.env.PLOTSS_LOCAL_BASELINE_APPLICATION === '1' ? { PLOTSS_LOCAL_DB_PHASE: 'phase2' } : {}) : {
      NEXT_PUBLIC_SUPABASE_URL: '',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      GROQ_API_KEY: '',
      XAI_API_KEY: '',
    },
  },
});
