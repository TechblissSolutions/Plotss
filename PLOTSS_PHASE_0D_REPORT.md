# PLOTSS Phase 0D local verification

**PHASE 0D COMPLETE — READY FOR PHASE 0E**

## Founder summary

Buyer ab callback aur site visit alag request kar sakta hai. Visit tab confirm hoti hai jab authorized seller ya agent buyer ka wahi India-time window accept karta hai. Buyer dashboard mein enquiry history, original asking terms aur latest availability dikhte hain. Sale, rent aur lease ke asking terms aur matching rules alag handle hote hain.

## Starting point and findings

The checkout started on `master` at `22836e703dac274ec351bf3fe9c41a569a40ebaf`. Read-only Git inventory showed 87 modified tracked paths and 76 untracked paths before work. The handoff inventory showed zero staged changes, 97 modified tracked paths and 94 untracked paths, including earlier work. Neither private environment file appeared in the index. The existing linked Git worktree and earlier phase changes were retained.

| Finding from the marketplace audit | Starting state | Phase 0D implementation |
| --- | --- | --- |
| Visit confirmation and dashboard history | The detail screen claimed a reservation. The database held a date and a free-text slot. The buyer dashboard omitted requests. | Structured India-time windows, explicit confirmation, correction and cancellation, buyer-safe timeline, and existing account-backed history. Legacy uncertain preferences retain their original text. |
| Duplicate requests and stale prices | The UI allowed repeat submissions. The service-side quota count and insert ran independently and the original asking terms were missing. | Actor-scoped request IDs, transactional quota and event writes, exact replay reconciliation and authoritative terms version checks. |
| Privacy after contact reveal | Unlock-only rows could reach the recipient inbox, including the buyer phone projection. | Unlock records remain private to their buyer. Callback or visit requests explicitly share account contact with the authorized recipient. |
| Listing availability | Phase 0C already corrected suspended-agency discovery and stale contact eligibility. Closure previously left future visits intact. The site layout cached inventory after the underlying rows changed. | One public predicate handles live status, agency state, active owner and expiry. The shared site dataset fetches current inventory for each server request. Soft closure cancels future visits. Temporary changes flag future confirmed visits for reconfirmation. |
| Listing create and edit integrity | The listing, contact and documents were separate writes with unchecked child errors. | The guarded writer commits the records together. New uploads use an attempt-specific folder. Cleanup checks the attempt, references and commit state. |
| Discovery and requirements | The form wrote to `buyer_requirements`. Matches read old auth metadata. Manual search omitted Rent, and rent prices could use sale language. | Canonical requirement records with intent, cadence, budget and area. Legacy metadata is available only as an editable draft when there is no canonical record. Search exposes all transaction types and keeps filter state in the URL. |
| Existing agency boundaries | Wrong-recipient access, declined/cancelled/expired offers, duplicate and concurrent acceptance, stale inviter, assignment conflicts, final owner and voluntary departure were present in Phase 0C SQL or browser suites. The old sales-stage rule left a future visit assigned to a departed member if the separate lead stage was Closed. | The regression suites remain. Appointment writes check current membership, current assignment and both versions in the transaction. An open future visit returns to the owner queue even when the internal sales stage is closed. |

## Owned database evidence

The local `desktop-linux` context resolved to Docker Desktop's Linux named pipe and reported WSL 2 kernel `6.18.58.1-microsoft-standard-WSL2`. The Phase 0D project uses API 55531, PostgreSQL 55532 and app 43223. The launcher checks the generated config, absence of hosted links, expected container identity and labels, and the actual API and database port bindings. Port 3000 was outside the verification path.

