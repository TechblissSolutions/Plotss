# Database architecture

The controlled migration map is `supabase/fresh-migrations.json`. It orders both historical `0004` files and excludes the legacy admin bootstrap. Current source carries 48 mapped migrations in the historical Phase 4/6 rehearsal. No historical DDL is rewritten.

`profiles` and `account_capabilities` link internal accounts to permissions. `broker_profiles` and agency membership scope managed listings and leads. `properties` has moderated writes, current terms and a public read projection. Enquiries hold the observed price and actors at the appropriate step. Match requirements and evidence remain private. Public read paths are separated from staff/reviewer paths by views, RPC grants, RLS or explicit server-side ownership checks. Some elevated reads still rely on explicit checks in callers and need defensive review before changes.

Approved public photos and private property documents have separate access paths. Complaint evidence is available only through independent reviewer checks and readiness status. No editor asset is implicitly public. For schema work, replay twice on an owned disposable instance, rehearse upgrade and compare fingerprints. Test buyer, owner, two agencies, reviewer and revoked-user paths.

[Phase 6 replay and permissions](../../PLOTSS_PHASE_6_REPORT.md) · [Existing role boundary](../25-agent-architecture.md)
