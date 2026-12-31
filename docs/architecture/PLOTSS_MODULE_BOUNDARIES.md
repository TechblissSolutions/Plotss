# Module boundaries

| Area | Existing owner | Boundary |
| --- | --- | --- |
| HTTP and routing | `src/app`, `src/proxy.ts` | Parse request, obtain authorized actor, call the relevant service and return framework-native output. |
| Presentation | `src/ui`, `src/components` | Receives public or actor-scoped data and calls named actions. Client modules must not import privileged database modules directly. |
| Application contracts | `src/lib/{marketplace,warehouse,industrial-land,matching,search-query,verification}.ts` | Reusable numeric and validation rules with explicit missing states. |
| Data access | `src/lib/db` | Session-scoped reads and writes, or service reads with bounded public projections and explicit authorization for elevated calls. |
| Provider adapters | `src/lib/identity`, `src/lib/supabase` | Map trusted session to Plotss identity. Avoid using external account identifiers as tenant keys in business tables. |
| New business modules | `src/modules` as justified | Pure region and category definitions can remain framework-agnostic. Studio, billing and media can take their own modules when they have real contracts. |

The production bundle checks framework boundaries. The module boundary test also rejects direct imports from routes, presentation, identity and database adapters in the new business modules. The inventory graph records runtime imports separately from type-only imports. [Module boundary test](../../tests/module-boundaries.test.ts)
