# PLOTSS Phase 0C local verification

**PHASE 0C COMPLETE — READY FOR PHASE 0D**

## Founder summary

Agency owner ab existing Plotss account ko in-app staff invite bhej sakta hai. Invite accept karne se pehle agency, inviter, expiry aur offered access dikhte hain. Owner warehouse enquiry assign kar sakta hai. Reassignment ya membership removal ke baad purane assignee ka access agle request par band hota hai. Personal buyer access aur seller listings usi Plotss account mein rehte hain.

`/blog` ka reported console error bhi address kiya. Blog published posts read karne ke liye ab seedha `blog_posts` use karta hai. Pehle woh marketplace ki readiness RPC call karta tha aur uski failure ko blog failure bana deta tha. Guarded localhost database par marketplace RPC pass hui. Guarded app par Firefox aur direct HTTP dono se `/blog` ne HTTP 200 aur main content return kiya. Reported Phase 0A readiness error response mein absent tha. Port 3000 wali dev process ko preserve kiya. Us checkout ki regular env file ka configured Supabase target non-local tha. Hosted schema is run ke scope se bahar tha.

## Access rules and evidence

| Actor or operation | Allowed | Database and server boundary |
| --- | --- | --- |
| Visitor | Live, approved listings and public photos | Marketplace availability policies. Pending inventory, enquiries, team details and private Storage remain protected. |
| Buyer or tenant | Own enquiries, saves and profile | Stable Plotss UUID and existing buyer-scoped rules. Sending an invite grants zero extra capabilities. |
| Personal seller and independent broker | Own personal listings and eligible enquiries | Personal listing reads and writes exclude agency-attributed rows. A historical listing creator cannot recover agency access. |
| Agency owner | Own team, offers, inventory and lead assignment | Current active owner and agency checked in the transaction. Existing platform approval remains separate. |
| Agency staff | Only current assigned leads. Inventory access when offered and accepted. | Current membership enforced by the enquiry policy, scoped inbox and assignment RPC. Staff cannot appoint themselves owner, assign peers, or use lead assignment to read title files. |
| Invitee or former staff | Explicit accept or decline for a pending invite. Other valid personal access continues after departure. | Verified exact contact lookup, recipient UUID, active inviter, transaction locks, server expiry and idempotent retries. Another active or suspended membership blocks acceptance. |
| Suspended member, account or agency | Eligible personal access depends on the scope of suspension. | Membership or agency suspension removes agency authority. Global account suspension takes precedence over protected access. Open assignments return to a valid owner queue. |
| Platform admin | Established platform privileges and explicit agency-owner recovery | Current database admin role required. Ambiguous legacy owners stay restricted until a valid successor is selected. |
| Private document read | Existing admin authorization, individual owner for personal files, or current eligible agency inventory access | Normal Storage requires current permissions on every read and signing request. Previously signed URLs retain their issued lifetime. |

Full before/after matrix and code boundaries are in [PLOTSS-PERMISSIONS.md](docs/PLOTSS-PERMISSIONS.md).

Single-agency membership was kept. An active or suspended membership reserves that agency seat. Joining requires accepting the recorded offer. Unknown, ambiguous and already-ineligible addresses receive the same sender response and pending display. Only the intended verified Plotss UUID can decide an invitation. No email-based linking or new role is inferred from that address. Requests for unavailable addresses expire or can be cancelled. Existing approved legacy inventory access is preserved, while new invites default to assigned enquiries only.

Each enquiry has one responsible teammate or sits in the owner queue. A version check rejects a conflicting assignment. Revoking or suspending an assignee returns open enquiries, with closed history retained. The private audit records actor UUID, resource UUIDs, state changes and server time.

## Docker and migration evidence

