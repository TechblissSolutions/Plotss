# Plotss Phase 7A | Architectural Hybrid

**Founder review ke liye ready.** Concept C ka working preview ab alag local port par chal raha hai. Meri recommendation **C1, Fraunces + Hanken Grotesk**, hai. Desktop par architecture aur search ek clear opening banate hain. Phone par search photo se pehle aati hai. Pehle scroll mein 7.5 m ka approach bottleneck aur 9 m ki need se 1.5 m shortfall dikhaya hai.

- [C1 local preview](http://127.0.0.1:43240/) · [C2 local preview](http://127.0.0.1:43240/?typeface=c2) · [Night preview](http://127.0.0.1:43240/?theme=night)
- [Founder review PDF](docs/phase7a-review/PLOTSS_PHASE_7A_FOUNDER_REVIEW.pdf) · [Desktop walkthrough](docs/phase7a-review/walkthrough-1440.mp4) · [Mobile walkthrough](docs/phase7a-review/walkthrough-390.mp4)
- [Desktop C1](docs/phase7a-review/c1-1440.png) · [Desktop C2](docs/phase7a-review/c2-1440.png) · [Mobile C1](docs/phase7a-review/c1-390.png) · [Mobile C2](docs/phase7a-review/c2-390.png)

## Implementation

I read the founder Markdown in full and visually inspected all 14 rendered PDF pages. Both brief files were located at the repository root. The approved direction uses the Aanaa visual rhythm from the authorized read-only Lovable source study. The current Plotss logo and fictional architectural panorama carry through with viewport-specific crops and explicit provenance. C1 and C2 share the same copy, grid, controls and image. Each request loads the selected local font pair.

The separate Node preview implements an industrial property, city and deal GET search. The enabled gateway reads the existing Phase 6 marketplace search API at 43237 and intersects its results with the three known synthetic fixture IDs. The Ghaziabad Warehouse Rent query returned both synthetic warehouse offers. The sale query returned the synthetic industrial plot. Results, reset, Cancel, Escape, pending, valid-empty, controlled failure and retry were exercised. The missing-photo case is a labelled presentation fixture. The standalone mode exercises the equivalent local fixture and needs no credentials.

Discover exposes the four briefed links within two groups. The mobile disclosure expands in place. Search focus and applied selections restore on Back. The account preview illustrates the signed-in navigation state and grants no permissions. The Sign in, List property, Smart Match, listing details and opt-in 3D links point to the guarded Phase 6 application. The existing natural-language search is available at its original application destination. Dubai, USA and India appear as an expansion sequence on Studio, separate from public inventory.

## Design research and rendered reviews

Pass 1 tightened the photo crop, brought the gate and loading court into focus and raised the desktop search. Pass 2 balanced the inspection headline, enlarged plan labels, gave the open desktop menu its own space, compacted mobile results and fixed history focus and WebKit tab entry. The 780 ms approach-line reveal leaves the measurements accessible with JavaScript off or reduced motion enabled. Initial browser loading included no 3D model, renderer or film.

[Reference URLs, findings and provenance](docs/phase7a-review/references.md) · [Two-pass review log](docs/phase7a-review/review-log.md) · [Concept direction](docs/phase7a-review/direction.md) · [Category extension and rollout checklist](docs/phase7a-review/category-extension.md)

## Verification

| Check | Result |
| --- | --- |
| Existing Plotss | TypeScript and ESLint passed. 181 unit tests across 19 files. |
| Preview | 5 unit tests passed. Strict catalogue adapter type check and scoped ESLint passed. |
| Browser and HTTP | 45 passed. Chromium 16, Firefox 14, WebKit 14, HTTP 1. 0 final failures. |
| Responsive layouts | 360, 390, 768, 954, 1024, 1280, 1440 and 1920 px across both themes and font pairs. Touch checked in Chromium emulation. |
| Accessibility | axe ran against four light/dark home and search states. Keyboard, skip link, accessible form labels, touch, no-JS and reduced-motion interaction checks ran. Native Chromium zoom 200% across three route states. |
| Local application isolation | 366 production files matched the sealed checkout hashes, with 0 mismatches. Neither variant appears in the existing production route manifest. Phase 6 and 5C still respond at their original local ports. |
| Hallmark | 0 static hard failures, 2 warnings and 50 advisory reflexes. Automated render tier requires puppeteer-core. Independent browser renders inspected. |

No failures in the final browser run.

Earlier runs exposed focus restoration after a fragment jump, a WebKit tab-stop omission and a stale same-page capture in the test harness. The evidence records the final run after corrections. Browser coverage was emulated. Physical devices, native Safari and manual assistive technology review remain open. The local route checks verify real handoffs. This phase did not authenticate a Clerk session inside the isolated prototype or rerun the Phase 6 role-changing workflows. The 3D hardware timing gate remains part of Phase 6.

[Browser assertions](docs/phase7a-review/browser-results.json) · [Route and fallback checks](docs/phase7a-review/route-checks.json) · [200% zoom](docs/phase7a-review/native-zoom.json) · [Source isolation](docs/phase7a-review/source-isolation.json)

## Performance

The table gives medians for three fresh-context loads and three immediate repeat loads per route, viewport and implementation. Chromium 153.0.8010.12 used unthrottled local loopback with external HTTPS blocked and warm browser caching enabled. Both search routes were checked against the same two Phase 6 synthetic offers. Phase 6 runs its full production build and the candidate runs the limited preview surface. These are local lab timings for those surfaces.

| Route | Cold LCP ms | Repeat LCP ms | Cold network requests | Cold JS bytes | Cold image bytes | Cold long tasks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Home 390 px | 360 → 148 | 116 → 48 | 45 → 7 | 386123 → 5202 | 35275 → 78420 | 0 → 1 |
| Home 1440 px | 400 → 180 | 164 → 84 | 50 → 7 | 386123 → 5202 | 165449 → 217708 | 0 → 1 |
| Search 390 px | 292 → 132 | 128 → 68 | 35 → 7 | 386694 → 5202 | 0 → 78420 | 1 → 0 |
| Search 1440 px | 324 → 152 | 132 → 72 | 40 → 7 | 386694 → 5202 | 0 → 78420 | 1 → 0 |

Maximum preview LCP was 244 ms and maximum CLS was 0.0006. The targets were 2,500 ms and 0.1. At 390 px, the search button bottom was y502 → 482 px. At 1440 px, the search button bottom was y634 → 639 px. Image transfer rose with the brighter crop and result thumbnail. JavaScript and request counts fell. 0 initial 3D requests were recorded across the preview samples.

[All 48 measured samples, including warm bytes, TTFB and CLS](docs/phase7a-review/performance.json)

## Files and approvals

The implementation lives in [previews/phase7a](previews/phase7a). Review artifacts, measurements and the [local start, stop and rollback runbook](docs/phase7a-review/RUNBOOK.md) are under `docs/phase7a-review/`. The [Agent Progress Tracker](docs/29-agent-progress-tracker.md) records the result. The existing root homepage, stored CMS theme, Clerk and Supabase configuration, database policies and historical migrations were outside the implementation. No staging or production deployment or GitHub push occurred.

**Phase 7B recommendation.** C1 rakhein, photo ka 46% split aur search-first opening approve karein, phir approved direction ko regular app mein plan karein. Staging aur production hold par hain.

**Kya aap C1 typography aur yeh first-screen composition Phase 7B ke liye approve karte hain?**
