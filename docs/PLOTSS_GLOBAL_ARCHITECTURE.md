# Plotss global architecture decision

## Scope and evidence

Read-only runtime audit at `16b464a`. The inventory scanned 256 TypeScript/JavaScript source files, 55 pages, 9 route handlers, 24 modules declaring `use server`, 77 client entries, 48 migration files, 19 unit test files and 21 browser specs. The four pre-existing tracked changes are outside application runtime. The earlier Phase 7A design is review evidence. Phase 7A–7E execution is **DEFERRED — EXTERNAL DESIGN IN PROGRESS**. [Inventory](plotss-execution/architecture-inventory.json) · [Phase 6 verification](../PLOTSS_PHASE_6_REPORT.md) · [Production security assessment](PLOTSS-PRODUCTION-SECURITY.md)

## Observed and target data flows

```mermaid
flowchart LR
  Visitor --> App[Next App Router]
  App --> Query[Server read models]
  App --> Actions[Server actions and routes]
  Actions --> Session[Verified Plotss session and capabilities]
  Session --> Provider[Supabase Auth or scoped Clerk]
  Query --> Public[Approved public Postgres projections]
  Actions --> RPC[Actor-scoped RPCs and RLS]
  RPC --> Private[Private Storage and tenant data]
```

Keep `src/app` routing and framework composition. Keep visual surfaces under `src/ui` and `src/components`. Isolate provider and privileged clients under the established `src/lib` boundary. The later Studio continuation stores separate projects, members and private assets using the verified Plotss account UUID. Those relationships grant permissions only within a Studio project. The scoped local CRM and outbox extend the existing agency enquiry model. [Continuation report](plotss-execution/reports/PHASE_10B.md)

| Region | Today | Initial configuration target | Activation constraint |
| --- | --- | --- | --- |
| India | Existing Delhi NCR listings, INR/IST and legacy URLs | India catalogue defaults with separate locale, asking terms, measurement and geography | Preserve existing rows and URLs. Introduce new capabilities through a separate reviewed gate. |
| UAE | First commercial target | AED, en-AE/ar-AE, Asia/Dubai, square metres or square feet by fact, Arabic RTL readiness | Studio pilot drafts and synthetic fixtures only. Verify local contracts, moderation and regional availability before public Marketplace. |
| USA | Second commercial target | USD, en-US, representative time zone for preview and unit per fact | Region does not imply one nationwide time zone or active inventory. |

## Priorities and rollback

1. Preserve the sealed production and migration history. Reconcile local evidence. Keep the unexplained 44564995 incident and realistic renderer timing gate open.
2. Remove duplicate homepage reference assembly and collapse concurrent, identical catalogue readiness reads. Protect fresh inventory and optional editorial failure semantics. Roll back the small server-only changes independently of any schema.
3. Put region presentation values and subtype capabilities in a typed isolated catalogue module. Keep authorization, publication eligibility and public projection inside their respective server and SQL boundaries. Use a versioned rollout decision and explicit off states before enabling any fixtures.
4. Give Studio, media, CRM and billing their own boundary only once each workflow exists. Reuse current RPCs and add forward migrations with tenant and rollback rehearsals when needed. Keep client visuals deferred and maintain server contracts independently.

No route move, international live traffic, account remap or migration edit is needed for these steps. [Code audit](architecture/PLOTSS_CODEBASE_AUDIT.md) · [Module boundaries](architecture/PLOTSS_MODULE_BOUNDARIES.md) · [Frontend handoff](PLOTSS_FRONTEND_INTEGRATION_GUIDE.md)
