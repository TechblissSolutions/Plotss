# Extending Plotss categories after Phase 7A

Phase 7A inherits the canonical `Warehousing` and `Industrial` category queries, the `city` label and `sale`, `rent`, `lease` deal keys. The real query normalizer lives in `src/lib/search-query.ts` and goes through the marketplace read in `src/lib/db/marketplace-search.ts`. The application uses distinct taxonomy and listing types in `src/ui/data/taxonomy.ts` and `src/ui/types.ts`. Publishing and eligibility are still application and database decisions. Existing legacy commercial and residential routes remain available under their original application semantics. The preview rejects those categories with HTTP 400 and generates only the two supported category choices. It has no sitemap.

| Family | Capability examples | Status |
| --- | --- | --- |
| Warehouse | Usable area, dock count and cost basis. Ask for any missing measurement before a visit. | Active in the prototype. |
| Industrial land | Plot area, approach width, frontage and tenure. Ask to reconfirm current site access and evidence. | Active in the prototype. |
| Office | Carpet area in the requested unit and fit-out. Dock count and warehouse access filters are inapplicable. | Private adapter fixture. |
| Apartment | Bedrooms and furnishing. Warehouse docks and industrial asking rates are inapplicable. | Private adapter fixture. |
| Unknown | No applicable fields. | Fails closed. |

Adding a private fixture to `catalogue.mjs` requires a capability entry and a test. The hero options derive from public capabilities. `selectFields` retains defined shared fields, strips subtype-incompatible values and preserves a known zero. `compatibleValue` returns unavailable for a missing or incompatible measurement. The preview preserves fixture area units in comparison instead of ranking unlike figures.

Keep a future locale/region definition separate from the category definition. Currency and billing period belong to the asking terms, and area unit belongs to the measurement. North India, Dubai and US versions may have different legal and locale rules and should format values without mutating their measurement basis. Dubai is the first planned expansion, then the USA and India. Studio can present properties in any category. A Studio publication conveys no marketplace eligibility, identity privileges or verification.

## Phase 7B ordering

1. Hero and search, then supported categories and availability-aware inventory. For a sparse market, retain working search and a useful no-results state.
2. Access teaser linked to the opt-in inspection, then Smart Match and location discovery. Pass preferences only after explicit consent. Keep signed-in access and dashboards tied to the existing provider and roles.
3. Evidence and verification, then Studio, professionals, insights, FAQ and contact. Show only evidence and professionals the application may legitimately publish. Keep Studio marketing enquiries outside marketplace publication.

## Enablement checklist

- Confirm the subtype and region in the schema, catalogue, validation rules and documented role matrix before any public link is generated.
- Verify RLS, functions, Storage rules, evidence visibility, ownership and moderation on a guarded local replay. Unknown subtype and unauthorized publication must fail server-side.
- Cover units, taxes, asking basis, billing period, price history, verified availability and stale evidence in search and comparison tests.
- Approve feed and sitemap rules, redirects, canonical IDs and indexability. Review existing office/residential URLs without deleting legacy data.
- Add matching fields, reason codes, required/preferred distinctions and consent flow. Prove compatible fields persist and inapplicable ones clear on type switch.
- Test permission and migration rollback before enabling a new type. Revoke public visibility and keep existing links and history available as appropriate.
