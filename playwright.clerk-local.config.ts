import { defineConfig, devices } from '@playwright/test';
import { agencyPhase, appPort, assertSafeToRunLive } from './e2e/support/live-db';

const origin = `http://localhost:${appPort}`;
const bundler = process.env.PLOTSS_CLERK_LOCAL_TURBOPACK === '1' ? '--turbopack' : '--webpack';
if (process.env.PLOTSS_AUTH_PROVIDER !== 'clerk' || process.env.PLOTSS_LOCAL_CLERK_ORIGIN !== origin ||
    !['phase0b2', 'phase0c', 'phase0d', 'phase0e', 'phase1a', 'phase1b', 'phase1c', 'phase2', 'phase3'].includes(process.env.PLOTSS_LOCAL_DB_PHASE ?? '') || process.env.E2E_RUN_LIVE !== 'true') {
  throw new Error('Start the real Clerk suite through supabase:local -- clerk-browser.');
}
assertSafeToRunLive();

export default defineConfig({
  testDir: './scripts/clerk-check/tests',
  testMatch: agencyPhase ? 'phase0c-clerk.spec.ts' : 'plotss-local.spec.ts',
  workers: 1,
  retries: 0,
  timeout: 100_000,
  reporter: 'line',
  use: { ...devices['Desktop Chrome'], baseURL: origin, trace: 'off' },
  webServer: {
    cwd: process.env.PLOTSS_LOCAL_VERIFIED_APP_ROOT,
    command: `node node_modules/next/dist/bin/next dev ${bundler} --hostname localhost --port ${appPort}`,
    url: origin,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
