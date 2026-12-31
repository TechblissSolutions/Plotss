# Phase 15 | Maps and regional geometry

**Local geometry and privacy contracts verified. Production polygon integration pending.** Moving existing fallback coordinates into the pure geometry module separates the map client from reusable location logic. The private synthetic adapter verifies configured radius and non-wrapping polygon, includes boundaries, excludes missing locations and reports separate catalogue, located and viewport counts. Its payload selects only public approximate points even if a private value exists. Existing map/list data and approved rendered layout remain in use. Server-side polygon filtering, exact-address authorization workflow retest and alternate tile failure behavior remain open for verified integration. No paid geo calls or travel estimates. [Tests](../../../tests/map-preview.test.ts)

## Continuation

The guarded map preview now applies polygon tests on the server to current-page public Marketplace data. It coarsens coordinates and reports the page sample separately from the full catalogue count. Full-catalogue filtering and synchronized map/list presentation remain open.

The founder continuation moves radius and polygon selection before pagination in the shared Marketplace query. The guarded result has separate catalogue, selected and viewport counts. All geometry locations are rounded to two decimal places. The 63-migration browser candidate passed a 26-record, two-page catalogue fixture, including boundary inclusion, matching map counts, malformed polygons and a one-result radius. The SQL input was corrected before application after a PostgreSQL aggregate bound to the outer page column.

An isolated Search a selected area page reuses the Leaflet markers and accessible list. It loads no external base tiles. The list is independent of map errors and links to existing property pages. No travel time or access condition is inferred from the shape.

The 66-migration browser run selected a radius against the complete 26-listing fixture, confirmed that the resulting list contained one listing, injected a viewport fetch error, and verified that the accessible result stayed available.
