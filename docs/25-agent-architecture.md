# 25. Agent Architecture Context

## Bay 04 private design candidate

The Phase 7 visual integration is enabled with `PLOTSS_PHASE7_BAY04=1` on the existing owned continuation runtime. The existing app routes retain their data, identity and write contracts. The homepage keeps its native search and server-rendered action links. The optional camera controller runs in a client component. The archived tour and its two runtime files are served byte for byte with matching MIME types by an allowlisted loopback route. Production uses the regular application when this local gate is absent. The technical inspection and its 6R release control are separate from the Bay 04 opening.

The Phase 1 visual review checks Vercel's Preview environment and target, the dedicated project ID and name, the approved platform origin and the request host. It requires an explicit no-database setting and rejects database and identity credentials. The review can display the V2 marketplace and seven illustrative workspaces without granting an account session. Its HTTP boundary permits read-only presentation routes and excludes indexing. Local Studio, continuation and experimental WebGL retain their owned-loopback gates. The protected hosting and future functional-review requirements are documented in the [Phase 1 visual review runbook](plotss-execution/PHASE1_VISUAL_REVIEW.md).

## Supabase session controls

The root layout mounts the Clerk provider only in the guarded Clerk development mode. Shared account components read a separate browser session context, which retains its null default on Supabase routes without importing the Clerk SDK.

Account security lists recent Supabase sessions for the authenticated provider subject after the applicable authenticator step-up. PostgreSQL resolves the stable Plotss account, returns a session identifier and start time, and marks the JWT-matched device. Ending a session adds its ID to the existing Plotss denial table. The current device also calls Supabase local sign-out. Another device loses Plotss authorization on its next protected request. Provider-level termination of other devices remains outside this control.

### Local agency context

The primary agency seat stays in `account_capabilities` for existing administrative tools. Separately accepted staff seats use `plotss_agency.additional_seats`. The private `seats` projection resolves both, with independent team status and inventory permissions. The selector verifies the Supabase session as well as the stable Plotss account UUID. Each owned local Supabase session can select one authorized seat or personal context. The default is the existing primary grant. Revocation invalidates a selected seat and the affected requests fall back to personal context. Organization IDs from Clerk do not grant Plotss memberships.

Agency membership, inventory, enquiry and private document reads use the current request context. Assignment and notification checks validate the relevant recipient's membership separately from that recipient's current tab. The switch action refreshes affected page data and writes a non-authoritative browser marker to reload stale workspace pages on focus or browser history navigation. Team ownership changes still use the primary-seat administrative workflow.

### Local Studio, CRM and discovery wiring

Versioned Studio site previews use the existing project ACL, an account-specific 30-minute preview grant and the exact current draft. Local publication projects approved text and only the currently approved, referenced asset. The application does not expose Storage keys or client metrics through publication. CRM preferences are scoped to the current Plotss account and agency. CRM writes continue to recheck both pipeline and assignment versions.

Catalogue polygon and radius filters use the existing eligible Marketplace relation and fit before pagination. The guarded geometry projection coarsens all exposed coordinates. Legacy search calls the same relation with its existing location precision. City transaction landing pages consume the bounded approved catalogue and use the existing SEO controls.

## Phase 8 boundaries and local verification

Phase 8 keeps Next.js page and action entry points and current Supabase authorization. Pure regional, taxonomy and rollout contracts live in `src/modules/catalogue` and have isolated review consumers. Studio, media and business-domain contracts use their own modules, with hosting and presentation gated separately. Studio capability never grants marketplace listing or review access.

The optional guarded Phase 8 mode uses its own marker and local API 55931 and app 43243. Existing review origins stay outside that scope. The Studio SQL contract evaluates real RLS and transaction semantics inside a rollback-only fixture, separate from the shipping migration history. [Architecture audit](PLOTSS_GLOBAL_ARCHITECTURE.md) · [Execution state](plotss-execution/STATE.json)

## Phase 5C enquiry continuation

