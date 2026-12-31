# Local application continuation and migration recovery

The founder accepted the Phase 8 local checkpoint at 8e876e6. This continuation adds forward migrations and keeps the 48 historical migration files intact. The test projects are separate from earlier Phase 6, Phase 7A and Phase 8 reviews.

| Version | Change | Recovery approach |
| --- | --- | --- |
| 0048 | Account closure and seller disable transaction, scoped export, enrolled-admin assurance | Pause lifecycle writes, retain account records and use a reviewed forward correction. Keep the listing owner guard until concurrent writes have a replacement invariant. |
| 0049 | Private Studio project, actor, asset and payment-stage persistence | Disable Studio locally through its settings row and app guard. Preserve product tables, files, events and historical approvals. |
| 0050 | Versioned Studio mini-sites | Turn off the local workspace read/write route. Published revisions can be rolled back within Studio. All stored versions remain. |
| 0051 | Simulated billing | Stop new sandbox events and preserve the ledger for reconciliation. Use credit/refund events for financial corrections. |
| 0052 | Agency CRM pipeline and activity | Disable the CRM workspace surface and pause new changes. Existing Marketplace enquiry assignment and visit records remain authoritative. |
| 0053 | Leased outbox and operational inbox | Stop the local worker and keep queued jobs. Resume reclamation after lease expiry. Delivered in-app notifications remain linked to their original outbox IDs. |
| 0054 / 0056 | Sponsored campaign sandbox and viewer-scoped cap correction | Set the local sponsorship switch off and retain approvals and budget counters. The organic search query has no sponsorship dependency. |
| 0055 | Supabase session exclusion on account blocking | Preserve stored session exclusions when repairing or rolling back application code. Any policy reversal requires a replacement that preserves the exclusion of blocked sessions. |
| 0057 | Account-owned session inventory and revocation | Keep stored denials available to the app and authorization layer. Provider-wide revocation remains a separate operation. |
| 0058 / 0060 / 0062 | Studio draft preview grants, publication and consent-based local enquiries | Withdraw published routes or revoke preview grants. Keep revisions, events and private files. Migrations 0060 and 0062 correct the observed SQL argument collisions. |
| 0059 | CRM stage and assignee filters | Retain actor-and-agency preferences while disabling the local pipeline surface. |
| 0061 | Catalogue radius, polygon and viewport projections | Maintain the existing search signature and retain the catalogue query. Disable entry to the guarded area selection UI while investigating a regression. |
| 0063 | Normalized agency seats and per-provider-session workspace context | Preserve stable identifiers and normalized seats. Switch the current Supabase session to Personal if it loses its last membership. |
| 0064 | Recipient channel preferences and existing outbox validation | Stop the owned worker and preserve pending and terminal records. Test sinks remain local. |
| 0065 | Listing-owner consent and scoped sponsorship totals | Withdraw owner consent or turn off the sandbox switch. Preserve campaign records, organic results and aggregated spend. |

The initial 0048–0049 upgrade retained a synthetic seller profile and draft from the 48-version baseline. CRM migration 0052 initially failed at a PL/pgSQL CASE expression and had no applied history entry. It was corrected before application. The first advertising caps test caught a SQL argument collision after 0054 had been applied locally. The correction is a separate migration, 0056.

The app's first actual TOTP enrollment returned local Auth 422 with TOTP enrollment disabled. The fresh rehearsal enables only TOTP enrollment and verification. Hosted provider settings remain external. [Local CLI MFA settings](https://supabase.com/docs/guides/local-development/cli/config#authmfatotpenroll_enabled)

The runner on 55831 uses the forward-upgrade lineage; its browser origin is 43245. The separately owned fresh runner uses 55731 and app port 43246. The browser process pointed at the SHA-recorded snapshot and reused a previously verified clean installation with a matching package-lock digest. Names of files, storage keys and actor IDs in the tests are synthetic. Nothing in these settings requires hosted credentials.

For the 57-migration complaint recovery drill, the upgraded project exported the scoped backup and an independent restore checkout used both continuation and Phase 8 restore flags. The first port choice failed the existing issuer allowlist. The retry used the already allowlisted 55631 group. Exact database rows and 57 private file bytes matched, and the restore instance stopped with its volume retained. The separate 55731 TOTP stack remained available. [Verification](continuation-evidence.md)