- Local Docker context `desktop-linux` resolved to the Docker Desktop Linux named pipe. The running engine reported Linux kernel `6.18.58.1-microsoft-standard-WSL2`. No Docker host override was used.
- The wrapper checked the generated project marker and config, container identity and labels, and ownership of API 55431 and PostgreSQL 55432. The isolated app used port 43220. Existing Phase 0A and Phase 0B.2 volumes were retained. Only the former Phase 0B.2 local services were stopped to release the shared reserved ports.
- The historical 18-migration Phase 0A and 19-migration Phase 0B.2 baselines remain available. The [ordered manifest](supabase/fresh-migrations.json) includes both historical `0004` sources and retains the historical admin-bootstrap exclusion. Appended `20261218090019` (`0019_agency_invitations_and_assignments.sql`) and `20261218090020` (`0020_agency_invite_privacy.sql`).
- `verify` confirmed the starting Phase 0B.2 fingerprint. `upgrade` reproduced that same 19-migration fingerprint, populated synthetic data, applied both forward migrations and confirmed preserved account UUIDs, provider mappings, permissions, listings, enquiries, document metadata and audit history. A private Storage object retained identical bytes. The ambiguous agency fixture gained no access.
- `replay` completed 2/2 empty replays, each with 21 migrations and the same final fingerprint. `test` completed all three SQL suites. The Phase 0C suite has 33 explicit check calls and four expected-denial blocks. The original Phase 0A data-contract and Phase 0B.2 identity suites passed in the same run. SQL identity claims are synthetic.

| Migration state | Fingerprint |
| --- | --- |
| Phase 0B.2 baseline and populated upgrade starting schema | `0ebd2f8fe1ede1d808ead2945a4a2500bc162e97e86fe52a6b7045c8db83586a` |
| Phase 0C upgrade result, clean replay 1 and clean replay 2 | `22f44a6504011a9bf6000f2076e7f9518980d523d13eb0296fa83de9c451136d` |

## Verification runs

| Check | Local evidence |
| --- | --- |
| Clerk Development isolation, `npm.cmd run clerk:check:test` | 2/2 passed. Actual email-code login, active provider and server session, refresh, a new tab, logout and unauthorized response on desktop and mobile. |
| TypeScript and unit tests | App and Clerk harness TypeScript passed. Vitest passed 156/156 across 13 files. |
| Lint | 0 errors and 7 existing warnings. |
| Supabase two-agency browser scenario | Passed on Firefox in the first full database run. Used real local Supabase sessions at 1440px and 390px plus user-scoped Data API, RPC and Storage requests. The 12-second test URL still worked immediately after revocation and expired. New downloads and signing requests were denied immediately. |
| Full Supabase browser suite including Phase 0A | Final Firefox Webpack run passed 15/15 applicable tests. The runner reported 14 skips. All three Phase 0A database journeys passed, along with the new two-agency journey, actual publish and reject, admin capability grant and revoke, password login, saved-listing persistence and seller edit persistence. |
| Main-app Clerk staff | 1/1 passed with the actual approved Clerk Development identity. The fixture verified link by existing Supabase proof, browser acceptance, post-refresh assignment, a denied relink attempt, same-session enquiry and Storage denial after revocation, preserved personal access and private audit attribution. |
| Supabase rollback | 1/1 passed on the guarded Firefox Webpack build. Real Supabase login retained the same account UUID, revoked membership, assignment return, audit history and personal listing. The account was still denied agency access in a new tab and the Clerk setup route returned HTTP 404. |
| Restored Clerk continuity | 1/1 passed with an actual Clerk email-code session after restoring local trust. The same UUID, revoked membership, returned enquiry, audit rows and personal listing were preserved. |
| Credential-free production Webpack and localhost smoke | Passed. The normal login, registration and blog loaded. Development sign-in routes and the Clerk test and setup endpoints returned HTTP 404. |
| Credential-free demo browsers | All 26 distinct cases were verified across runs. Chromium passed its 11 checks in the initial run. Firefox passed 11 across isolated reruns, including the final 3/3 for guest save and the seller wizard at 1440px and 390px. The four demo account setup cases also passed. The combined suite has 36 mode-dependent skips. |