The guest listing draft stays in the open page until password authentication succeeds. The server can keep the exact note, question choices and visit window for the verified Supabase session in bounded process memory for ten minutes. The tab stores a public listing slug and, when available, an opaque one-use handle. Returning buyers reload the same listing with the sign-in form covering the old document until the new session mounts. First-time buyers can return through the search page after onboarding. Return and discard operations require the original buyer and session, and draft retrieval rechecks the approved listing. Terms and recipient come from the current listing flow. Contact consent starts unchecked. With a failed hold, worker change or restart, the public pointer leads to an editable form with a re-entry notice. Redirect-based authentication explains that the draft needs re-entry before the buyer leaves the page.

The listing document review route rechecks the reviewer and current document authorization on every download. It returns private attachment bytes with `no-store`. Previously issued Storage URLs remain usable until expiry or object removal. The separate complaint evidence route continues to serve ready attachments through the reviewer's scoped client.

## Phase 4 listing drafts

The validated seller preview can save an offer through the existing authenticated upload and atomic listing writer. An unsubmitted seller draft stays out of marketplace discovery and the review queue. The database rejects a status change that leaves the seller draft marker on a public revision. Submitting through the authorized listing writer clears that marker as the offer moves to pending. The existing file references, actor checks and attempt recovery still apply. A Phase 4 disposable source snapshot adds migration 0047 and keeps the Phase 3 issuer allowlist unchanged.

## Phase 3 public discovery boundary

The homepage passes at most three approved preview listings to its page provider. Existing marketplace eligibility defines those rows. Exact inventory counts are read separately through bounded GET requests using city and category reference IDs. A failed count omits that number. A failed preview read shows a temporary-unavailability message. The regional count section is bounded to eight cities, and the search form receives the configured active location reference list. Home does not request another catalogue on the client. Search retains its independent 24-row pages, full-scope totals and approximate map query.

The editorial preview is a home-only read. An editorial failure omits that preview and leaves the marketplace shell, inventory and search available. The editorial routes still report their own read failures.

The public, matching and account layouts use the existing theme and provider boundaries. The separate Phase 3 verification project reuses the fixed local issuer port only while Phase 2 is stopped. Its workdir, Docker project, container IDs and app configuration are separately guarded. The Phase 3 database runs the same 47 migrations.

## Phase 2 property matching boundary

The matching workspace keeps named requirements in an account-scoped table with revision checks. The existing generic requirement row retains its original advertised area and base asking budget. A buyer previews any translated requirement before saving it as a separate named entry.

PostgreSQL evaluates the eligible catalogue before dividing it into groups and 24-item pages. Results, selected-property comparisons and viewport counts use the same reason contract and observation time per request. A guest preview sends an unsaved requirement in a server action. Saved requests, results and comparison criteria use session-scoped reads and stay out of share URLs and the home catalogue. Missing facts can populate the existing editable enquiry draft, with current terms and explicit consent checked by the existing enquiry writer.

## Phase 1C availability and evidence boundary

Warehouse rental and lease offers and explicitly opted-in industrial plots have independent availability, evidence and visit records. A seller or agency statement stores the current offer revision, source and time. PostgreSQL determines freshness using elapsed 24-hour days and an admin-managed default of seven days. Search and map apply this predicate before pagination. These public reads re-evaluate on each request.

Buyers request an update through their existing enquiry, consent and assignment. Availability, lead reassignment, quote acceptance, evidence decisions and appointment mutations use the established transaction lock for their competing writes. An explicit visit update is required after a pause. The original asking terms remain in enquiry history.

An area decision identifies the original value and unit, exact private Storage object version, reviewer and time. Replacing or detaching the evidence or editing the area invalidates the public match while preserving the decision record. Session-scoped RPCs authorize attachment changes and each new review download. Public list and map projections exclude documents, actors, reviewer notes and exact coordinates. The home catalogue carries its existing public card data.

## Phase 1B industrial parcel boundary

The industrial category supports an explicitly declared plot subtype. The guarded land writer computes the canonical base ask from the original offered area and rate and uses the existing atomic seller and agency writer. Public cards contain the subtype marker, advertised area, base asking terms and approximate coordinates. Bounded detail and comparison reads project the current quote and document statuses. Enquiries retain only the relevant public land quote fields. The explicit availability actor and private document references stay in authorized workflows.

