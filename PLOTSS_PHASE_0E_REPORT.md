# PLOTSS Phase 0E verification

## Founder summary

Buyer ka signup aur password reset local email ke actual links se verify hua. Report ke saath signed-in user ab private attachment bhej sakta hai. Upload interrupt ho toh usi report ko retry kar sakta hai. Reviewer ka admin access hatte hi naye downloads band ho jaate hain. Property detail aur blog ab poori listing inventory load nahi karte. Buyer, seller aur agency ke pehle se verified marketplace rules ko regression suites mein rakha gaya hai.

## Candidate and environments

- Started on `master` at `22836e703dac274ec351bf3fe9c41a569a40ebaf`, with zero staged, 97 modified tracked and 94 untracked paths in the starting inventory. The older linked worktree made a standard Git status fail, so the inventory ignored submodule recursion. The local checkpoint `7fdda6a` records Phases 0A–0D together. Their changes were already mixed in the starting worktree. Phase 0E implementation is in local commit `c10a5d1`. Unrelated changes, ignored configuration and local DB volumes were retained.
- The reviewed first-party snapshots use separate dependencies and generated output in Windows Temp. Their manifests are `candidate-files.txt`. The final manifest contained 384 first-party files, including 342 runtime, test and build paths, all present in Git's tracked inventory. Dependencies were installed from the public registry using the checked-in npm lockfile, Node `24.14.1` and npm `11.21.3`. The candidate Webpack build uses Next.js `16.5.2` and the default Supabase authentication provider. Clerk was selected only for guarded local verification.
- Docker Desktop `desktop-linux` used its local Windows named pipe and WSL 2 kernel `6.18.58.1-microsoft-standard-WSL2`. Phase 0E used API `55631`, PostgreSQL `55632`, local inbox `55634` and app `43226`. The distinct restore project used API `55731`, PostgreSQL `55732` and benchmark app `43228`. The guard validates the marker, workdir, configuration, migration sources, database container identity, actual port bindings and absence of hosted links. Port 3000 remained outside verification.

## Verification evidence