| Gate | Result | Evidence |
| --- | --- | --- |
| Phase 0C starting schema | PASS | 21 migrations and fingerprint `22f44a6504011a9bf6000f2076e7f9518980d523d13eb0296fa83de9c451136d`. |
| Populated Phase 0C-to-0D upgrade | PASS | Preserved stable UUIDs, provider mapping, listing ownership, agency roles, existing invitation, assigned enquiry and its version, buyer requirements, audit rows and byte-identical private Storage. Legacy asking price, consent and uncertain appointment state were retained without inventing a historical quote or confirmation. |
| Two empty replays | PASS | Each applied 26 migrations and produced `6954012e64c780616fa32dcc02ddc182f1dab091e3847e9d41b56469ccd6247b`. The populated upgrade produced the same fingerprint. |
| SQL regressions | PASS | Phase 0A data contract, Phase 0B.2 synthetic identity, Phase 0C agency lifecycle and Phase 0D consent, exact-time approval, retries, price history, future and historical visits, closure and atomic failure checks passed before and after the clean replays. These suites use synthetic SQL identities. |

The new ordered migration sources are `0021_marketplace_enquiry_journeys.sql`, `0022_marketplace_inventory_and_requirements.sql`, `0023_phase0d_local_identity_ports.sql`, `0024_marketplace_inventory_boundaries.sql` and `0025_marketplace_appointment_ownership.sql`. The existing 18-, 19- and 21-migration manifest prefixes remain available.

## Changed files

| Area | Files |
| --- | --- |
| Database contract | `supabase/migrations/0021_marketplace_enquiry_journeys.sql`, `0022_marketplace_inventory_and_requirements.sql`, `0023_phase0d_local_identity_ports.sql`, `0024_marketplace_inventory_boundaries.sql`, `0025_marketplace_appointment_ownership.sql`, `supabase/fresh-migrations.json`, `supabase/scripts/{phase0a-access,phase0d-journeys,phase0d-upgrade}.sql` |
| Server and contracts | `src/lib/{marketplace,site-data,use-hydrated,use-reduced-motion}.ts`, `src/lib/db/{contacts,dashboards,listings,requirements}.ts`, `src/lib/identity/runtime.ts`, `src/app/(app)/{actions,edit-actions,requirement-actions,visit-actions}.ts`, `src/app/(app)/dashboard/edit/[id]/page.tsx`, `src/app/(site)/{actions,saved-actions}.ts`, `src/app/(site)/post-listing/actions.ts`, `src/app/(site)/search/page.tsx` |
| Marketplace UI | `src/components/{AuthModal,ShaderBackground}.tsx`, `src/ui/{routes.tsx,types.ts}`, `src/ui/components/{CompareTray,ListingsMap,Reveal,VisitRequestForm}.tsx`, `src/ui/screens/{HomeScreen,SearchScreen,PostPropertyScreen,PropertyDetailScreen}.tsx`, `src/ui/dashboards/{BuyerDashboard,CloseListingButton,Dashboards,EditListingForm,LeadsInbox,SellerDashboard,VisitControls}.tsx`, `src/lib/content/registry.json` |
| Isolated launchers and regression coverage | `scripts/supabase-local.mjs`, `next.config.ts`, `playwright.config.ts`, `playwright.clerk-local.config.ts`, `e2e/{admin-panel,auth,buyer-dashboard,phase0a-database,phase0a-smoke,phase0c-agency,phase0c-provider,phase0d-journeys,seller-dashboard}.spec.ts`, `e2e/{global-setup,global-teardown}.ts`, `e2e/support/{agency,live-db}.ts`, `scripts/clerk-check/tests/phase0c-clerk.spec.ts`, `tests/marketplace.test.ts` |
| Handoff | `PLOTSS_PHASE_0D_REPORT.md`, `docs/{25-agent-architecture,29-agent-progress-tracker,PLOTSS-PERMISSIONS}.md` |

Rents with historical prices and missing billing terms are shown with the terms marked unverified. A rent or lease budget requires an explicit month or year and a comparable total. The sale, rent and lease closure labels share the existing `sold` database state. Confirmed visit status and the internal sales stage have separate versions and histories.

## Local PowerShell commands