## Phase 1A warehouse boundary

Warehousing rent and lease specifications use the existing moderated listing writer and retain the lister's measurement units. Detailed facts and reported availability are projected for selected public listings, with the base asking terms from the same revision. Buyer enquiries retain the asking terms observed at submission. The availability actor and exact warehouse pin stay in authorized workflows.

Search matches the eligible catalogue in PostgreSQL before returning a page of 24 public cards. The map uses the same filters and queries bounded viewport groups independently of the current page. A minimum usable-area filter excludes listings where that measurement is unknown. Existing saved requirements continue to mean advertised area and base asking budget.

## Phase 0D marketplace boundary

The marketplace availability predicate drives public listings, contact reveal, enquiry submission and visit confirmation. Public inventory is read for each server request. Site reference data has its own cache. Ordinary buyer and recipient operations use session-scoped RPCs. Postgres serializes visit updates, inventory closure and agency reassignment under the existing agency transaction lock. Buyer-visible visit events and in-app notices commit with the state change. Asking terms are captured from the authoritative listing row. Listing create and edit commit inventory, contact and private document references in one transaction after the application verifies the session.

## Phase 0C agency boundary

`account_capabilities` keeps one agency seat per account and stores team role, lifecycle and explicit inventory permission separately from personal seller and buyer permissions. Invitations and immutable team history live in a private schema. Owners manage their active agency through user-scoped RPCs. Enquiry RLS and inbox projection enforce assigned-only access for staff. Ownership recovery for ambiguous legacy data requires an explicit platform admin action.

## Local Phase 0B.2 identity boundary

The Supabase provider is the default. The guarded Phase 0B.2 launcher enables Clerk explicitly in development, verifies the development instance and configures the local Supabase native trust entry. Clerk sessions are passed through the SDK `accessToken` callback. PostgreSQL resolves the verified issuer and subject to a private Plotss account UUID. Flat product permissions and agency membership continue to come from the Plotss profile and capabilities tables. A new Clerk account starts as a buyer, and a legacy link requires proof of both live identities. The separate Phase 0A disposable stack retains its original schema.

## Phase 0A database boundary

Supabase Auth continues to issue sessions. `profiles.id` is the stable internal UUID. Active agency access comes from `account_capabilities` and an active broker business. Protected profile columns and capability writes are managed on the server. The public listing read model, unlock and enquiry paths require live inventory and an active agency when attributed. A configured database failure surfaces as an error. See the fresh-install instructions under `supabase/` for the separate local migration history.

**Audience: AI coding agents.** Read before any architectural decision. Expands on [06 System architecture](06-system-architecture.md) with the parts that matter most for correct, safe changes.

## Stack

| Layer | Technology | Role |
|---|---|---|
| Framework | Next.js 16 (App Router) + TypeScript, strict mode | Server/client boundary, routing, server actions |
| Styling | Tailwind CSS v4 (`@theme inline`) | All visual tokens come from `src/app/globals.css`, driven by `src/lib/theme/*` (admin-editable) |
| Database + Auth | Supabase (Postgres + Row Level Security + Supabase Auth + Storage) | Single source of truth; RLS is the real authorization boundary, not just app code |
| AI | xAI Grok (not Claude/OpenAI) via `XAI_API_KEY`/`XAI_MODEL` | Listing-description assist, natural-language search parsing, risk screening |
| Unit tests | Vitest | `tests/*.test.tsx`, pure-function and rendering-safety checks |
| E2E tests | Playwright | `e2e/*.spec.ts` — two tiers, demo (no secrets) and live (real Supabase), see `e2e/README.md` |

Supabase Auth is the default provider. The approved local Clerk integration uses the same Plotss account and role checks when explicitly enabled.

## System boundaries