| Check | Status | Evidence |
| --- | --- | --- |
| Phase 0D starting contract | PASS | Reconciled 26 migrations and fingerprint `6954012e64c780616fa32dcc02ddc182f1dab091e3847e9d41b56469ccd6247b`. |
| Populated upgrade and empty database replays | PASS | Verified preserved UUID, provider mapping, agency invitation, visit, asking terms, contact consent, notification, audit and private file bytes. Both empty replays and the upgraded schema applied 28 versions with fingerprint `43a6bd407fcdac69cafc8c94c20b74d3f75c62195529e6653f06efb19f00be87`. |
| Database authorization regressions | PASS | Five SQL suites covered data contract, identity handling, agency lifecycle, listing/enquiry lifecycle and complaint staging and write boundaries. Expanded assertions verified pending visit revision, decline, suspension, explicit reconfirmation and lease closure. Test identities in these SQL suites are synthetic claims. |
| Local email confirmation and password reset | PASS | Chromium and Firefox production builds on Next.js 16.5.2. Ordinary sign-in denied the unconfirmed address. The browser consumed the owned inbox message through the application callback, onboarded the same profile, signed out, requested a real recovery email, changed the password, rejected the old password and signed in with the new one. Reused confirmation and reset links produced no new code or access token. |
| Complaint attachment and review | PASS | Real browser sessions submitted an anonymous text report and an authenticated upload. The suite rejected wrong type and oversize, forced a local Storage rejection, and retried the same report. Downloaded bytes matched and the response was private. Separate accounts were denied download and signing. Demotion removed new reads and signing in the same session. |
| Admin account security UI | PASS | The original controls had no submit binding. The updated form uses the guarded server action and waits for hydration before accepting input. The full Chromium run verified the real local rejection for a wrong current password. |
| Separate real Clerk Development harness | PASS, 2/2 | Desktop and mobile actual email-code authentication, server-side session, refresh, new tab, logout and denial after logout. Exit `0`. |
| Main-app Clerk and provider continuity | PASS, 3/3 | `clerk-agency`, Firefox `agency-rollback` and `clerk-agency-continuity` each exited `0` on one synthetic dataset. The real Clerk staff account accepted the invitation, confirmed the exact visit, and lost access to the assignment and private file on revocation. The same Plotss UUID, personal listing, recorded confirmer, owner queue and audit trail persisted after switching providers. Relinking to a different Plotss account was denied. |
| Restore rehearsal | PASS | The separate owned project reproduced the exact synthetic report, evidence metadata, review note and 57 private PDF bytes. The exercise restores this fixture and recreates a synthetic principal. A full database, provider account or all-bucket restore remains a separate staging check. |
| Clean install and build | PASS | Credential-free `npm ci` installed 486 packages. Next.js 16.5.2 Webpack compiled, type-checked and generated production routes. The installation used an empty user npm configuration. |
| TypeScript, unit and lint | PASS | Main app TypeScript, Clerk harness TypeScript, unit tests and ESLint each exited `0` in the exact final credential-free snapshot. Vitest 5.0.3 reported 161/161 across 14 files. ESLint reported zero errors and warnings. Vite emitted configuration transition warnings. |
| Credential-free production smoke | PASS | `/`, `/login`, `/register`, `/blog` and `/sitemap.xml` returned `200`. Dev login pages and POST route, Clerk session API and account setup returned `404`. The home page labeled sample inventory. The missing broker served HTTP `200` with the not-found document and `noindex`. |
| Credential-free demo browsers | PASS | Chromium and Firefox in one isolated Turbopack cycle on port 43229. 30 passed including four demo auth setups, 46 database-only skips, zero failures, no retries, exit `0`. Earlier combined Webpack runs exposed a lost demo form submission and occasional guest-page hydration failures. |
| Keyboard and responsive smoke | PASS, 4/4 | On the credential-free production app, Chromium and Firefox at 390 px and 1440 px opened the named sign-in dialog by keyboard, placed focus inside it, restored focus after Escape and confirmed the listing page fit the viewport. All four contexts used reduced motion. |
| Guarded Chromium full browser suite | PASS | Final production-mode Next.js 16.5.2 run reported 21 passed, 15 skipped, zero failures and no retries, exit `0`. Covers marketplace, same-device account isolation, local inbox recovery, complaint reviews and the new public broker case. Earlier runs reported 18 passes and two shared-account seller failures, then 20 passes before the broker test was added, then 19 passes with two hydration-related failures. |
| Guarded Firefox full browser suite | PASS | Final production-mode Next.js 16.5.2 run reported 21 passed, 15 skipped, zero failures and no retries, exit `0`. The initial Firefox run reproduced the same two shared-fixture seller failures. A later run reported 20 passes and one saved-list reload error. For each final browser, the 15 skips were 13 demo-only cases and two provider rollback cases selected by different wrapper commands. |

The email test uncovered an unexpected origin switch. The server finished code exchange and redirected the same path through a different loopback hostname. The browser could no longer use the original host's cookie. The server now returns an allowlisted relative `Location` and private response headers. Sign-out and account-changing login navigate through a new document after the auth change. The complaint form uses POST and enables inputs after hydration, and the app checks both the account and report at upload and review time.

Saved listings now stay with the signed-in account. Only guest actions write to the new guest-only browser key. The app can transfer those guest saves on sign-in. Earlier browser storage mixed signed-in and guest entries. It is deliberately left separate because ownership cannot be reconstructed from the old key. Account saves in the database remain available.

Two earlier Clerk main-app attempts on the Next.js 16.5.2 Webpack development server failed with an invalid client chunk and exit `1`. The guarded Phase 0E Clerk browser path now uses separate Turbopack development output. The rerun passed the three provider steps. The production build and Supabase browser suites still use Webpack. A few stream-write errors remained in the successful Clerk development run. Their cause was undetermined, and the workflow, private read denial and continuity assertions completed.

The public broker profile previously contained a fixed phone number and example endorsements. It now shows the broker's stored biography and available listings, and routes visitors to the selected listing for the existing contact and enquiry workflow. The public broker read no longer selects private inventory counts.

