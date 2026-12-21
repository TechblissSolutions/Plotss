# PLOTSS fresh Supabase rebuild

This document records the pre-Phase 0A audit. The [local Supabase guide](../supabase/README.md) contains the current fresh-install commands and existing-install limitations.

18 December 2026 · Source snapshot `22836e7`

## Sahi target

Is workspace ka PLOTSS app **Next.js 16 + Supabase** hai. Next.js server actions business logic chalate hain. Supabase **Postgres, Auth aur Storage** deta hai. Workspace mein Lovable-inspired design resources hain. Running Next.js app ka backend client directly Supabase URL aur project keys use karta hai. Lovable connection ki current state is workspace se confirm nahi hui.

Yeh handoff **same Next.js app ke saath apne Supabase account mein ek fresh project** banane ke liye hai. Policies, storage aur database shape ka source repo hai. Existing accounts aur listings preserve karne ho to alag data migration plan chahiye. Feature journeys aur Playwright results ke liye [web app audit](../PLOTSS_WEB_APP_AUDIT.md) dekhein.

## Pehle resolve karein

| Priority | Finding | Fresh project ke liye kya prepare karna hai |
| --- | --- | --- |
| Blocker | `0009_capabilities.sql` removes the profile role guard. The self-update policy remains and both RLS and app admin checks still trust `profiles.role`. `src/app/auth/callback/route.ts` and `AuthModal.tsx` also carry legacy role writes. | Add a reviewed forward migration and update signup/onboarding together. Restrict privileged profile fields to trusted server writes, keep safe self-service fields editable, and assign seller/staff via capabilities. Verify an ordinary account cannot obtain admin privileges or change protected tenant or account-state fields. Keep signup private until this passes. Evidence `0001_init.sql:88,116–131`, `0009_capabilities.sql:101–107`, `0010_capabilities_rls_broker.sql:31–32`. |
| Blocker | Two SQL files use migration version `0004`. Supabase CLI tracks versions, so both files need unique migration IDs in the **fresh bootstrap**. The repo has no checked-in `supabase/config.toml` or `supabase/config.jsonc`. | Prepare one reviewed, versioned bootstrap or re-number a dedicated fresh-project migration chain with a mapping. Preserve the current migration history for existing installations. Apply to a disposable stack first. [Supabase migration history](https://supabase.com/docs/guides/deployment/database-migrations) |
| Blocker | Repo migrations define RLS but contain no explicit table grants for app Data API roles. Fresh Supabase settings can require opt-in grants. SQL Editor success alone cannot prove browser or service client access. | Add targeted grants for each client path. Grant only needed operations to `anon`, `authenticated` and `service_role`, plus required sequence/RPC privileges. Validate grants and RLS together. [Supabase Data API access](https://supabase.com/docs/guides/api/securing-your-api) |
| Feature blocker | Admin blog upload writes WebP objects to `media`, but no migration creates it. The three other buckets are defined in SQL. | Add a reviewed `media` bucket migration for public blog-image reads and admin server-side writes. If blog upload is deferred, keep it disabled for the first release. Evidence `src/app/admin/actions.ts:261–286`. |
| Auth regression | `0004_profile_phone_from_metadata.sql` reads signup phone metadata. The final signup trigger in `0009` uses only `new.phone`, while email signup supplies the phone through user metadata. The capability row defaults to buyer and can override legacy seller/broker roles. | Agree on phone normalization and whether the contact has been verified. Ensure account onboarding, capability writes and role/agency protection work under the final schema. Existing E2E seed only sets `profiles.role` and `broker_id`, so update the disposable fixtures to seed capabilities too. |
| Acceptance blocker | Public listings and enquiry eligibility differ, and a broker invite can change existing agency membership before acceptance. | Bring public listing availability and workspace access in line with the RLS/capability model. Test the negative cases before real buyer information is collected. Details are in the [audit findings](../PLOTSS_WEB_APP_AUDIT.md#6-prioritised-findings). |

README setup stops after `0002`. Running just those files can leave the app looking connected while capabilities, notifications, reports, onboarding and suspension are missing. `isDbReady()` only probes a few listing columns and caches the result for 30 seconds. It is a partial health check, not migration validation. Evidence `README.md`, `src/lib/db/listings.ts:121–138`, `src/app/admin/health/page.tsx`.

## Backend contract from source

Scoped search scanned **227 first-party source, SQL, test and workflow files**. This includes 51 page entry points across public, signed-in and admin route groups. Core auth, schema, role, storage and data-access files were reviewed in detail. No Supabase Edge Function source or deployment manifest for one was found.

| Area | Tables | What calls it |
| --- | --- | --- |
| Identity and agency | `profiles`, `account_capabilities`, `broker_profiles`, `broker_contacts` | Supabase Auth and signup trigger, `getSession()`, admin clients/users, broker dashboard and staff invitation. |
| Discovery and inventory | `cities`, `categories`, `properties`, `property_images`, `verification_documents`, `listing_contacts` | Public catalog, seller/broker submission and editing, moderation and verified detail. Current upload path stores photo URLs in `properties`. |
| Buyer and lead | `saved_listings`, `buyer_requirements`, `enquiries`, `notifications` | Saved and matched listings, contact unlock, visit request, seller/broker inbox and notification bell. The buyer dashboard still reads legacy requirement metadata while the action writes the table. |
| Content and settings | `site_settings`, `seo_pages`, `blog_posts`, `redirects` | CMS copy, theme, switches, SEO, blog and redirect proxy. |
| Ops and support | `rate_limit_hits`, `events`, `admin_audit_log`, `reports`, `report_notes`, `report_evidence` | Throttle, analytics, admin history and complaints. |
| SQL routines | `handle_new_user`, `is_admin`, `is_broker_staff_for`, `increment_views`, `transition_report_status`, `purge_old_events` | Signup, RLS, views, complaint workflow and analytics retention. `increment_views` and `transition_report_status` are called by the app. |

| Storage bucket | Access and constraint | Setup source |
| --- | --- | --- |
| `listing-photos` | Public read. Authenticated upload into own user folder. 5 MiB. JPEG, PNG, WebP. | `0002_listings_cms_seo.sql` |
| `listing-docs` | Private. Upload into own user folder. Owner/admin storage read. Admin verification issues a signed URL. 10 MiB. PDF, JPEG, PNG. | `0002_listings_cms_seo.sql`, `src/lib/db/admin.ts:428–430` |
| `complaint-evidence` | Private. SQL defines admin object reads and the app has an admin signed URL helper. 5 MiB. PDF, JPEG, PNG, WebP. | `0014_reports.sql`, `src/lib/db/reports.ts:281–284` |
| `media` | Blog image URLs are public. Current admin action processes uploads into WebP. | Required by `uploadBlogImage`. Bucket definition needs adding. |

## Migration order and setup

Use this as the **dependency order** for a reviewed fresh schema. Step 1 resolves the blockers above before a public cutover.

1. Prepare a fresh-project bootstrap from the source files below. Keep unique version IDs. Remove the environment-specific admin bootstrap from the fresh bundle. Provision the first admin explicitly in your own project after role protection is in place. Add the missing bucket and explicit grants as reviewed migrations.
2. Apply and rehearse on an empty disposable Supabase stack or a separate non-production project you own. Use a clean local Next.js environment pointed to that project. There was no local Supabase CLI, Postgres client or Docker command available for running the migrations in this audit.
3. Reproduce the same reviewed schema on the fresh project that will serve users. Create the initial admin and synthetic buyer/seller/broker fixtures after schema and Auth settings are complete. Check the actual app pages and direct access boundaries.
4. Point Next.js at the new project using the mapping below and redeploy/rebuild wherever the app is hosted. Only expose signup or change traffic after checks pass. Keep a copy of the previous deployment configuration for rollback.

| Source order | What it provides |
| --- | --- |
| `0001_init.sql` → `0002_listings_cms_seo.sql` → `0003_launch_cities_and_analytics.sql` | Core tables and Auth trigger. Listings, CMS/SEO, listing storage, views, analytics and three active launch cities. |
| `0004_multi_client.sql` → `0004_profile_phone_from_metadata.sql` | Agency tenancy and intermediate signup phone behaviour. These are the conflicting version IDs. |
| `0005_rate_limits.sql` → `0006_notifications.sql` → `0007_welcome_notification.sql` → `0008_blog_eeat_aeo.sql` | Rate limit rows, notifications, intermediate signup notification trigger, blog fields. |
| `0009_capabilities.sql` → `0010_capabilities_rls_broker.sql` | Capabilities, buyer requirements, final signup trigger, broker RLS helper. A **brand-new empty** database has no old profiles to backfill. For imported legacy profiles, plan the capability mapping after `0009` and before relying on `0010`. `supabase/scripts/backfill_capabilities.sql` fills missing rows only. |
| `0011_account_deletion.sql` → `0012_admin_audit_log.sql` → `0013_onboarded_at.sql` | App-level account deletion marker, admin activity log and onboarding completion. |
| `0014_reports.sql` → `0015_reports_transition_rpc.sql` → `0016_user_suspension.sql` | Reports, evidence bucket, atomic report transition and account suspension. |
| Reviewed forward migrations | Admin/tenant protection, explicit API grants and `media`, with tests for the chosen fresh schema. |

`supabase/scripts/preflight_capabilities.sql` references the capabilities table directly even when it may not exist. Use the existence check first on a legacy project. `scripts/seed-db.ts` inserts demo listings and upserts blog/SEO content. The essential category and city defaults are already in migrations. Use demo seeding only for a disposable test environment. Keep the first admin, project config and secrets outside committed seed data.

## Credentials, Auth and Lovable

| Variable the app actually reads | Value to use for fresh project | Scope |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project API URL from the same Supabase project as both keys | Browser + server. Use the API URL rather than a Postgres connection string. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | New project's publishable key | Browser + server. Takes precedence over `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Remove a stale or blank overriding value. |
| `SUPABASE_SERVICE_ROLE_KEY` | New project's server secret in the variable this checkout reads, after staging verification | Server only. Current source and seed script look up this exact variable. A variable named only `SUPABASE_SECRET_KEY` is ignored by this checkout. This name can be modernized in a coordinated code/config change. |
| `NEXT_PUBLIC_SITE_URL` | The canonical app origin for this deployment | Site metadata and SEO. Align the actual app origin with Auth settings. |

Supabase recommends modern publishable and secret keys. The installed SDK was checked with a **mock fetch** and synthetic key values. Its public data call and server admin call sent the expected `apikey` header. The check confirms SDK request construction only. Verify server Auth, storage and the raw redirect request in `src/proxy.ts` against the fresh project. For the raw request, prefer the Supabase client or send the publishable key in `apikey`. Reserve the bearer header for a user access token when one is required. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys) · [Modern key migration](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys)

**Current credential symptom.** Local format check found a hosted URL, a modern publishable key selected by app precedence, and legacy anon and service-role JWTs whose embedded project references match the configured URL. No values or project references were printed or included here. The modern public key's project binding, key revocation and remote permissions cannot be checked from its format. This audit did not authenticate to the old project, so the original failure cause remains unverified.

**Auth configuration.** Enable email/password if needed and test confirmation plus recovery from the actual app origin. The code sends signup/Google to `/auth/callback?next=/onboarding` and password recovery to `/auth/callback?next=/reset-password`. It also has `/auth/confirm` for implicit links. Set the new Supabase Site URL and allowed redirects for each real app environment. If Google is enabled, configure it in the new Supabase project and copy the project's Google-provider callback URI into Google Cloud. In-app notifications and external application notifications are separate from Supabase Auth emails. [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) · [Google sign-in setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

**Agar Lovable mein build karna hai.** Apna Supabase organization Lovable workspace se link karein. Fresh Lovable project create karte waqt **Databases → Supabase** se apna project choose karein. Existing Lovable project jisme backend abhi configured nahi hai, usme **Settings → General → External Supabase** option available ho sakta hai. Lovable-managed backend ke existing data aur Auth ko link karne se automatic migration nahi hoti. Is Next.js repo ko independently host karte waqt Supabase connection env variables se hota hai. Service key ko Lovable chat ya generated frontend mein paste karne ki zaroorat nahi hai. [Lovable external Supabase setup](https://docs.lovable.dev/integrations/supabase)

## Empty reset ya existing data preserve karein

- **Fresh start with new accounts.** Bring over the reviewed schema, reference cities/categories and approved content. Create new accounts and business membership normally. Old user sessions, saved listings, leads, notifications and files do not appear in an empty project.
- **Fresh infrastructure with existing users/data.** Inventory/export the old source while access exists. Preserve Auth user IDs referenced by `profiles` and downstream ownership records. Move storage objects separately and review old project URLs in listing photos, galleries and blog content. Reconfigure Auth providers, redirect callbacks, SMTP and deployment keys in the new project. Reconcile row counts and sample links before traffic moves. For a Supabase-owned source use its supported backup/restore path. For Lovable-managed source, first check its export/permissions and confirm which user and file data can be moved. [Supabase restore to a new project](https://supabase.com/docs/guides/platform/clone-project) · [Lovable export guidance](https://docs.lovable.dev/integrations/supabase)
- **If an old key was exposed.** Rotate or revoke that key through the project owner and update dependent deployments. A new project does not revoke credentials on the old one. [Supabase key rotation](https://supabase.com/docs/guides/getting-started/api-keys#rotate-a-leaked-or-compromised-api-key)

## Before cutover

- Verify anonymous reads for cities and public listings. Verify private contact, verification documents and admin tables are protected. SQL Editor uses elevated access, so repeat in app/browser sessions.
- Verify a normal account cannot change role, broker membership, suspension or deletion markers. Separately test both authorised and unauthorised access across two synthetic agencies. Check suspended agency listings disappear from public discovery and enquiry entry points.
- Verify signup writes one profile and one capability row, and that seller onboarding reaches the seller dashboard with the intended capability. Test signup confirmation, sign-in, reset password and admin bootstrap.
- Verify photo and doc uploads, signed document viewing, listing submit → approve → search, shortlist refresh, enquiry → inbox, and report → admin resolution. Check the blog image upload when enabled.
- Reuse the repo's Playwright flows with synthetic accounts on the dedicated test project after updating the legacy role fixtures. Keep production environment variables out of that test setup. Earlier demo Playwright runs prove UI behaviour and identify duplicate enquiries, but they do not validate the new schema or RLS.
- Turn on external alerts only after test-recipient delivery is verified. Clear stale deployment variables and rebuild when `NEXT_PUBLIC_*` values change.

**Work in this pass.** Repo inventory, migration review, credential-format check and mock SDK test completed. New project provisioning, live connection, SQL replay and RLS acceptance are pending in the new environment. No database or deployment changes were performed. This handoff adds documentation only.
