# Refactor log

Initial restore point `16b464a`. Existing founder changes in CI, Playwright workflow, operations docs and local Supabase cache remained outside the phase scope.

| Phase | Change | Verification and rollback |
| --- | --- | --- |
| 8A | Removed the second homepage reference read and coalesced catalogue readiness probes. Added a separate guarded loopback fixture mode. | 8 → 1 measured probe calls, 48 migrations, eight SQL suites, 34 Chromium passes. Revert the two server read changes and optional runner mode independently. |
| 8B–8C | Added pure regional, taxonomy and capability contracts with no global activation. | Eight unit cases and isolated regional HTTP cases. Remove preview consumers to roll back. Legacy India behavior stays in its existing flow. |
| 9A | Extracted callback allowlist, made active inventory count failures safe in account actions, added self summary contract. | Four focused tests and actual local Firefox email recovery. Restore previous action code only together with its callback and tests. |
| 10A–10C and 21A | Added Studio portfolio and project/version prototypes, SQLite-free SQL proof and founder pilot documents. | Three portfolio routes at two widths; 13 SQL assertions in a rollback-only schema. Durable project persistence and private mini-site wiring remain pending. |
| 11–16 | Added sandbox domain validators plus deterministic query and pure map helpers. | Scenario tests cover role scope, charges, duplicate events, geospatial privacy and organic ranking. No provider endpoints activated. |
| 17–18 | Prevented preview indexing, defined the versioned media contract and checked actual small synthetic media files. | Later production build and protected HTTP evidence, plus local Chromium decoding and teardown tests. No heavy runtime asset activation. |