The release browser case enables public broker profiles through the ordinary admin settings form on the disposable database, then restores the exact original feature row. An earlier version restored the flag value and left behind a new default reference row. After restoring the original state, the final Chromium and Firefox runs finished with the same schema and reference fingerprint recorded by both empty replays. The guarded stop commands completed for both owned Phase 0E projects and retained their volumes.

The account-switch case uses independent accounts so global sign-out cannot revoke another test's fixture session. Saved-list removal and contact unlock wait for hydration, and the saved count follows a confirmed database write. A Firefox rerun observed a document reload abort while the former background refresh was active, after the saved record was already removed. The final form updates its state without that refresh, and the regression reopens the dashboard in a new tab to verify persistence.

The Supabase proxy passes refreshed session cookies into the current request and applies the response cache headers supplied by the SDK. Application session reads retain server-side verification. [Supabase SSR guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs&queryGroups=framework&router=app)

## Marketplace coverage

| Journey | What was verified |
| --- | --- |
| Ghaziabad warehouse | Browser filters preserved Rent, city and Back navigation at desktop and 390 px. The listing showed ₹25 per sq ft per month and a ₹5,00,000 monthly base for 20,000 chargeable sq ft. A requirement survived fresh login, matched eligible listings and excluded the neighboring city. A repeated request after a simulated lost response resolved to one visit. |
| Personal land sale | Browser evidence covered failure of the second photo upload, clean retry, admin publication, enquiry and visit confirmation, price change from ₹4.80 crore to ₹5.90 crore, preserved original terms and public removal after closure. The future visit was cancelled. |
| Lease, consent and appointments | Persisted SQL tests covered `Rented` and `Leased` closure labels, no new seller lead for a contact-only unlock, explicit callback consent, exact visit approval, pending revision, decline, a historical confirmation, and suspension followed by explicit reconfirmation. The browser concurrently submitted and confirmed or cancelled one request and checked its durable result. |
| Agency boundaries | The two-agency browser flow used actual invitations, assignment, reassignment, revocation and private Storage. SQL also covered a future visit returning to the owner when the internal sales stage was already closed. The provider continuity sequence checked the original confirmer and audit records after the switch. |
| Public broker profile | A publicly eligible broker showed the correct canonical URL and only its active listing. A visitor entered the listing through the keyboard-accessible card link. The missing broker rendered the not-found page with `noindex`. |
| Coverage limits | There is no export workflow exercised. A complete browser cross-product for lease billing in every card, map and comparison view and for every suspension/expiry state was not run. SQL and browser results remain separate evidence. |

## Performance

The benchmark used the same owned restore database, 30 and 300 live synthetic sale listings, and sequential production Webpack processes. For each route and size, one first GET and five further GETs were captured. The table reports decoded document bytes and warm median response headers time. Numbers are direct localhost HTTP timings, without viewport, browser rendering or network throttling. The baseline used the Phase 0D framework lock. The scoped inventory code and framework patch were both present in the candidate, so timing differences cannot be attributed to a single change.

| Listings | Route | Decoded bytes, Phase 0D → 0E | Sample listing slugs, Phase 0D → 0E | Warm median ms, Phase 0D → 0E |
| ---: | --- | ---: | ---: | ---: |
| 30 | Home | 160,232 → 175,179 | 30 → 30 | 23 → 10 |
| 30 | Search | 333,160 → 337,016 | 30 → 30 | 24 → 9 |
| 30 | Detail | 125,368 → 86,584 | 30 → 4 | 20 → 7 |
| 30 | Blog | 78,710 → 33,945 | 30 → 0 | 12 → 7 |
| 30 | Buyer dashboard | 46,395 → 46,018 | 6 → 6 | 83 → 78 |
| 300 | Home | 585,356 → 614,343 | 300 → 300 | 44 → 14 |
| 300 | Search | 2,933,660 → 2,951,556 | 300 → 300 | 80 → 10 |
| 300 | Detail | 550,483 → 86,584 | 300 → 4 | 42 → 7 |
| 300 | Blog | 503,825 → 33,945 | 300 → 0 | 35 → 8 |
| 300 | Buyer dashboard | 46,395 → 46,018 | 6 → 6 | 87 → 90 |

