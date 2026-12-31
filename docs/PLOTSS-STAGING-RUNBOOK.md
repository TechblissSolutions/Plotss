# PLOTSS staging rehearsal runbook

## Release ownership and source

The founder owns the decision to open a staging rehearsal. Engineering owns the candidate build and smoke checks. The database owner owns migration history, backups and restore. Identity and privacy owners sign off on auth callbacks, isolation, evidence access and delivery settings. Assign named owners and a recovery contact before provisioning external resources.

Use the Phase 6 report and its input manifest for the candidate review. Recompute the manifest from the exact source supplied for deployment. A commit identifies Git content and the manifest identifies runtime inputs, including any local candidate source. Record both along with the lockfile, Node and Next.js versions, build flags and final deployment artifact ID. The Phase 6B decision is **HOLD** until the founder approves the completed change sheet. [Phase 6 report](../PLOTSS_PHASE_6_REPORT.md)

## Reproduce the candidate locally

From the existing checkout in PowerShell, create a credential-free copy. The output contains the local directory, file count and manifest digest.

```powershell
$dockerBins = @(
  'C:\Users\OS\AppData\Local\Programs\DockerDesktop\resources\bin',
  'C:\Program Files\Docker\Docker\resources\bin'
)
$env:Path = ($dockerBins -join ';') + ';' + $env:Path
$env:PLOTSS_AUTH_PROVIDER = 'supabase'
$env:PLOTSS_PHASE6_LOCAL = '1'
$work = New-Item -ItemType Directory -Force -Path '.supabase-local/phase6-work'
$env:TEMP = $work.FullName
$env:TMP = $work.FullName
$snapshotResult = @(node scripts/phase4-local.mjs snapshot)
if ($LASTEXITCODE -ne 0) { throw 'Phase 4 snapshot creation failed' }
$snapshot = $snapshotResult[0]
Push-Location -LiteralPath $snapshot
try {
  npm.cmd ci --ignore-scripts --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw 'Locked installation failed' }
} finally {
  Pop-Location
}
node scripts/phase4-local.mjs check $snapshot
if ($LASTEXITCODE -ne 0) { throw 'Guarded environment check failed' }
node scripts/phase4-local.mjs start $snapshot
if ($LASTEXITCODE -ne 0) { throw 'Guarded database startup failed' }
node scripts/phase4-local.mjs preview $snapshot
```

The parallel Phase 6 preview uses `http://127.0.0.1:43237` and its guarded API, PostgreSQL, Studio and Mailpit ports are 56031–56034. The exact callback origin remains loopback. Close its foreground app with Ctrl+C and run `node scripts/phase4-local.mjs stop $snapshot` from the source checkout with the same process flags and temporary path. If the ports are occupied, identify the owner and use its own lifecycle instructions. The Phase 5C review uses 43236 and 56131–56134. [Phase 5C report](../PLOTSS_PHASE_5C_REPORT.md)

Use the guarded production build with `$env:PLOTSS_LOCAL_BROWSER_BUILD = '1'` before `browser` and `recovery-browser`. Set `PLOTSS_LOCAL_BROWSER` per browser and `PLOTSS_LOCAL_BROWSER_ALL=1` for the marketplace suite. Capture tiers use `PLOTSS_PHASE5B_CAPTURE=1` with `PLOTSS_PHASE5C_CAPTURE=1`, and `PLOTSS_PHASE3_CAPTURE=after` in separate invocations. For the scoped benchmark, set `PLOTSS_BENCH_MODE=candidate` and `PLOTSS_BENCH_FINAL` to the same fresh snapshot and run `benchmark` on an empty fixture. The Phase 6 parallel launcher uses Supabase Auth. Live Clerk Development verification requires its own approved scope. [Phase 4 functional evidence](../PLOTSS_PHASE_4_FUNCTIONAL_REPORT.md)

To rehearse a synthetic complaint backup, run `node scripts/phase4-local.mjs backup-fixture $snapshot`. Stop that source project, create and install a second Phase 4 snapshot, and start that project on the now-free loopback ports. Set `PLOTSS_LOCAL_PHASE4_BACKUP_SOURCE` to the stopped source path and run `node scripts/phase4-local.mjs restore-fixture $restoreSnapshot`. The restore requires a separate owned project and the same database fingerprint. It compares the complaint, evidence and review rows separately from the private attachment bytes.

## Staging configuration after explicit approval

### Consolidated approval sheet

| Approval owner | Required input and authorization |
| --- | --- |
| Founder and engineering | Approve the exact candidate manifest, commit or reviewed artifact and QA-only release scope. Confirm the Vercel team and dedicated staging project IDs, project plan, protected origin, all deployment aliases, named QA access group, deployment operator and allowed budget. Authorize deployment, access verification, rollback and teardown for those targets. |
| Database owner | Confirm isolated staging and restore Supabase organization and project refs, region, capacity and backup plan. Approve separate Storage buckets, synthetic seed and test data, migration manifest, forward steps, pre-write recovery point and isolated restore. Set recovery time and recovery point objectives and identify the incident and restore owners. |
| Identity and privacy owners | Approve Supabase Auth rehearsal, exact site and callback URLs, synthetic buyer, seller, agency and reviewer recipients, Mailpit-equivalent delivery sink, recipient allowlist, retention and evidence cleanup. Confirm reviewer access and a deprovisioning operator. Google, Clerk and hosted email checks each require their own approved targets and scope. |
| Operations owner | Confirm secret injection via project-scoped secure storage, hostname protection plan support, monitoring destination and data retention. Approve spending cap, expiration date, rollback artifact or first-release access closure, teardown operator and post-cleanup verification. |

