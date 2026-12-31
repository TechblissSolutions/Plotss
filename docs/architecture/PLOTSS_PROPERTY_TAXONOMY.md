# Property taxonomy

Current marketplace categories and URLs are defined in `src/ui/data/taxonomy.ts`. `src/lib/warehouse.ts` distinguishes warehouse rental and lease, and `src/lib/industrial-land.ts` implements land-specific measures, costs and evidence states. `src/lib/search-query.ts` limits subtype-specific filters while `marketplace_search` owns visibility and pagination.

For new contracts, use a subtype ID plus its family, allowed transactions, fields and comparable units. Keep known zero, missing and inapplicable distinct. Retain older persisted India category names and URLs. Office, apartment, villa, retail and agricultural phases require their own validation, matching and publication checks. Studio typologies remain independent of Marketplace moderation and public eligibility.