At 300 records, detail delivered 84% fewer decoded bytes and blog 93% fewer. Warm timing ranged from 37–47 ms to 6–8 ms for detail and 34–35 ms to 8–13 ms for blog. The authenticated dashboard ranged from 79–114 ms to 77–118 ms. First route timings at 300 were 529 → 583 ms for home, 95 → 11 ms for search, 46 → 10 ms for detail, 38 → 10 ms for blog and 88 → 120 ms for the dashboard. Only home was the first page from a freshly started process. Search still serializes the inventory for filters and map coverage. Its nearly 3 MB decoded response remains a limit at this fixture size. Query counts and browser Web Vitals require separate instrumentation.

## Permissions and operational limits

- Anonymous reports may submit text. Signed-in reporters can stage an attachment. The route streams supported PNG, JPEG, WebP or PDF files as downloads. Size is capped at 768 KiB inside the smaller application form contract. The trusted side checks the first bytes and declared type. This is file-type screening. Content scanning, abuse monitoring for truly anonymous submissions, and abandoned-upload retention are staging decisions.
- The evidence path is opaque. The application checks current admin access and uses ordinary authenticated metadata and Storage reads with `Cache-Control: private, no-store`. The reviewer route delivers file bytes directly. A previously issued Storage signed link retains its expiry if an authorized API client issued one separately.
- The dependency audit ran against public package versions only. The patches are Next.js 16.5.2, Vite 8.3.7, Vitest 5.0.3 and scoped lint-tool updates to `cross-spawn` 7.1.1 and `zod` 4.6.6. The baseline reported 15 entries. The final runtime-only audit exited `0` with zero entries. The full audit exited `1` with eight moderate development-only entries in the `typescript-eslint` family, `minimatch` and `semver`. It reported zero critical and high entries. [Next.js advisory](https://github.com/vercel/next.js/security/advisories/GHSA-v7pf-f7p7-pj9g) · [Additional Next.js advisory](https://github.com/vercel/next.js/security/advisories/GHSA-4f2j-f7g9-g3gf)
- Hosted migration mapping, complete backup and restore, hosted complaint review, real production signup/recovery delivery, Google OAuth if enabled, external messaging, monitoring and approval remain separate release work. Local runs used synthetic accounts and local sinks.

| Priority | Remaining release risk |
| --- | --- |
| Launch blocker | Hosted migration history and backups, provider callbacks and recovery, reviewer permissions and delivery channels still require an authorized staging run. |
| Medium | The public search response still grows with inventory. The benchmark measured local decoded documents, with real mobile interaction metrics and database query counts outstanding. |
| Medium | Eight development-only npm findings remain. Retention for pending complaint uploads, review malware handling and rate controls for anonymous text reports need a staging decision. |

## Changed files

| Area | Files |
| --- | --- |
| Database | `supabase/migrations/0026_private_complaint_evidence.sql`, `0027_phase0e_local_identity_ports.sql`, `supabase/fresh-migrations.json`, `supabase/scripts/{phase0a-access,phase0d-journeys,phase0e-evidence,phase0e-upgrade}.sql` |
| Complaint and administration | `src/app/(site)/report/{actions,page,ReportForm}`, `src/app/admin/reports/[id]/{page,evidence/[evidenceId]/route}`, `src/app/admin/account/{AccountForm,page}`, `src/app/admin/page.tsx`, `src/lib/{complaint-evidence,db/reports}.ts` |
| Authentication and public reads | `src/proxy.ts`, `src/app/auth/{callback/route,confirm/page}`, `src/components/{AuthModal,ResetPasswordForm,SignOutButton}.tsx`, `src/lib/{session,site-data,db/listings,identity/runtime}.ts`, `src/app/(site)/{layout,page,search/page,listing/[slug]/page,broker/[id]/page,saved-actions}`, `src/app/layout.tsx`, `src/ui/{AppProvider,routes}.tsx`, `src/ui/types.ts`, `src/ui/components/{ListingExtras,VisitRequestForm}.tsx`, `src/ui/dashboards/BuyerDashboard.tsx`, `src/ui/screens/{PropertyDetailScreen,BrokerProfileScreen}.tsx` and scoped public image handling |
| Verification and build | `scripts/{supabase-local,phase0e-backup,phase0e-benchmark}.mjs`, `e2e/{buyer-dashboard,phase0e-release,phase0a-database,phase0d-journeys}.spec.ts`, `e2e/support/{agency,live-db}.ts`, `scripts/clerk-check/tests/phase0c-clerk.spec.ts`, Next and Playwright configuration, `package.json`, `package-lock.json` |
| Handoff | `PLOTSS_PHASE_0E_REPORT.md`, `docs/{25-agent-architecture,29-agent-progress-tracker,PLOTSS-RELEASE-CHECKLIST}.md` |

## Controlled reruns

In PowerShell with Docker Desktop `desktop-linux` selected, use the isolated phase. `upgrade` and `replay` **replace data in the selected owned scratch project**. Run them before the browser and provider sequence.

```powershell
$dockerBin = Join-Path $env:LOCALAPPDATA 'Programs/DockerDesktop/resources/bin'
if (Test-Path (Join-Path $dockerBin 'docker.exe')) { $env:Path = "$dockerBin;$env:Path" }
$env:DOCKER_CONTEXT = 'desktop-linux'
$env:PLOTSS_LOCAL_DB_PHASE = 'phase0e'
$env:PLOTSS_AUTH_PROVIDER = 'clerk'
npm.cmd run supabase:local -- start
npm.cmd run supabase:local -- upgrade
npm.cmd run supabase:local -- replay
npm.cmd run supabase:local -- test
$env:PLOTSS_AUTH_PROVIDER = 'supabase'
$env:PLOTSS_LOCAL_BROWSER_BUILD = '1'
$env:PLOTSS_LOCAL_BROWSER_ALL = '1'
$env:PLOTSS_LOCAL_BROWSER = 'chromium'
npm.cmd run supabase:local -- browser
$env:PLOTSS_LOCAL_BROWSER = 'firefox'
npm.cmd run supabase:local -- browser
```

Use `release-browser` for the local inbox, complaint and public broker subset. Use `clerk-agency`, `agency-rollback`, `clerk-agency-continuity` on the same database in that order, selecting `clerk`, `supabase` and `clerk` respectively. In a clean credential-free checkout with `PLOTSS_ISOLATED_DEMO=1`, `npm.cmd run test:e2e -- --reporter=line` uses port 43229. The fixture backup uses `backup-fixture` on `phase0e`, then `start` and `restore-fixture` on `phase0e-restore`. The export is a write-once snapshot of a synthetic complaint within the owned source directory. The benchmark uses that restore phase with `PLOTSS_AUTH_PROVIDER=supabase` and the two credential-free snapshot paths in `PLOTSS_BENCH_BASELINE` and `PLOTSS_BENCH_FINAL`.

## Five-minute owner walkthrough

1. In a buyer session, open a currently published warehouse, check the displayed terms and submit a future India-time visit window with explicit contact-sharing consent. Open My enquiries and visits.
2. In a second session, confirm the exact window as the listing owner or the assigned agent. Refresh the buyer dashboard and check the persisted decision and original price.
3. In the buyer session, open Report a problem from the listing. Submit a harmless evidence file and record the report reference. Sign in as an authorized reviewer in the second session, locate the report and download its evidence. Use the local test fixture to verify that access removal prevents subsequent downloads.

## Readiness decisions

| Environment | Decision | Basis and remaining work |
| --- | --- | --- |
| Local Phase 1 development | **READY** | Guarded marketplace and privacy workflows, real email recovery, real Clerk continuity, reproducible builds and local relational and Storage recovery support starting the next product phase. The coverage limits and remaining lint-tool advisories are recorded above. |
| Staging rehearsal | **READY TO PLAN** | Approve a distinct staging project and release candidate, choose the intended provider, reconcile hosted migration history and issuer trust, prepare recoverable database and Storage backups, and designate rollout and incident owners. [Release checklist](docs/PLOTSS-RELEASE-CHECKLIST.md) |
| Public launch | **HOLD** | Staging must pass migration, recovery, actual delivery, OAuth if advertised, hosted complaint privacy, backups and monitoring. The release owner must approve the launch separately. |
