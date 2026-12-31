# API contracts

| Entry | Request | Existing response and failure |
| --- | --- | --- |
| `/api/marketplace-search` | POST `{filters, viewport?}` with normalized paging, category, deal, area and coordinate bounds. | `{listings,total,page,pageSize}` or `{points,total}`. Bad shape or viewport returns 400. Unavailable read returns 503. |
| `/api/auth/session` | GET browser session | Sanitized session facade or signed-out state. The provider and capability source are server-only. |
| `/auth/callback` | Supabase authorization exchange | Existing validated local redirect. Account mapping and onboarding remain server-managed. |
| `/api/track` | POST consented analytics events | Existing validation and best-effort capture. Strip private details and honour consent. |
| `/admin/verification/documents/[id]` | GET authorized record | Private attachment with no-store, with independent identity and document authorization on every request. |
| `/admin/reports/[id]/evidence/[evidenceId]` | GET authorized evidence | Private reviewed attachment, tied to the specific report. |

Server actions declare their own role and validation. Treat returned messages as interface contracts and preserve distinctions among empty, denied, temporary failure and missing evidence. The development login routes are for owned local harnesses. Public variants and future action routes need separate authorization and fail-closed validation before exposure.
