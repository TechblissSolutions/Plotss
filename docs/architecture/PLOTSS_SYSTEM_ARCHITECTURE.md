# System architecture

The running application is a Next.js 16.5.2 modular monolith with React server and client components, typed TypeScript helpers, Supabase Postgres through PostgREST, private and public Storage buckets and a separately scoped Clerk runtime. Server actions and API routes validate at their own request boundaries. The public marketplace uses current approved views and bounded search RPCs. The seller, buyer and agency dashboards authorize on each request. The admin surface wraps settings, content, theme, verification, evidence and role management. Checkout, Studio tenancy and international Marketplace are not established runtime systems.

[Observed flow and migration stages](../PLOTSS_GLOBAL_ARCHITECTURE.md) · [Module decision](PLOTSS_MODULE_BOUNDARIES.md)
