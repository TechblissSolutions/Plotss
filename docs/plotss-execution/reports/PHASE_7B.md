# Phase 7B Bay 04 homepage

The local homepage carries the original Bay 04 exterior, threshold and aisle from the verified V2 export. The first view works as an HTML page with a responsive poster and working marketplace actions. Search precedes three real offers, the optional technical inspection, matching, locality discovery, the Studio studies and seller and editorial entry points. The Bay 04 and technical inspection canvases have separate controls and lifecycles.

The 572-input production-mode candidate `f47c6a32c97e2f3f9b9f04d1bb280e23a59c50a7dd3dea06c343ef3359c59426` passed six Chromium cases in 45.4 seconds, including the scoped broker fixture. Search worked without JavaScript. Six viewports from 360 × 740 through 1440 × 900 and an 844 × 390 landscape requested one poster and zero scene scripts before interaction. Mobile used three manual chapter controls and changed the Studio study. Desktop reached the threshold and aisle, reversed to the exterior, recovered from a failed import and returned to native search. The test captured a short WebM. [Browser proof](../../../e2e/phase7-bay04.spec.ts)

The first candidate had four passes and two failures. The signed-out dashboard route correctly redirected to the homepage, so the canvas teardown assertion now navigates to public search. The SwiftShader browser exceeded the first test budget. The first capture recorded 333.4 ms p95 across 13 frames. The second test reached the fallback after a 9,182.9 ms frame interval, with five sampled intervals. These software samples fail the 33.3 ms gate. The revised integration caps canvas area, leaves 3D behind explicit activation, and tears it down on repeated slow frames, context loss, route change or leaving the viewport. Keep ordinary release on the poster and the private Bay 04 flag off. Physical GPU, Android and iOS evidence remain outstanding. [Separate Phase 6R timing](PHASE_6R.md)

The mobile poster derived from the archived 221,402-byte exterior is 57,498 bytes before transfer headers. Review of the 390px capture found the bay numeral was cut at the right edge and a Studio label could appear before its new image. The final browser candidate shifts the exterior crop and holds a stable frame for the replacement Studio image. The later diagnostic run recorded 25 SwiftShader intervals at 1366 × 768 and a 116.7 ms sample p95. Forced context loss switched to photos and removed the canvas. The timing gate still fails.

The final broad Chromium candidate recorded 133.3 ms p95 and a 400 ms worst interval across 25 SwiftShader samples. The opt-in path still recovered from forced context loss. For the ordinary local review, the photo chapters remain the usable default.

## Matched browser profile

The incumbent and `05cd8c2830db39ef090832514e45669a7642584c1110cd86ef2fcd3b2b69f791` Bay 04 application used the same 261 live synthetic rows. Each tier captured five fresh Chromium 153.0.8010.12 contexts per route and viewport, 80 measurements in total. Browser caching was disabled through Playwright routing. Both runs used reduced motion, the loopback origin, external requests blocked and no CPU or network throttling. Timings are local lab observations.

| Width and route | Median LCP before → after | Median visible action or heading before → after | Transfer JavaScript before → after | Transfer images before → after |
| --- | ---: | ---: | ---: | ---: |
| 390 home | 448 → 360 ms | 458 → 540 ms | 387,432 → 391,385 B | 58,515 → 75,865 B |
| 390 search | 116 → 276 ms | 441 → 453 ms | 388,009 → 389,866 B | 60,326 → 60,326 B |
| 390 detail | 120 → 128 ms | 443 → 466 ms | 425,653 → 427,221 B | 12,063 → 12,063 B |
| 390 buyer | 544 → 560 ms | 554 → 572 ms | 397,660 → 409,896 B | 10,856 → 10,856 B |
| 1366 home | 420 → 384 ms | 412 → 528 ms | 387,432 → 391,385 B | 217,177 → 363,935 B |
| 1366 search | 112 → 264 ms | 396 → 454 ms | 388,009 → 389,866 B | 136,224 → 136,224 B |
| 1366 detail | 420 → 420 ms | 484 → 497 ms | 425,653 → 427,221 B | 12,063 → 12,063 B |
| 1366 buyer | 552 → 592 ms | 558 → 599 ms | 397,660 → 401,621 B | 10,856 → 10,856 B |

The homepage form-to-results lab action improved from 405 to 229 ms on mobile and from 415 to 226 ms on desktop. Both after values remain above the 200 ms interaction target and include navigation to the result heading. Field INP remains unmeasured. Home first-action visibility and catalogue LCP became slower even though home LCP improved. The desktop home transferred 146,758 additional image bytes while the newly positioned featured section and larger poster were present. Mobile and desktop made zero initial requests for the scene scripts or textures. Worst observed after CLS was 0.00133. Rounded JavaScript heap medians ranged from 10.0 to 17.1 MB. The longest after task was 154 ms. Sample-level data includes HTML bytes, request count and long-task durations. [Matched summary](../../../.supabase-local/continuation/bay04-matched-summary.json)

Local evidence is under `.supabase-local/continuation/bay04-b-first-evidence`, `bay04-b-retest-evidence`, `bay04-matched-before-evidence` and `bay04-matched-after-evidence`. These directories hold test captures and profiling summaries. [Phase 7A foundation and rollback](PHASE_7A.md)