```powershell
$dockerBin = Join-Path $env:LOCALAPPDATA 'Programs/DockerDesktop/resources/bin'
if (Test-Path (Join-Path $dockerBin 'docker.exe')) { $env:Path = "$dockerBin;$env:Path" }
if ($env:DOCKER_HOST) { throw 'Remove the Docker host override for this terminal.' }
$env:DOCKER_CONTEXT = 'desktop-linux'
$endpoint = docker context inspect desktop-linux --format '{{.Endpoints.docker.Host}}'
if ($endpoint -notmatch '^npipe:/{4}\./pipe/dockerDesktopLinuxEngine$') { throw 'Expected Docker Desktop Linux.' }
$env:PLOTSS_LOCAL_DB_PHASE = 'phase0d'
$env:PLOTSS_AUTH_PROVIDER = 'supabase'
npm.cmd run supabase:local -- check
npm.cmd run supabase:local -- start
npm.cmd run supabase:local -- dev
```

With the guarded app stopped, set `PLOTSS_LOCAL_BROWSER_BUILD=1` and `PLOTSS_LOCAL_BROWSER=firefox`. Run `npm.cmd run supabase:local -- journey-browser` for the focused cases. Set `PLOTSS_LOCAL_BROWSER_ALL=1` and run `npm.cmd run supabase:local -- browser` for the regression suite. Run `npm.cmd run supabase:local -- test` with `PLOTSS_AUTH_PROVIDER=clerk` to include identity SQL. Select the authentication provider sequentially for `clerk-agency`, `agency-rollback` and `clerk-agency-continuity` on the same database. 

```powershell
$env:PLOTSS_LOCAL_BROWSER_BUILD = '1'
$env:PLOTSS_LOCAL_BROWSER = 'firefox'
$env:PLOTSS_AUTH_PROVIDER = 'clerk'
npm.cmd run supabase:local -- clerk-agency
$env:PLOTSS_AUTH_PROVIDER = 'supabase'
npm.cmd run supabase:local -- agency-rollback
$env:PLOTSS_AUTH_PROVIDER = 'clerk'
npm.cmd run supabase:local -- clerk-agency-continuity
```

The separate provider-only check uses the Git-ignored Clerk Development configuration.

```powershell
$env:PLOTSS_CLERK_DEV_CHECK = '1'
npm.cmd run clerk:check:test
```

**Data replacement**. The guarded `upgrade` and `replay` commands replace data in the selected disposable project. They were run with `PLOTSS_LOCAL_DB_PHASE=phase0d`. Stop the app with Ctrl+C. Use the guarded `stop` command for the same project when its containers are no longer needed.

## Two-session walkthrough

In the buyer session, search Ghaziabad, choose Rent and open an approved warehouse. Review the displayed amount and billing basis. Save a rent requirement with a comparable budget. Request a future visit window and explicitly share the account phone. Check My enquiries and visits.

In a separate owner or assigned-agent session, open the existing inbox. Assign the lead if necessary and confirm the requested time. The buyer dashboard shows the confirmation after refresh. Change the approved asking price to compare it with the original enquiry terms. Close the warehouse as rented to cancel an open future visit.

## Browser and build verification

