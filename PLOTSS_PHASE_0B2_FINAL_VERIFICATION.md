# PLOTSS Phase 0B.2 recovery and verification

Verification date **21 December 2026**. Commands ran from `D:\website projects\Plotss`. Database writes were scoped to the guarded disposable Supabase project. The Clerk authentication runs used the approved development instance and its existing synthetic account.

Windows reboot ke baad Docker aur WSL 2 chal rahe hain. Dono database versions ki clean replays aur teeno Phase 0A browser journeys pass hui. Main Plotss app ne real Clerk email code se buyer account banaya aur existing seller ka account same UUID ke saath link kiya. Desktop aur mobile logout ke baad `401` mila. Supabase par rollback aur Clerk par wapas switch karne ke baad seller ki listing aur account access verify hue.

## Windows, WSL and Docker

| Check | Result | Evidence |
| --- | --- | --- |
| Completed Windows reboot | PASS | Local last boot was `13:34:23 IST`. Component-Based Servicing and Windows Update pending-reboot checks were clear. |
| Virtual Machine Platform and hypervisor | PASS | Virtual Machine Platform was enabled. Windows reported a present hypervisor. The individual CIM firmware flags returned `false`, while WSL 2 and actual Linux containers ran successfully. |
| WSL 2 runtime | PASS | WSL `3.0.5.0`. `docker-desktop` was `Running`, version `2`. `vmcompute`, `hns` and `WslService` were running. |
| Local Docker daemon | PASS | Docker client and server `29.10.2`, context `desktop-linux`, local Docker Desktop named pipe and Linux kernel `6.18.58.1-microsoft-standard-WSL2`. No unexpected Docker host, context or TLS environment overrides were present. |
| Disk and memory | PASS | Docker reported 20 CPUs and 15.54 GiB of engine memory. Windows had 31.84 GiB total RAM and initially 16.39 GiB free. C: had 37.89 GiB free and D: had 1,448.99 GiB free. |
| Official `hello-world` | PASS | Initial image pull succeeded. Container printed its greeting and actually exited with code `0`. |
| Pinned Supabase Kong `2.8.1` with `/bin/true` | PASS | Initial image pull succeeded. Container actually exited with code `0`. |

The previous failure occurred before any container could execute while Windows was awaiting a reboot and WSL 2 reported virtualization unavailable. The actual WSL 2 engine and both containers worked after the user rebooted. The task's uniquely named probe containers were removed. Sources for interpreting the runtime checks are the [Microsoft WSL troubleshooting guide](https://learn.microsoft.com/en-us/windows/wsl/troubleshooting) and the [Docker Desktop WSL 2 backend guide](https://docs.docker.com/desktop/features/wsl/).

## Phase 0A database evidence

| Check | Result | Evidence |
| --- | --- | --- |
| Guarded target and migration inventory | PASS | The wrapper verified the checkout-owned `.supabase-local/phase0a` marker and generated source, the local Docker project label and database container ID, reserved ports and absence of hosted Supabase link metadata. All 18 versions passed, with `0004_multi_client.sql` before `0004_profile_phone_from_metadata.sql`. The historical email-based admin bootstrap was excluded from fresh replay. |
| Local stack startup | PASS | Local API `127.0.0.1:55431` and PostgreSQL port `55432` were verified. All 18 migrations were applied. |
| Empty database replay | PASS | `2/2`. Both matched the startup fingerprint `45c17ada03cf27d743cf4a7937180b0f2c0b26bb08807001403745e7176818f6`. The fingerprint covers tables, constraints, functions, triggers, RLS, Storage and reference data. |
| Transactional SQL authorization | PASS | 34 explicit assertions plus 3 expected enquiry rejections. Synthetic data rolled back. The suite checked signup provisioning, protected profile fields, anon visibility, buyer, seller, admin, two agencies, revoked membership, private Storage metadata, listing availability and enquiry/shortlist persistence. |
| Three real database journeys | PASS | `3/3` in Firefox against the guarded isolated application build in 16.4 seconds. Verified listing submission and admin approval, buyer enqueue through the user-scoped Data API, exact message and inspection slot on seller reload, agency revocation and real private/public Storage access. |

