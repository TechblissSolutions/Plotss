# Phase 1 protected visual review

Visual review runs the V2 marketplace and Bay 04 hybrid walkthrough with synthetic, read-only presentation data. The workspace gallery shows seven illustrative roles. Login and registration can be reviewed as screens. Matching that needs the marketplace database remains unavailable in this mode.

## Hosting checks

The only eligible project is `team-ap1/plotss-phase1-review` with ID `prj_lAAQ71ZHxA1el5m6TBaZBLivDPf2`. Confirm Vercel Authentication covers all deployments, direct deployment URLs and aliases before uploading. Verify that the next deployment is guaranteed to target Preview. An unused project targets Production for the first deployment even when the CLI requests Preview. [Vercel environment behavior](https://vercel.com/docs/deployments/environments)

Configure only Preview-scoped values. The app checks both `VERCEL_ENV` and `VERCEL_TARGET_ENV`, the platform project ID and name, and the exact platform deployment or branch URL. `PLOTSS_PHASE1_REVIEW_PROTECTED=1` must reflect deployment protection verified for this exact project in Vercel. Vercel Authentication handles reviewer sign-in.

| Setting | Required configuration |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Exact HTTPS URL issued by Vercel for the deployment or its verified protected branch alias |
| `PLOTSS_PHASE1_V2_ORIGIN` | Same exact origin |
| `PLOTSS_PHASE1_REVIEW_MODE` | `visual` |
| `PLOTSS_PHASE1_REVIEW_PROTECTED` | `1`, after checking project protection |
| `PLOTSS_PHASE1_V2` | `1` |
| `PLOTSS_PHASE1_V2_DATA_ORIGIN` | `none` |
| `PLOTSS_AUTH_PROVIDER` | `supabase`, with no Supabase URL, key or database login configured |

Use a verified protected Vercel branch URL to configure the Preview origin before a build when the direct deployment URL is generated later. The deployment control also needs to prevent inherited project or team environment variables from supplying any database or identity credentials. Vercel Git deployment remains disabled for `release/plotss-phase1`.

The server restricts the review to approved read routes. It denies writes, private workspace URLs and app login endpoints. The Bay 04 experience uses the hybrid player with a poster fallback. The response and robots policy exclude indexing. Production mode continues using the existing presentation and authentication switches.

## Original database compatibility

The original-project SQL [preflight](../../supabase/compatibility/original-phase1/preflight.sql) runs inside a read-only transaction. Use it with the authenticated Supabase CLI and the exact original project reference. Its findings identify the legacy starting shape and managed extension versions. Keeping it outside `supabase/migrations` keeps the fresh install inventory at 66 files.

The expand migration needs reviewed identity dependencies before `enquiries.assignee_id`, the journey functions before new writes, and the reference generated expression and dependency order before `properties.warehouse_usable_sqft`. Preserve the four legacy unlocks and keep unconfirmed property subtypes unset. Keep legacy RPC signatures and permissions valid through the additive period. A contraction phase requires its own permissions and legacy traffic gate.

The full schema recovery gate must pass before rehearsing the exact migration against original data. Record legacy and V2 authorization checks, concurrent-write and rollback evidence, and a fresh encrypted archive before applying any original-project change.
