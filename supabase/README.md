# Phase 0A local Supabase

This checkout still uses Supabase Auth, Postgres and Storage. The fresh workflow targets a new disposable Docker stack with its own generated project ID, configuration and migration history. It requires Node 24 with npm and a running local Linux-container engine, such as Docker Desktop on Windows. The wrapper uses Supabase CLI 2.75.0 through npm. It never links a hosted project.

## Fresh setup on Windows

From the repository root in PowerShell:

```powershell
npm.cmd ci
npm.cmd run supabase:local -- check
npm.cmd run supabase:local -- start
npm.cmd run supabase:local -- replay
npm.cmd run supabase:local -- test
npx.cmd playwright install chromium
npm.cmd run supabase:local -- browser
npm.cmd run supabase:local -- dev
```

`check` validates the ordered mapping without Docker. `prepare` optionally writes the ignored workdir without starting a stack. `start` creates or verifies the dedicated stack and checks its installed migration versions. It refuses occupied ports and unknown database containers. The private workdir is `.supabase-local/phase0a`. The API uses `127.0.0.1:55431`, Postgres uses port `55432`, Studio uses `55433`, and the local Auth mail inbox uses `55434`. The wrapper validates the Docker endpoint, project ID, workdir, database container ID and mapped port before a reset or fixture test.

`replay` erases the owned disposable database twice. It checks the project and current container before each reset, records the replacement PostgreSQL 17 container, verifies every migration version, and compares fingerprints of public schema, grants, policies, storage configuration and reference rows. Run it before adding manual fixtures. `test` runs the transactional role and persistence assertions in `supabase/scripts/phase0a-access.sql` and rolls back synthetic accounts and rows.

`browser` uses the verified local API and starts a dedicated Next.js server on port `43220`. Run it before `dev` or after stopping that app process. It exercises real signup, browser sign-in, tenant isolation, seller submission, admin approval, persisted enquiry routing and private Storage signing. App delivery providers are stubbed and Auth email goes to the local inbox. The suite removes its synthetic accounts, businesses, listings, enquiries and Storage test file. A disposable run can retain synthetic audit and analytics records. Playwright credentials and browser state are local and ignored by Git.

If the browser process is interrupted and leaves `e2e/.auth/live-seed.json`, finish stopping that process, run `replay` on the disposable stack, and remove that one journal file before rerunning `browser`.

`dev` starts this Next.js checkout at `http://127.0.0.1:43220` and supplies the verified local keys to the child process. Auth email stays in the local mailbox. Application email, WhatsApp and AI use local stubs or fallbacks. The wrapper captures CLI output containing keys and excludes it from logs. To stop this stack, run `npm.cmd run supabase:local -- stop`. This preserves its local state. Repeat verification before reusing it. To rehearse a changed history, stop the matching stack first, then move its workdir aside and start a new disposable one.

## Migration history

`supabase/fresh-migrations.json` is the ordered mapping from original file names to unique CLI version strings. The generator copies SQL from `supabase/migrations`. It excludes the legacy fixed-email admin bootstrap in `0002` and removes the same address from a historical comment in the multi-client migration. Both historic `0004` changes run in their dependency order. Demo listing and broker data are outside the bootstrap. Cities and categories come from the original reference migrations.

The new `0017` is a forward migration. It preserves profile UUIDs and existing capability rows, backfills only missing rows, and makes the final signup trigger collect a contact number without marking it verified. It defines minimal app API grants, protects profile privilege fields, uses active membership for agency RLS and shares an availability predicate across listing reads and lead insertion. Private document and evidence storage remain separate from public photos and blog media.

### Existing installations

Keep existing migration files and hosted history. Before any later deployment, compare the installed versions, final trigger bodies, grants and storage state with the source. A project that carried both historical `0004` effects may record only one version. Determine which effects exist before applying any missing change. Rehearse an additive upgrade from a copy or separate staging project. Apply the schema before deploying the app that calls `marketplace_listings`. The local generated versions belong to a separate fresh history. This phase did not verify, link or repair any existing installation.

If a future app rollout has to be reversed, redeploy the previous app artifact against its matching environment. Keep the security corrections in place. Before reintroducing the old app, check its legacy profile role writes and its visibility rules against the corrected schema. Rehearse any database reversal on a copy first.

## Credentials and trusted first admin

`.env.example` provides variable names. Keep local or hosted values in the environment and keep the service secret server-side. The wrapper handles local keys automatically. For a hosted environment, the URL and both required keys must come from one project. A nonblank publishable value wins over legacy anon. A blank publishable value uses legacy anon. A partially configured environment fails with a field-level configuration error. A configured schema/connectivity error fails the marketplace and mutation paths instead of enabling demo results. The API cannot infer which project owns an opaque modern key without making a request. Next.js inlines `NEXT_PUBLIC_*` at build time. Set `NEXT_PUBLIC_SITE_URL` to the deployment origin.

Create the first admin account through the verified disposable project's Auth dashboard or local signup mailbox. In **that project's** trusted SQL editor, assign admin using the known Auth UUID once you have verified the account owner. The application relies on the signup trigger to create the profile and buyer capability. The following uses an intentionally invalid placeholder. Substitute the verified UUID privately.

```sql
update public.profiles
set role = 'admin'
where id = '<verified-auth-user-uuid>'::uuid and role = 'buyer'
returning id, role;
```

Expect exactly one affected row. Confirm the same account reaches the admin panel and a separate buyer is denied. Agency assignment belongs to an authorized admin until recipient acceptance is implemented. A self-service invitation currently makes no account or membership changes.

## Before release

- Run both Docker replays, the SQL assertions and the guarded browser suite. Verify a confirmation link from the local mailbox and private evidence access through the reporting flow on the disposable stack.
- Run demo browser checks with `npm.cmd run test:e2e -- phase0a-smoke.spec.ts --project=chromium` in a checkout with demo settings and an installed Playwright browser. The demo does not prove persistence or RLS.
- Do not expose sign-up to the public with the earlier role-migration history or with only the static ordering check.

[Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) · [Migration history](https://supabase.com/docs/guides/deployment/database-migrations) · [PostgreSQL 17 reset implementation in CLI 2.75.0](https://raw.githubusercontent.com/supabase/cli/v2.75.0/internal/db/reset/reset.go) · [Data API grants](https://supabase.com/docs/guides/api/securing-your-api) · [Column grants](https://supabase.com/docs/guides/database/postgres/column-level-security)