The approval queue's broad `owner:profiles(...)` join returned HTTP `300` and `PGRST201`. The local API identified both the direct `properties_owner_id_fkey` relationship and the route through `saved_listings`. The query now selects the direct owner relationship explicitly and surfaces read errors. The earlier silent error had rendered an empty queue despite the pending row being present. [PostgREST foreign-key embedding](https://docs.postgrest.org/en/stable/references/api/resource_embedding.html#foreign-key-joins-on-multiple-foreign-key-relationships)

## Clerk development prerequisite

| Check | Result | Evidence |
| --- | --- | --- |
| Clerk provider and email-code login | PASS | `npm.cmd run clerk:check:test` passed `2/2` against the real development provider before integration and again after the final continuity and SQL checks. The final run took 23.3 seconds. |
| Desktop and mobile | PASS | One real email-code journey passed on each viewport. The provider issued an active session and Plotss's server-side identity adapter verified it. |
| Persistence and logout | PASS | Refresh and a new tab preserved the active identity on both viewports. Logout removed access and the next session-endpoint request returned `401`. |
| Unlinked identity | PASS | Both harness sessions authenticated with Clerk and resolved to zero Plotss account privileges. |

These two tests exercised the isolated Clerk harness. Main-app authorization requires separate evidence from the regular Plotss routes and local Data API and Storage.

## Phase 0B.2 implementation

