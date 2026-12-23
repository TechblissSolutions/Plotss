# PLOTSS staging rehearsal runbook

## Release ownership and source

The founder owns the decision to open a staging rehearsal. Engineering owns the candidate build and smoke checks. The database owner owns migration history, backups and restore. Identity and privacy owners sign off on auth callbacks, isolation, evidence access and delivery settings. Assign named owners and a recovery contact before provisioning external resources.

Use the Phase 4 report’s snapshot manifest and fingerprint as the local evidence record. The reviewable checkout includes changes and new files that are absent from the current Git commit, including newer migrations, scripts and browser tests. Compare the snapshot manifest with `git ls-tree -r --name-only HEAD` before authorizing a release artifact. A build from the remote commit is a different candidate.

## Reproduce the candidate locally

From the existing checkout in PowerShell, create a credential-free copy. The output contains the local directory, file count and manifest digest.

```powershell
$dockerBins = @(
  'C:\Users\OS\AppData\Local\Programs\DockerDesktop\resources\bin',
  'C:\Program Files\Docker\Docker\resources\bin'
)
$env:Path = ($dockerBins -join ';') + ';' + $env:Path
$env:PLOTSS_AUTH_PROVIDER = 'supabase'
$snapshotResult = @(node scripts/phase4-local.mjs snapshot)
if ($LASTEXITCODE -ne 0) { throw 'Phase 4 snapshot creation failed' }
$snapshot = $snapshotResult[0]
Push-Location -LiteralPath $snapshot
try {
  npm.cmd ci --offline --no-audit --no-fund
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

The preview opens at `http://127.0.0.1:43236` with local Supabase Auth and the existing exact callback origin. Close its foreground app with Ctrl+C and run `node scripts/phase4-local.mjs stop $snapshot` from the source checkout. This stops only the owned project and retains its volumes. The fixed issuer ports are exclusive to one project at a time. If the check reports occupied ports, identify the active guarded project and use its own stop command before starting a different project. Port 3000 is outside this verification.

Use the guarded production build with `$env:PLOTSS_LOCAL_BROWSER_BUILD = '1'` before the browser command. Run Chromium and Firefox independently through `PLOTSS_LOCAL_BROWSER`. Use `PLOTSS_LOCAL_BROWSER_ALL=1` for the full applicable suite. For the scoped benchmark, set `PLOTSS_BENCH_MODE=candidate` and `PLOTSS_BENCH_FINAL` to the same fresh snapshot and run its guarded `benchmark` command on an empty fixture. Enable the already approved Clerk Development checks separately. [Phase 4 functional evidence](../PLOTSS_PHASE_4_FUNCTIONAL_REPORT.md).

To rehearse a synthetic complaint backup, run `node scripts/phase4-local.mjs backup-fixture $snapshot`. Stop that source project, create and install a second Phase 4 snapshot, and start that project on the now-free loopback ports. Set `PLOTSS_LOCAL_PHASE4_BACKUP_SOURCE` to the stopped source path and run `node scripts/phase4-local.mjs restore-fixture $restoreSnapshot`. The restore requires a separate owned project and the same database fingerprint. It compares the complaint, evidence and review rows separately from the private attachment bytes.

## Staging configuration after explicit approval

| Scope | Variable names or controls |
| --- | --- |
| Public app and Supabase build | `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| Server-only Supabase | `SUPABASE_SERVICE_ROLE_KEY`, `PLOTSS_AUTH_PROVIDER` |
| Clerk Development verification only | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `PLOTSS_CLERK_ISSUER`, `PLOTSS_CLERK_TEST_EMAIL`, `PLOTSS_CLERK_DEV_CHECK`, `PLOTSS_LOCAL_CLERK_ORIGIN` |
| Controlled delivery and support | `EMAIL_PROVIDER`, `WHATSAPP_PROVIDER`, `NOTIFY_EMAIL_FROM`, `NEXT_PUBLIC_WHATSAPP_NUMBER`. Use restricted test sinks and an approved recipient allowlist. Keep live provider credentials absent during rehearsal. |
| Local and test-only | `PLOTSS_LOCAL_DB_PHASE`, `PLOTSS_LOCAL_WEB_DEV`, `PLOTSS_LOCAL_BROWSER_BUILD`, `PLOTSS_LOCAL_BROWSER_ALL`, `PLOTSS_LOCAL_RELEASE_SNAPSHOT`, `E2E_RUN_LIVE`, `E2E_CONFIRM_NOT_PRODUCTION`, `E2E_SUPABASE_URL`, `E2E_SUPABASE_SERVICE_ROLE_KEY`, `E2E_PLOTSS_INBOX`, `PLOTSS_BENCH_MODE` |

1. Create a separate staging application, project, access group, delivery sink and secrets store. Use fictional listings and synthetic users. Require restricted access before the first build is exposed and enforce no indexing at the host and response levels. Smoke-test sitemap, canonical URLs and index controls under the staging hostname.
2. Install locked dependencies with `npm ci` and build using `npm run build -- --webpack` against the approved staging configuration. Verify that public build-time variables point to staging. Use Supabase Auth for this rehearsal. The current Clerk main-app integration is restricted to approved local development tuples and needs a separate hosted verification decision.
3. Compare the staging migration history with `supabase/fresh-migrations.json` and the reviewed candidate migration files. Check earlier legacy bootstrap migrations, exact issuer checks and the pre/post fingerprints. Evaluate outstanding forward migrations individually. Preserve hosted issuer protections and use the database owner's approved forward deployment process.
4. Take a staged, encrypted backup and document its coverage and restoration timing. Record database schema, auth, policies, sequences and an inventory of private Storage objects with digests. Restore the database and the object bytes into a second isolated target and check them independently. The local synthetic complaint fixture exercises a smaller scope than a full staging recovery.
5. Configure exact Supabase confirmation and password-reset redirect allowlists for the staging origin. Review the repository’s `/auth/callback`, `/auth/confirm` and `/reset-password` routes. Enable Google OAuth only after its separate credentials, allowed origin, provider callback and end-to-end sign-in are approved.
6. Verify `listing-docs` and `complaint-evidence` privacy and reviewer access, the existing listing-photo policy, draft/public projection, signed-link expiry and revocation. Verify local or sandbox message capture before enabling any staged notification workflow. Retention and ambiguous upload cleanup require a policy decision.
7. In the production build, check home, catalogue, match, detail, blog, login, confirmation, recovery, account switching, post/review/resubmission, buyer consent, enquiry retry, visit changes, assignment and revoked access. Confirm development login routes return 404 and the signed-out homepage remains useful when an optional read fails. Verify status from visible content as well as HTTP.
8. Configure sanitized monitoring for HTTP failures, error-boundary occurrences, missing migrations, auth and callback errors, queue operations and latency. Exclude contact details, request bodies, private criteria, evidence links and auth artifacts. Investigate original reference `44564995` only with a known origin, route and correlated logs.

## Rollback

Pause release on any unexplained schema drift, privacy failure, duplicate write, broken recovery, incident recurrence on the candidate or failed restore. Keep the failed deployment's sanitized evidence and record the exact build and target. Engineering verifies schema compatibility before restoring the previous artifact. The identity owner verifies stable account IDs and access revocation before any separate provider fallback. For data recovery, the database owner coordinates pausing writes, restoring into an isolated target, validating database and Storage, and obtaining release-owner approval before switching traffic.