The first Firefox agency run proved the invite was saved but the form unmounted before its success message was visible. The next exposed a separate issue where an assigned-only teammate was redirected because the session checked an inventory-protected agency row. The confirmation now survives the state change, and the session checks the scoped membership for assigned-only staff. The first real Clerk main-app attempt stopped before signing in because the original port 3000 app owned the Next.js development lock. The guarded wrapper now uses a separate development directory. The eventual Clerk run navigated explicitly to the existing account-linking page after a real active email-code session and used the correct PDF fixture content type.

The first full Supabase browser run passed 9 cases and failed 6. Stale test paths used retired admin controls, lacked seeded passwords, matched two elements on the same 404, or depended on another test's pending listing. Save and edit evidence now waits for persisted state. The agency edit regression uses fresh browser sessions for each tenant. The next full run passed 14 with a seller edit failure because its seeded listing had no contact number. The last run entered the required contact number through the form and read the edited description back. Firefox also cancelled a navigation immediately after login during the development-mode rollback attempt. Rollback passed in the isolated Webpack build with a fresh tab in the already-authenticated context.

The final Supabase run's 14 skips were 11 demo cases, two provider rollback cases with separate phase guards and one pre-existing seller hard-delete FIXME. The 32 historic demo skips represented 14 database scenarios per browser, the earlier Phase 0B.2 rollback and the hard-delete FIXME. The 14 database cases ran in the guarded Firefox suite. The Phase 0C rollback ran separately on the new schema. Historical Phase 0B.2 rollback evidence remains in its final report. Seller listing removal continues to use the existing Mark as sold flow.

The combined demo run initially reported 21 passes, 36 skips and five Firefox failures, including navigation timeouts and aborted requests. The first isolated Firefox pass had 14 passes, 18 skips and one interrupted guest reload. The targeted follow-up exposed the same navigation interruption and a first-step race before the wizard was interactive. The final 3/3 run opened fresh documents in the same browser context for guest persistence and seller sign-in, waited for the expected wizard steps and entered the required contact number. Exact causes of the original combined-run timeouts remain undetermined.

## Worktree and files

Started from `master` at `22836e703dac274ec351bf3fe9c41a569a40ebaf`. The linked Git worktree prevented the initial `git status` call. The explicit untracked inventory returned 67 paths. The read-only HEAD and index comparison confirmed zero staged changes, 87 unstaged tracked paths and 75 untracked paths at verification time. Neither private environment file appeared in the index. The worktree already contained prior-phase files and unrelated user work.

| Area | Phase 0C files |
| --- | --- |
| Schema, baseline mapping and fixtures | `supabase/migrations/0019_agency_invitations_and_assignments.sql`, `0020_agency_invite_privacy.sql`, `supabase/fresh-migrations.json`, `supabase/scripts/phase0c-agency.sql`, `phase0c-upgrade.sql`, original data-contract assertions |
| Local startup and test guards | `scripts/supabase-local.mjs`, `next.config.ts`, `playwright.config.ts`, `playwright.clerk-local.config.ts`, `e2e/support/live-db.ts`, `e2e/global-setup.ts`, `e2e/global-teardown.ts` |
| Account identity and scope | `src/lib/session.ts`, `src/lib/types.ts`, `src/lib/listing-access.ts`, `src/lib/identity/runtime.ts`, `src/lib/identity/clerk-invite-contact.ts`, existing Clerk account setup page and actions |
| Server data and actions | `src/lib/db/{admin,agency,blog,contacts,dashboards}.ts`, workspace, listing submission, saved-listing and admin user actions |
| UI | Broker workspace, invitations route, workspace navigation, `AgencyWorkspace.tsx`, `LeadsInbox.tsx`, `Dashboards.tsx`, generated content registry, existing listing submission and admin user screens |
| Browser and handoff | `e2e/{admin-panel,auth,broker-dashboard,buyer-dashboard,seller-dashboard,phase0a-database,phase0a-smoke,phase0c-agency,phase0c-provider}.spec.ts`, `e2e/support/agency.ts`, `scripts/clerk-check/tests/phase0c-clerk.spec.ts`, permission matrix and agent docs |