The main app now supports the guarded development-only `PLOTSS_AUTH_PROVIDER=clerk` mode. Supabase remains the default. The application composes Clerk into the Next.js proxy and signed-in routes, with Postgres remaining authoritative for roles and listing ownership. Server and browser Supabase clients pass the normal Clerk session through the SDK `accessToken` callback. [Supabase native Clerk integration](https://supabase.com/docs/guides/auth/third-party/clerk) · [Clerk Supabase SDK guide](https://clerk.com/docs/guides/development/integrations/databases/supabase) · [Clerk Next.js quickstart](https://clerk.com/docs/nextjs/getting-started/quickstart)

`0018_clerk_account_identity.sql` introduced private account UUIDs and mappings keyed by an approved provider issuer and opaque subject. It preserves existing UUIDs, moves the profile and audit foreign keys to the account root, and preserves the predicates for application and Storage RLS. Linking an existing profile requires verified control of a current Clerk session and a legacy Supabase session. A new account starts as a buyer. Local rollback flips database trust for Clerk off while preserving both kinds of account mapping.

| Check | Result | Evidence |
| --- | --- | --- |
| Native local Supabase startup | PASS | The separate guarded Phase 0B.2 stack started with all 19 migrations and an approved native Clerk development issuer. |
| Updated empty database replay | PASS | `2/2`. Both replays matched fingerprint `0ebd2f8fe1ede1d808ead2945a4a2500bc162e97e86fe52a6b7045c8db83586a`. |
| Updated SQL and simulated linking | PASS | The original 37 checks passed on the 19-migration schema. The 13 identity assertions and 2 expected rejections covered idempotence, UUID preservation, least privilege, wrong issuer, pending and revoked sessions, and restricted access to the linker. These SQL identity cases used synthetic claims. |
| Main-app native Clerk Data API and Storage | PASS | The initial desktop run authenticated through real Clerk email code, resolved the new buyer's UUID through the ordinary Data API, blocked a privilege write, exercised real private document upload/download and denied anonymous and foreign-folder access. |
| Main-app Clerk desktop | PASS | Real sign-in, controlled buyer onboarding, refresh and new-tab continuity, browser logout and subsequent server `401`. |
| Main-app Clerk mobile | PASS | Real sign-in at 390px, the same Plotss buyer UUID, denial on seller and admin routes, and logout followed by `401`. |
| Existing-account link | PASS | Real Clerk sign-in denied linking without legacy proof. Providing the local synthetic seller's valid Supabase credentials linked the original UUID, retained seller capability and the existing listing, survived reload and returned `401` after logout. |
| Supabase Auth browser baseline on the updated database | PASS | `3/3` in Firefox in 18.5 seconds. Covered signup, seller submission, admin approval, buyer enquiry persistence, agency A/B scope and revocation, public photos and private documents. |
| Synthetic upgrade | PASS | The guarded stack was restored to the original 18 migrations before seeding. The forward migration retained three original UUIDs and mappings, profile and business roles, the agency link, listing ownership, the enquiry, audit attribution and private document bytes. The read of the private bytes in this rehearsal checked data preservation. Browser Storage tests separately checked authorization. |
| Supabase provider rollback on the same data | PASS | `1/1` in Firefox in 8.7 seconds. The linked synthetic seller signed in through Supabase, retained its exact UUID and seller capability in the Data API, saw the existing listing in the seller dashboard and received `404` at the local Clerk account route. |
| Clerk continuity after rollback | PASS | `1/1` against the main app in 24.4 seconds. Real Clerk email-code sign-in restored the same legacy UUID and listing. The seller read its enquiry in the browser and through the user-scoped Data API, uploaded a public photo and private document and submitted a new listing that stayed pending. With Clerk database trust disabled, the same already-issued token resolved no UUID and was denied private Storage. Re-enabling trust restored the same UUID. |

### Role and Storage authorization

| Actor | Result | Verified access and denial |
| --- | --- | --- |
| Anonymous | PASS | Approved public inventory and photos were readable. Pending inventory and private documents were denied. |
| Unlinked or pending Clerk | PASS | Real unlinked Clerk sessions resolved no Plotss UUID and could not open the admin queue. Transactional identity checks denied pending and wrong-issuer claims. |
| Buyer | PASS | Real Clerk buyer could read the buyer profile and upload/download a private file in its account folder. Seller and admin routes, role edits, and foreign-folder uploads were denied. The migrated Supabase browser suite verified enquiry persistence through the buyer's own session. |
| Seller | PASS | The linked real Clerk seller retained its UUID, seller capability and existing listing, read its enquiry and submitted a new pending listing. The migrated Supabase browser suite independently verified submission and seller enquiry visibility. |
| Broker and agency staff | PASS | Agency A and B could edit their own listings. Direct user-scoped Data API reads returned only each agency's pending listing. Agency B could not download agency A's private file. |
| Admin | PASS | A real local Supabase admin could approve a pending listing and read the private Storage document. A buyer could not open the queue. |
| Revoked or suspended | PASS | Revoking agency A membership denied edit access and its pending listing in the existing browser/API session. Suspending the account denied its private-file download. Transactional identity tests also denied a revoked Clerk link. |

## Regression checks

| Check | Result | Evidence |
| --- | --- | --- |
| Main application TypeScript | PASS | `tsc --noEmit --incremental false` exited `0`. |
| Clerk harness TypeScript | PASS | `tsc --noEmit --incremental false --project scripts/clerk-check/tsconfig.json` exited `0`. |
| Unit suite | PASS | 156 tests across 13 files. |
| ESLint | PASS | 0 errors and 7 existing warnings. |
| Credential-free production build and smoke | PASS | Isolated Next.js Webpack build generated 27/27 static pages. Login and registration returned `200`. The Clerk harness, the new local account and session routes, `/dev-login` and `POST /api/dev-login` returned `404`. |
| Existing demo browser regression | PASS | 26 passed, 32 skipped and 0 failed on the final credential-free Chromium and Firefox run after integration. The skips require a real database. Four public browsing and seller-smoke cases covered `1440px` and `390px`, once per browser. The first parallel Chromium run had three demo navigation failures. All passed on the sequential rerun. |

## Local startup

In PowerShell at the repository root, use the existing private Clerk development configuration and approved synthetic test user. The launcher reads `.env.local` and `.env` and checks the configured development issuer. Stop the Phase 0A project through its guarded `stop` command first if it is occupying the shared local Supabase ports.

```powershell
$dockerBin = Join-Path $env:LOCALAPPDATA 'Programs/DockerDesktop/resources/bin'
$env:Path = "$dockerBin;$env:Path"
$env:DOCKER_CONTEXT = 'desktop-linux'
$env:PLOTSS_LOCAL_DB_PHASE = 'phase0b2'
$env:PLOTSS_AUTH_PROVIDER = 'clerk'
npm.cmd run supabase:local -- check
npm.cmd run supabase:local -- start
npm.cmd run supabase:local -- dev
```

Open `http://localhost:43220/login`. For a local provider rollback, stop the web process, keep `PLOTSS_LOCAL_DB_PHASE=phase0b2`, set `PLOTSS_AUTH_PROVIDER=supabase` and rerun `npm.cmd run supabase:local -- dev` at the same URL. Clerk-only accounts require a verified legacy link to sign in through Supabase during rollback. `replay` and `upgrade` replace data in the owned disposable verification database, so use them for clean test runs.

## Files changed in this recovery

| Area | Files |
| --- | --- |
| Identity schema and guarded local project | `supabase/migrations/0018_clerk_account_identity.sql`, `supabase/fresh-migrations.json`, `supabase/local-clerk-config.toml`, `supabase/scripts/phase0b2-identities.sql`, `supabase/scripts/phase0b2-upgrade.sql`, `scripts/supabase-local.mjs` |
| Auth and data clients | `src/lib/identity/runtime.ts`, `src/lib/identity/clerk-session.ts`, `src/lib/session.ts`, `src/lib/auth.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/client.ts`, `src/proxy.ts` |
| Main-app routes and UI | `src/app/layout.tsx`, `src/app/(site)/auth/account/`, `src/app/(site)/reset-password/page.tsx`, `src/app/auth/callback/route.ts`, `src/app/(app)/self-actions.ts`, `src/app/api/auth/session/route.ts`, `src/app/api/dev-login/route.ts`, `src/app/dev-login/route.ts`, `src/app/admin/account/actions.ts`, `src/components/AuthModal.tsx`, `src/components/PlotssAuthProvider.tsx`, `src/components/SignOutButton.tsx`, `src/ui/AppProvider.tsx`, `src/ui/routes.tsx` |
| Listing and audit reads | `src/lib/db/admin.ts`, `src/app/admin/page.tsx` |
| Tests, build and dependency metadata | `next.config.ts`, `playwright.config.ts`, `playwright.clerk-local.config.ts`, `scripts/clerk-check/playwright.config.ts`, `scripts/clerk-check/tests/plotss-local.spec.ts`, `tests/plotss-proxy.test.ts`, `e2e/global-setup.ts`, `e2e/global-teardown.ts`, `e2e/support/live-db.ts`, `e2e/phase0a-database.spec.ts`, `e2e/phase0b2-rollback.spec.ts`, `package.json`, `package-lock.json` |
| Documentation | `docs/25-agent-architecture.md`, `docs/29-agent-progress-tracker.md`, `docs/PLOTSS-CLERK-TRANSITION.md`, this report |

## Failed attempts, skips and limits

| Check | Result | Evidence |
| --- | --- | --- |
| Initial Turbopack live run on Windows | FAIL | Turbopack returned OS error `145` while replacing the `sharp` junction. The same local browser assertions passed using the isolated Webpack build. |
| Initial approval and enquiry browser assertions | FAIL | The approval queue initially swallowed PostgREST `PGRST201`. The original enquiry assertion also omitted the inspection slot that the app saves. The fixed approval query and stronger exact enquiry checks passed in the baseline and migrated browser runs. |
| Initial Clerk and rollback automation | FAIL | Early attempts encountered browser SDK and document navigation races, and the rollback test initially expected a dashboard for a fixture that had never onboarded. The final focused runs verified the real server `401`, the legacy account route behavior and the exact restored UUID. |
| Hosted OAuth and production migration or deployment | NOT RUN | Verification used one approved Clerk development account and synthetic disposable local data. External Google OAuth and a hosted rollout were outside this local verification. |

## Phase 0C readiness

**PHASE 0B.2 COMPLETE — READY FOR PHASE 0C**

The local integration and rollback gates passed. Supabase Auth remains the application's default provider. Phase 0C work and production deployment were outside the execution scope. The original Phase 0A volumes were retained, and the Phase 0B.2 disposable database holds the synthetic verification fixtures.