Provide identifiers, decisions and names through the change sheet. Put credentials only in the approved secrets store. Keep production work outside this staging approval.

| Scope | Variable names or controls |
| --- | --- |
| Public app and Supabase build | `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| Server-only Supabase | `SUPABASE_SERVICE_ROLE_KEY`, `PLOTSS_AUTH_PROVIDER` |
| Restricted QA graphics | `NEXT_PUBLIC_PLOTSS_REALISTIC_INSPECTION=disabled` at build time if Realistic software timing remains open. The illustrator, HTML measurements and enquiry flow remain available. |
| Clerk Development verification only | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `PLOTSS_CLERK_ISSUER`, `PLOTSS_CLERK_TEST_EMAIL`, `PLOTSS_CLERK_DEV_CHECK`, `PLOTSS_LOCAL_CLERK_ORIGIN` |
| Controlled delivery and support | `EMAIL_PROVIDER`, `WHATSAPP_PROVIDER`, `NOTIFY_EMAIL_FROM`, `NEXT_PUBLIC_WHATSAPP_NUMBER`. Use restricted test sinks and an approved recipient allowlist. Keep live provider credentials absent during rehearsal. |
| Local and test-only | `PLOTSS_LOCAL_DB_PHASE`, `PLOTSS_LOCAL_WEB_DEV`, `PLOTSS_LOCAL_BROWSER_BUILD`, `PLOTSS_LOCAL_BROWSER_ALL`, `PLOTSS_LOCAL_RELEASE_SNAPSHOT`, `E2E_RUN_LIVE`, `E2E_CONFIRM_NOT_PRODUCTION`, `E2E_SUPABASE_URL`, `E2E_SUPABASE_SERVICE_ROLE_KEY`, `E2E_PLOTSS_INBOX`, `PLOTSS_BENCH_MODE` |

1. Create a separate staging application, project, access group, delivery sink and secrets store. Use fictional listings and synthetic users. Require restricted access before the first build is exposed and enforce no indexing at the host and response levels. Smoke-test sitemap, canonical URLs and index controls under the staging hostname.
2. Install locked dependencies with `npm ci` and build using `npm run build -- --webpack` against the approved staging configuration. Verify that public build-time variables point to staging. Use Supabase Auth for this rehearsal. The current Clerk main-app integration is restricted to approved local development tuples and needs a separate hosted verification decision.
3. Compare the staging migration history with `supabase/fresh-migrations.json` and the reviewed candidate migration files. Reconcile both historical `0004` files using their distinct mapped versions, the first-admin bootstrap exclusion and the current approved issuer tuples. Record pre/post fingerprints. Apply only the reviewed forward changes once the approved recovery point and restore target are available.
4. Take a staged, encrypted backup and document its coverage and restoration timing. Record database schema, auth, policies, sequences and an inventory of private Storage objects with digests. Restore the database and the object bytes into a second isolated target and check them independently. The local synthetic complaint fixture exercises a smaller scope than a full staging recovery.
5. Configure exact Supabase confirmation and password-reset redirect allowlists for the staging origin. Review the repository’s `/auth/callback`, `/auth/confirm` and `/reset-password` routes. Enable Google OAuth only after its separate credentials, allowed origin, provider callback and end-to-end sign-in are approved.
6. Verify `listing-docs` and `complaint-evidence` privacy and reviewer access, the existing listing-photo policy, draft/public projection, signed-link expiry and revocation. Verify the current listing-document response returns a private attachment with `no-store`. Check Supabase Auth confirmation and password-reset delivery separately from ZeptoMail app notifications. Keep WhatsApp and live recipients disabled. Retention and ambiguous upload cleanup require a policy decision.
7. In the production build, check home, catalogue, match, detail, blog, login, confirmation, recovery, account switching, post/review/resubmission, buyer consent, enquiry retry, visit changes, assignment and revoked access. Confirm development login routes return 404 and the signed-out homepage remains useful when an optional read fails. Verify status from visible content as well as HTTP.
8. Configure sanitized monitoring for HTTP failures, error-boundary occurrences, missing migrations, auth and callback errors, queue operations and latency. Exclude contact details, request bodies, private criteria, evidence links and auth artifacts. Investigate original reference `44564995` only with a known origin, route and correlated logs.

## Rollback

Pause release on any unexplained schema drift, privacy failure, duplicate write, broken recovery, incident recurrence on the candidate or failed restore. Keep the failed deployment's sanitized evidence and record the exact build and target. Engineering verifies schema compatibility before restoring the previous artifact. The identity owner verifies stable account IDs and access revocation before any separate provider fallback. For data recovery, the database owner coordinates pausing writes, restoring into an isolated target, validating database and Storage, and obtaining release-owner approval before switching traffic.

For a first staging deployment, close reviewer access if there is no compatible prior artifact. Confirm signed-out access is blocked on every alias and route. When the approved window ends, export sanitized test evidence, remove synthetic recipients and reviewer access, and confirm fixture and environment teardown with the database owner. Record the budget outcome, restore evidence and remaining retention obligations. [Vercel Deployment Protection](https://vercel.com/docs/deployment-protection) · [Vercel environment variables](https://vercel.com/docs/environment-variables) · [Supabase backup scope](https://supabase.com/docs/guides/platform/backups) · [Supabase auth redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) · [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
