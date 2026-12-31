# Phase 8A | Local architecture audit and optimization

**Local audit, optimization and database regression PASS.** Hosted and release holds remain active. The architecture audit was written from checkpoint `16b464a` before editing runtime files. [Global architecture](../../PLOTSS_GLOBAL_ARCHITECTURE.md) · [Codebase audit](../../architecture/PLOTSS_CODEBASE_AUDIT.md) · [Inventory](../architecture-inventory.json)

## Scope and result

The homepage now constructs its data from the reference snapshot it already reads. Concurrent catalogue readiness requests share one in-flight result. The baseline test observed eight probes for eight callers and a failed first probe paired with a successful concurrent probe. The revised test observed one probe, consistent failure, retry on the next request and expiry at the original 30-second TTL. The measured unit is database-call count at the service boundary under a controlled fixture. This change has no measured browser LCP claim.

A new explicit Phase 8 guard reuses the accepted local issuer port 55931 and uses application port 43243. It checks Docker ownership and IPv4/IPv6 loopback bindings, rejects overlaps and does not require root Clerk configuration. Phase 5C and Phase 6 review stacks were left in place. Existing homepage and component designs remain with their current implementation.

| Gate | Evidence |
| --- | --- |
| Audit and architecture map | 256 source files, 55 page modules, 9 route handlers, 24 action modules and 48 migrations inventoried. Candidate build and historical limitations are documented. |
| Concurrency | `npm test -- tests/catalogue-readiness.test.ts` baseline exit 1, two expected red checks. Final exit 0, all three passed. |
| Local snapshot and SQL | `node scripts/phase4-local.mjs check/start/test <owned snapshot>` exit 0. 449 inputs, SHA-256 `34192080a5ee816833448f57c1e043091ca52dc779872f9bfe8d697b69f72254`. Eight SQL suites passed. |
| Migration stability | 48 mapped versions, schema/Storage/reference fingerprint `6ace89e3127c43bee70979862ae685a506efa53d451ac0dc1f077c8afd8a73d7`, matching Phase 6. No migration changed. |
| Production-mode browsing | `PLOTSS_PHASE8_LOCAL=1`, `PLOTSS_LOCAL_BROWSER_BUILD=1`, `PLOTSS_LOCAL_BROWSER_ALL=1`, then `node scripts/phase4-local.mjs browser <owned snapshot>`. Webpack built successfully, Chromium passed **34**, **33 skipped**, exit 0. Local role separation, signup, review, saved properties, visits and private Storage were covered by the applicable suite. |
| Baseline static checks | Existing TypeScript and lint passed with 181 prior units. The optimization snapshot passed 184 units. |

Dedicated visual, demo, external provider and fault cases are included in the 33 skips where applicable and are excluded from the 34 passes. Phase 6’s old hardware timing and incident 44564995 remain open. The local build warned about multiple lockfiles due to the nested snapshot. Any production candidate needs independent tracing review. This run had one implementation reviewer. Roll back the `site-data.ts` and `listings.ts` refinements independently and remove the optional local guard only if needed. Preserve other workdirs and all migration history.