## Run locally

From the repository root in PowerShell, select the local Docker Desktop engine and the disposable Phase 0C project.

```powershell
$dockerBin = Join-Path $env:LOCALAPPDATA 'Programs/DockerDesktop/resources/bin'
if (Test-Path (Join-Path $dockerBin 'docker.exe')) { $env:Path = "$dockerBin;$env:Path" }
if ($env:DOCKER_HOST) { throw 'Remove the Docker host override for this terminal.' }
$env:DOCKER_CONTEXT = 'desktop-linux'
$endpoint = docker context inspect desktop-linux --format '{{.Endpoints.docker.Host}}'
if ($endpoint -notmatch '^npipe:/{4}\./pipe/dockerDesktopLinuxEngine$') { throw 'Expected Docker Desktop Linux.' }
$env:PLOTSS_LOCAL_DB_PHASE = 'phase0c'
$env:PLOTSS_AUTH_PROVIDER = 'supabase'
npm.cmd run supabase:local -- check
npm.cmd run supabase:local -- start
npm.cmd run supabase:local -- dev
```

Open `http://localhost:43220/blog` for the guarded local blog. For the workspace, sign in as the local agency owner, open Agency dashboard and invite a teammate. In that teammate's separate session, open Invitations, review the scope and accept. Back in the owner inbox, choose the teammate under Responsible teammate and save. Reload the teammate's Agency dashboard to see the lead. Revoke membership in the owner team controls, then reload the teammate's original session to verify agency denial and the owner queue return.

Stop the guarded app from its terminal with Ctrl+C. Then run `npm.cmd run supabase:local -- stop` with the same phase selection. This retains the disposable project's volumes.

```powershell
node_modules\.bin\tsc.cmd --noEmit --incremental false
node_modules\.bin\tsc.cmd -p scripts/clerk-check/tsconfig.json --noEmit
npm.cmd test
npm.cmd run lint
$env:PLOTSS_LOCAL_BROWSER_BUILD = '1'
$env:PLOTSS_LOCAL_BROWSER = 'firefox'
$env:PLOTSS_LOCAL_BROWSER_ALL = '1'
npm.cmd run supabase:local -- test
npm.cmd run supabase:local -- browser
$env:PLOTSS_AUTH_PROVIDER = 'clerk'
npm.cmd run supabase:local -- clerk-agency
$env:PLOTSS_AUTH_PROVIDER = 'supabase'
npm.cmd run supabase:local -- agency-rollback
$env:PLOTSS_AUTH_PROVIDER = 'clerk'
npm.cmd run supabase:local -- clerk-agency-continuity
```

`upgrade` and `replay` **replace disposable Phase 0C data**. Run them only on the owned verification project with the app stopped. Run the Clerk staff, Supabase rollback and restored Clerk continuity in order on the same Phase 0C database so the same local identity and audit history can be compared. Set `PLOTSS_CLERK_DEV_CHECK=1` only for the separate `npm.cmd run clerk:check:test` harness.

## Limits and Phase 0D readiness

- External Google OAuth was outside local sign-in verification. The guarded suite can check button presence. It does not complete an external identity exchange.
- Hosted migrations, real confirmation links and external email/SMS/WhatsApp, complaint evidence handling against hosted Storage, and remaining launch checks remain separate from Phase 0C local approval.
- Historical agency rows without an unambiguous owner require explicit platform-admin review. Immediate agency revocation applies to new authorized reads and signing requests. Previously issued links retain the original expiry. The live test used 12 seconds. The existing admin listing-review link is issued for 10 minutes.
- Phase 0D can proceed from the verified local foundation. Hosted schema rollout and production readiness remain separate release checks.