- `src/app/` — routes. `(site)` = public marketplace, `(app)` = signed-in dashboards, `admin/` = super-admin panel, `api/` = the few real HTTP endpoints (tracking, dev-login).
- `src/app/**/actions.ts` — Next.js server actions. This is where mutations happen. **Every one of these that uses the service-role client must replicate authorization exactly — see the Authorization rule below.**
- `src/lib/db/*` — read/query functions (`listings.ts`, `admin.ts`, `dashboards.ts`, `contacts.ts`, `cities.ts`, `blog.ts`). Business logic for shaping DB rows into UI-facing types lives here, not in components.
- `src/lib/supabase/{server,service,client}.ts` — three distinct Supabase clients: `server.ts` (cookie-bound, respects RLS, public reads), `service.ts` (service-role key, **bypasses RLS entirely** — server-only, never import from a client component), `client.ts` (browser, respects RLS, used by `AuthModal` and anything calling Supabase Auth directly from the browser).
- `src/ui/` — **two coexisting UI systems, see "Known architecture debt" below.**
- `supabase/migrations/*.sql` — numbered, additive, idempotent where practical. Never edit an already-applied migration; add a new one.
- `e2e/`, `tests/` — see [12 Testing & QA](12-testing-and-qa.md) and `e2e/README.md`.

## Storage model

- All metadata (listings, users, clients, enquiries, content, SEO, analytics) lives in Postgres via Supabase.
- Public listing photos use `listing-photos`. Private listing evidence uses `listing-docs`. Listing access is enforced through Storage policies, and the admin evidence review route checks current authorization before signing a review download.
- `complaint-evidence` is private. A signed-in reporter can attach one supported file through the server, which binds the staged upload to the specific report. The reviewer route authorizes the current session against database metadata and Storage on every download. The route streams an attachment with private, no-store headers. Anonymous reports can still submit text.
- No blob storage, no separate artifact layer — this is a simpler storage model than a canvas/spec-generation product; don't add one speculatively.

## Multi-tenant (multi-client) model

- A **client** = a row in `broker_profiles` (name, firm_name, `status: active|suspended`, `verified`). This table predates the multi-client feature (it used to model a single self-registered broker) and was deliberately extended rather than replaced with a new `clients` table — see the decision log in [29 Progress tracker](29-agent-progress-tracker.md).
- A client can have **multiple staff logins**: `profiles.broker_id` points a `role = 'broker'` user at their business.
- A listing belongs to a client via `properties.broker_id` (nullable — null means an individual FSBO seller, attributed only via `owner_id`).
- **RLS is the real boundary** (`supabase/migrations/0004_multi_client.sql`): `is_broker_staff_for(broker_id)` lets a business's staff manage only that business's properties/images/docs/enquiries. A suspended client's listings are hidden from `properties_public_read` automatically.
- The super admin role has platform moderation access under the existing policies. Phase 1C fact review and its download route also check direct ownership and agency conflicts.

### Authorization rule (non-negotiable)

