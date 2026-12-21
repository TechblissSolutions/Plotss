# PLOTSS release checklist

Each environment has its own decision and approval. The observed results are in the [Phase 0E verification report](../PLOTSS_PHASE_0E_REPORT.md).

## Local candidate

- [ ] Engineering records the exact Git commit, Node and npm versions, and clean `npm ci` result. Run `npm run build -- --webpack` with the committed lockfile. The candidate includes `src`, `public`, `scripts`, `tests`, `e2e`, `supabase` migration sources and mapping, generated content registry, framework and TypeScript configuration, and the package manifests. Compare the snapshot's `candidate-files.txt` with `git ls-tree -r --name-only HEAD` before handing off. Exclude private env files, node_modules, caches, generated build output, browser state and local database storage.
- [ ] Release owner signs off the final supported browser runs, local account recovery, complaint reviewer revocation, role isolation, restored synthetic attachment bytes, and amended advisory inventory. Keep root port 3000 outside database verification.
- [ ] Support verifies that visitors have a way to report a listing or account and can identify their report reference. Reviewers can find the case and download evidence through the authorized route. Give access through the existing platform admin role only.

## Staging rehearsal

- [ ] Release owner approves a separate staging rehearsal. Provision a distinct isolated project and test domain, restrict access, and exclude the environment from search indexing. Use synthetic data and captured local or sandbox deliveries.
- [ ] Database owner reconciles hosted migration history against `supabase/fresh-migrations.json` and confirms what earlier schema objects and policies actually exist. Review historical admin bootstrap separately and provision administrators via the approved process. Review the local-only issuer guards in `0023_phase0d_local_identity_ports.sql` and `0027_phase0e_local_identity_ports.sql`. Confirm hosted runtime issuer allowlists contain only the approved hosted issuer. Never enable loopback trust there.
- [ ] Release owner chooses the staged authentication provider. The default production build is Supabase Auth. Clerk is currently guarded development verification. A hosted Clerk change requires its own approval and tested account recovery, callbacks, account linking, issuer configuration, revocation and provider rollback.
- [ ] Infrastructure owns environment plumbing. Browser build variables are `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_SITE_URL`. Server-only variables include `SUPABASE_SERVICE_ROLE_KEY` and `PLOTSS_AUTH_PROVIDER`. If a separate Clerk approval is granted, review `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` and `PLOTSS_CLERK_ISSUER` against the transition notes. Keep provider credentials in the environment's secret store and test-only configuration out of staging and production.
- [ ] Configure exact hosted callback URLs for signup, reset and optional Google OAuth. Verify confirmation from a fresh session where supported, expired and reused links, password recovery, logout, the session after a browser refresh, and reauthentication on an actual device.
- [ ] Review the complaint bucket as private. Verify allowed MIME types, size limit, upload retry, no duplicate report, direct access denial, review access and access removal. Set retention and abandoned-upload handling. Issue no permanent or public links. Review moderation and escalation ownership.
- [ ] Database and infrastructure owners take and verify an encrypted staging backup before migration. Record restore time, allowed data loss, schema and auth coverage, sequence positions and object coverage. Export Storage bytes separately with path, content type and digest. Restore to a separate staging target and check profile and identity mapping, invitations, enquiry and price history, review metadata and attachment bytes.
- [ ] After authorized migration, production-mode staging smoke covers login and recovery, no dev sign-in, directory/search/detail/blog, buyer/seller/agency boundaries, approved listing closure, availability, sitemap/canonical behavior, security headers and alert delivery. Check health from the approved monitoring surface. Record owner, version, and rollback trigger for each failing gate.

## Public launch

- [ ] Release owner separately approves launch using a verified staging report. Clear or explicitly risk-accept applicable advisories and validate authentication, privacy, accessibility, monitoring, backup readiness and moderation procedures.
- [ ] Operations and support verify the intended real delivery channels only on approved recipients. Verify Google OAuth separately if advertised. Check real signup and reset email delivery, correct links and retention. Configure monitoring without credentials, tokens, report bodies or contacts in logs. Confirm launch support coverage.
- [ ] Confirm the intended environment's project identity and migrations, default provider, terms and privacy pages, no sample inventory, rate limit protections, approved admin access and incident contacts. Hold publication on any unexplained migration drift, role/privacy failure, broken signup/recovery or failed restore.

## Rollback and recovery

| Action | Owner | When to use it |
| --- | --- | --- |
| Redeploy the previously verified app revision | Release owner | Application regression with a compatible database. Verify the earlier binary still accepts the current schema first. |
| Return to the approved prior auth provider | Identity owner | Provider failure after an authorized cutover. Verify the same Plotss UUID and check revoked access again. |
| Recover the database and Storage from approved backups | Database and infrastructure owners | Persistent data loss or corruption, after stopping conflicting writes. Preserve evidence, restore into an isolated target, verify relation and file integrity, and get written approval before redirecting traffic. A provider flag cannot restore database state. |
