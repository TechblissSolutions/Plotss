# Plotss frontend integration guide

Use Next.js App Router as the integration host and move approved presentation into existing component boundaries. Lovable handles design separately. Production design integration is pending. Prototype logic is not an authorization source. [Route inventory](plotss-execution/architecture-inventory.json)

## Routes and data

Use the [dashboard matrix](architecture/PLOTSS_DASHBOARD_INTEGRATION_MATRIX.md) and [component reuse policy](plotss-execution/COMPONENT_REUSE_POLICY.md) during visual integration.

| Surface | Existing route and entry | Contract |
| --- | --- | --- |
| Discovery | `/`, `/search`, `/city/[slug]`, `/category/[slug]` | Server loader passes `SiteData` from `src/ui/data/DataProvider.tsx`. Preserve integer inventory counts, independent optional editorial, ordered 24-row search, approximate coordinates and legacy redirects. |
| Listing and comparison | `/listing/[slug]`, comparison tray in the search flows | Public `Listing`, subtype, separate reported/verified facts, asking basis, billing period and evidence state. Quote and match observations may expire. |
| Smart Match | `/match`, `src/app/(site)/match/actions.ts` | `MatchQuery`, match groups, observations, cursors and saved revisions in `src/lib/matching.ts` and `src/lib/db/matching.ts`. Requirements stay out of URLs. |
| Onboarding and account | `/login`, `/auth/callback`, `/auth/account`, `/onboarding` | Trusted session and profile capabilities come from `getSession`; display onboarding, suspended/deleted and unlinked states. Sign-in and recovery remain provider-owned. |
| Buyer dashboard | `/dashboard/buyer`, `buyerData` | Saved listings, enquiries and visits, current availability/reconfirmation, requirements and unlock limits. Display original and revised terms separately. |
| Seller / broker | `/dashboard/seller`, `/dashboard/broker`, `/dashboard/invitations`, `/dashboard/edit/[id]`, `/post-listing` | `sellerData`, `brokerData`, `getAgencyWorkspace`, inventory/lead views, ownership and current membership, listing revisions and clarification. |
| Admin | `/admin` and its review, reports, settings, users, clients, theme and editorial pages | Reviewer capability and per-record authorization precede attachment access. Leave private evidence out of public components. |

## Roles, actions and state

- Buyer, seller, agency owner/staff and admin capabilities come from server-side `src/lib/session.ts`. A staff member can have an assigned-only seat. Do not expose seller, organization or admin controls based solely on browser profile fields. Capability flags help decide which UI to display and back-end authorization still runs on each action.
- Filters use `normalizeSearch` from `src/lib/search-query.ts`. Match uses `readPropertyMatches` and `writeMatchRequirement` with explicit changes. Listing posting uses existing `submitListingAction` payload, file references and upload ID. The edit path protects instance ownership and keeps moderated revisions.
- `submitEnquiryAction` expects an `EnquiryInput` and returns `EnquiryResult`. Authoritative property, seller eligibility and terms are checked server-side. Pass the planned visit details, consent and retry key as existing components do. Keep consent unchecked by default. `changeVisit` takes `FormData` and expected versions. The agency actions use `FormData` with assignment/revision bound to the current staff permissions.
- Reuse `WarehouseFields`, `IndustrialLandFields`, `VisitRequestForm` and existing pure contracts. Preserve units in props. A display component receives serializable public/scoped DTOs and handlers, never a database client or cookie. Type new dashboard DTOs at their service boundary and pass presentation subsets where needed.
- Keep distinct states for pending loads, unauthenticated, forbidden, malformed, empty, unavailable, stale quote and retry. Inventory error may offer retry. Optional editorial can be absent. Redact private actions and do not feed drafts, storage URLs or contact data into telemetry or browser logs.

## Migration sequence

1. Map Lovable component states to existing routes, approved CMS tokens and localization keys. Review third-party assets, typography, keyboard and responsive behavior. Do not import an external app shell, backend, auth or Supabase configuration.
2. Replace a visual unit behind its current route. Use current types and actions, and add bounded adapters only when existing DTOs cannot express the UI states.
3. Compare prior behavior for navigation, search, signed-out and authorized workspaces, failed actions, consent, private files and rollback on the guarded candidate. Keep unapproved and international/disallowed fixtures out of public navigation, indexing and feeds.
4. Verify desktop and mobile in the protected target only when separately authorized. Preserve the old artifact and rollout controls for rollback.