Every server action that uses `createServiceClient()` to mutate an existing `properties` row must apply `canManageListing` or verify admin access. For an agency listing, current membership in that active agency is required even when the user originally posted the listing. For an independent listing, the owner can manage it. Admins retain platform-wide access.
This exact bug (checking only `owner_id`, never `broker_id`) was found and fixed three times in one pass (`dashboard/edit/[id]/page.tsx`, `edit-actions.ts`, `(app)/actions.ts`'s `markListingSold`) — see `e2e/README.md`'s "Known gaps" section. **Treat RLS as the spec for what app-level checks should allow; never let a hand-written check be narrower than the RLS policy, and never let it be wider.**

## Feature flags

`site_settings.features` (row `key = 'features'`, read via `getFeatures()`/written via `writeFeatures()`) is the **only** sanctioned way to toggle a feature publicly. Current flags: `collectDocuments`, `aiScreening`, `humanReview`, `brokers`, `tracking`, `consentBanner`, `unlockLimitPerDay`. When adding the notification system (see [29 Progress tracker](29-agent-progress-tracker.md)), extend this same object (e.g. `notifyEmail`, `notifyWhatsapp`, `notifyInApp`) and expose the toggles on `/admin/settings` — do not invent a second flags mechanism.

## Known architecture debt

1. **Two parallel UI/data systems for the public-facing buyer experience.**
   - **Old**: `src/ui/screens/*` (`HomeScreen`, `SearchScreen`, `PropertyDetailScreen`) + `src/ui/AppProvider.tsx`, driven by client-side React state and `localStorage` for saved listings (`AppShell.toggleSave`). Used by `/`, `/search`, `/listing/[slug]` via `src/ui/routes.tsx`.
   - **New**: `src/app/(app)/dashboard/*` + `src/ui/dashboards/*`, plain server components reading real DB state (`buyerData()`, `sellerData()`, `brokerData()` in `lib/db/dashboards.ts`). No localStorage involved.
   - Public layout supplies reference data. Home and search request current marketplace inventory and broker profiles load agency-specific stock. Listing pages fetch their own record and up to three current related listings. None of these inventory reads requires a shared inventory cache.
   - These two don't talk to each other: saving a listing on `/listing/[slug]` (old system) does not reliably appear in `/dashboard/buyer`'s "Saved listings" (new system) in demo mode, and only syncs in live mode because `setSaved()` happens to write to the same `saved_listings` table the dashboard reads — see the finding in `e2e/buyer-dashboard.spec.ts`.
   - **Decision (recorded here per user instruction 2026-09-xx): unify onto the new (server-rendered, DB-backed) pattern.** This is a planned migration, not yet started — track it in [29 Progress tracker](29-agent-progress-tracker.md) before beginning. Until it's unified, do not add new localStorage-dependent features to the old screens.
2. **Single hosted Supabase project.** Phase 0A database tests target the separately generated disposable Docker project. The wrapper verifies both API and database container identity before starting browser tests. Hosted upgrade rehearsal still needs a separate staging environment.
3. **No notification system yet.** Nothing in the codebase sends email/SMS/WhatsApp or writes in-app notification rows. This is required for the listing-approval flow (see [24 Project overview](24-agent-project-overview.md)) and is planned, not built — see [29 Progress tracker](29-agent-progress-tracker.md).

## Invariants

1. Request handlers / server actions do not do long-running work; AI calls (`src/lib/ai/*`) are fire-and-forget best-effort (e.g. `screenAndStore` failures never block a submission).
2. RLS is the authorization source of truth; app-level checks mirror it exactly (see Authorization rule above).
3. `createServiceClient()` is server-only — never imported into a `"use client"` file.
4. Feature toggles live only in `site_settings.features`.
5. Client components (`"use client"`) are used only where browser interactivity, hooks, or Supabase Auth-from-the-browser is actually required; dashboards and admin pages default to server components.
6. A listing's `broker_id` (client attribution) and `owner_id` (who posted it) are independent — code must not assume one implies the other.
7. Migrations are additive and numbered; never edit one already applied to a real database.
## Durable local workspace continuation

The existing Next.js App Router and Supabase clients host account lifecycle and the guarded Studio, CRM and advertising workspaces. PostgreSQL keeps Studio and CRM records in separate private schemas. Actor-scoped RPCs reuse the Plotss account UUID. Studio project roles do not participate in Marketplace role or publication decisions. CRM reads and updates reuse the existing agency access and enquiry assignment versions. The local worker leases queued rows before its transactional in-app or test-sink delivery. The workspace endpoints are gated to owned local projects pending the founder's visual and release decisions.

The account lifecycle checks and updates run in a single transaction. Supabase session exclusions are scoped to blocked accounts and do not change their provider link or stable Plotss UUID. The admin gate consumes the same database authorization predicate as protected RPCs. [Dashboard contracts](architecture/PLOTSS_DASHBOARD_INTEGRATION_MATRIX.md)

## Phase 1 V2 homepage and protected review

The V2 homepage is a native App Router page. It uses the existing public layout, marketplace projections, search, comparison, and CMS services. The Bay 04 homepage uses responsive film frames produced from the approved warehouse scene. The interactive renderer is opt-in at `/review/warehouse`, behind the existing protected visual review guard.

The visual review uses the exact approved Vercel Preview project and deployment origin without database credentials. Runtime fixtures are scoped to the visual review. The production V2 switch requires the canonical Plotss origin, original Supabase host, and Supabase authentication configuration. Database compatibility and the production release decision are separate release checks.