| Gate | Result | Evidence |
| --- | --- | --- |
| TypeScript and unit checks | PASS | Main app and Clerk harness type checks passed. Vitest reported 161/161 across 14 files. |
| ESLint | PASS | Zero errors and seven existing warnings. |
| Separate real Clerk Development harness | PASS | 2/2 desktop and mobile email-code sessions. Server identity, refresh, new tab, sign-out and post-logout unauthorized response. |
| Real Clerk Development staff | PASS | The main app linked the approved Development identity using real local Supabase proof. The staff account accepted the invitation, confirmed the exact visit, and lost enquiry and private file access in the same session after revocation. The buyer API showed the persisted confirmation. |
| Supabase rollback and restored Clerk | PASS | 1/1 Firefox Supabase rollback and 1/1 real Clerk restoration. Both found the same Plotss UUID, revoked membership, personal listing, owner-queue assignment, original confirmer and audit history. The combined Windows shell had returned status 1 after the final Playwright pass. A standalone restoration on the same data passed 1/1 again with explicit exit code 0. |
| Credential-free production Webpack and route checks | PASS | Local `/login`, `/register` and `/blog` returned HTTP 200. Both development sign-in entry points, the Clerk test endpoints and account setup returned HTTP 404 under the default provider. |
| Credential-free demo browsers | PASS across full and focused runs | The latest combined Chrome and Firefox run reported 23 passes, 3 failures and 40 database-only skips. The admin case hit the test deadline on its third cold route in both browsers. Chromium also timed out on buyer demo login. Split admin route checks and explicit document navigation after the demo cookie was set passed 12/12 in the follow-up, including 4 auth setup cases. All distinct demo assertions have passing evidence across the runs. |
| Guarded public blog and missing broker | PASS | `/blog` rendered HTTP 200 and its main content in Chromium and via a direct local request. The reported Phase 0A readiness error was absent. The database-backed request for a demo broker ID rendered the not-found screen. Next served the streamed not-found document with HTTP 200. |
| Firefox personal land sale | PASS | A simulated second-photo upload failure left no listing and removed files in the failed attempt folder. The form retained its input and submitted both photos on retry. Admin published the listing, the seller confirmed the buyer's window, and new approval exposed the updated ₹5.90 crore asking amount while the original remained ₹4.80 crore. Marking the property sold cancelled the future visit and removed the public detail. |
| Firefox Phase 0C and Phase 0D conflict regression | PASS | The two-agency journey exercised concurrent invitation acceptance, assignment, reassignment, same-session revocation and the expiry of an issued private download. A separate ordinary-session race case verified one enquiry from concurrent retries, one winning confirmation/cancellation action and no confirmed future visit after closure. |
| Firefox warehouse rental and concurrency | PASS | The full run had 17 passes, 13 mode or provider skips and one warehouse fixture failure. The corrected focused run passed 2/2. Desktop and 390px flows verified filters, refresh and back navigation, exact city, explicit monthly terms, the ₹25 per sq ft rate and ₹5,00,000 monthly base, and a saved requirement after a fresh login. Simulated loss of an already-committed answer reconciled one visit. The authorized agent confirmed the same India-time window. A former assignee lost access, an unrelated buyer and agency were denied, and revocation returned the lead to the owner's queue with two buyer-visible events. |
| Final Chromium regression | PASS | 18/18 applicable cases and exit code 0. The 15 skips were 13 demo cases and two provider-specific rollback cases. The full run included the warehouse renter, personal land sale, concurrency, public blog, real password login, saved listings, admin moderation, two-agency invitations and reassignment, and private Storage. |

The warehouse reruns caught a lost City selection during hydration. The form enables its controls when ready, and the ordinary buyer read verifies all saved fields. Matching compares the stored city relationship. A fixture with a neighboring-city display label was excluded. Chromium also lost a Lease click during page hydration after browser Back. The filters now wait for hydration before enabling input. Earlier browser assertions hit duplicate streamed markup, so the tests now target visible controls and content. Browser and server normalize India-time spacing to avoid the hydration error observed in the real Clerk confirmation.

Intermittent read failures interrupted earlier buyer dashboard and saved-listing checks. Both the history and inventory RPCs now use retryable reads. The dashboard offers a history retry while keeping its other sections available. The final Chromium run passed the saved-listing check. Next emitted occasional stream-close messages during navigation, including successful runs. The cause of those messages was undetermined.

## Remaining release checks

| Release check | Status |
| --- | --- |
| Hosted Supabase migration rollout and production readiness | NOT RUN |
| Google OAuth exchange | NOT RUN. Browser regression checks button availability with local Supabase configuration. |
| Real signup confirmation links | NOT RUN. Local signup and password session evidence use the guarded project. |
| Complaint-evidence upload and authorized review against hosted Storage | NOT RUN. This phase exercised local listing photos and private listing documents. |
| External email, SMS and WhatsApp delivery | NOT RUN. New visit changes commit in-app notices. Verification uses local sinks. |

Already-issued Storage download links retain their expiry. New private reads and signing depend on current permission.

Phase 0E can proceed from the verified local marketplace and identity flows. The release checks above remain open.
