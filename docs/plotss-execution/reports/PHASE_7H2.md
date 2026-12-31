# Phase 7H.2 | Hybrid timing verification

Status **PASS for local hybrid timing**. The first route pair used the Phase 7H.1 seal `9f24d0ce58548e17eada828385525503b3e6607eb860abce94b8129ee08a144c`. The first valid motion seal `7756050de33639082c51b3fd045cce65b47c5e385caf05795446b3c6a9984896` changed only the test preference. The media and layout correction used seal `c152198c4587bdfb9ebf7fbae0e0a3f6fc85159095da8fd35b3100f03af8fd44`. The decoder-limit candidate is sealed as `20772027c2be0a59a73b73777591bd6f61831094b37e3e3db5727cbd3a6c8ed8`. The 66-migration local database fingerprint is `98aadf39e571e89090295576890d147634dec71095f4daebb62fbb416f29fb3c`.

The production build runs Chromium 153.0.8010.12 via Playwright 1.63.0 on Windows x64 build 26300, Intel Core i7-12700F and 32 GiB memory. Chromium reports software Canvas and compositing, with ANGLE Vulkan SwiftShader available for WebGL. Hybrid playback uses Canvas 2D. Viewports are emulated, with no physical phone or desktop graphics acceptance.

The fixed thresholds are 75,865 initial image bytes on phone and 254,063 on desktop, one opening poster, and no initial sequence or 3D requests. Playback requires at least 50 distinct changed intervals per direction in each of 20 runs, interval p95 at most 33.3 ms, no unexplained gap above 150 ms, and warm seek p95 at most 200 ms. The route comparison uses the prior 7H seal and current hybrid seal in the same fresh owned environment and requires 80 measurements with no repeatable material regression above 10%.

The first timing attempt inherited the runner's `reduce` preference. The app correctly disabled motion, so those trials have zero valid playback samples. The profiling contexts now explicitly request `no-preference`. The protected reduced-motion case stays in the Phase 7H.1 suite and all frozen timing thresholds remain in force.

The first before/after route pair completed 80 cold samples against 149 published rows. Phone homepage image transfer fell from 75,865 to 74,658 bytes and desktop fell from 254,063 to 252,856 bytes. Mobile listing LCP p75 stayed at 136 ms. Desktop search action p75 improved from 202 to 192 ms. Phone search action p75 increased from 188 to 217 ms while its median moved from 185 to 187 ms. The repeat measures whether the phone search tail is reproducible.

The desktop buyer route regressed from 10,856 to 1,022,791 median image bytes. The new workspace rail opted out of Next image optimization for a 1,022,491-byte PNG displayed at 34 pixels. The rail now uses the same optimized Next Image path already used for this asset in the Admin layout. The first route pair remains on record and a corrected pair is required.

The normal-motion run found a repeatable 362,728-byte initial transfer at 1280 CSS px. Its resource log identified a 109,872-byte Studio photograph fetched by native lazy loading before it intersected the viewport. Studio now reserves the art area and requests the image on intersection or deliberate tab use. The normal-motion run also reproduced a reverse stall immediately after the end-of-track turnaround. The longest gap was 317.1 ms from frame 112 to frame 93. The cache dropped already decoded neighboring sheets at the last frame and had to decode them again on reversal. The fixed four-sheet budget now uses its available slots for trailing sheets near either endpoint.

| First normal-motion run | Passed | Forward p95 range | Reverse p95 range | Maximum observed gap | First-load images |
| --- | ---: | ---: | ---: | ---: | ---: |
| 390 | 5/5 | 18.0–18.3 ms | 18.1–18.4 ms | 21.0 ms | 74,658 B |
| 1280 primary | 0/5 | 18.0–18.4 ms | 17.9–18.5 ms | 24.0 ms | 362,728 B |
| 1366 | 5/5 | 18.1–18.6 ms | 18.1–19.4 ms | 33.5 ms | 252,856 B |
| 1280 confirmation | 0/5 | 18.3–18.6 ms | 17.9–20.9 ms | 317.1 ms | 362,728 B |

The independent 20-cycle disabled-WebGL path passed and reported no retained bitmaps after exit. Slow-start cancellation, a blocked seek, retry and recovery after a 230 ms busy interval passed. The corrected candidate reruns these cases and verifies the deferred Studio image changes when a different tab is selected.

The media correction reduced the 1280 px first load to 252,856 B. All 20 runs stayed below the motion, stall, startup-image and warm-seek ceilings. Two runs briefly showed a fifth bitmap as an already cancelled browser decode completed. The renderer now counts in-progress decodes against the four-sheet limit and releases superseded work. The three separate functional tests, including Studio media selection, passed on that seal.

The repeated 80-sample route pair kept the same 149-offer fixture. The optimized rail measured 822 median desktop buyer image bytes, down from 10,856 B on the matched baseline and from 1,022,791 B on the first candidate. Phone and desktop search action p75 improved 8.97% and 5.98%. Phone listing LCP p75 was 140 ms against 132 ms. Desktop buyer LCP p75 stayed at 592 ms. The largest median or p75 LCP increase in the corrected pair was 6.67%.

## Final motion evidence

The final seal passed all four Chromium cases in 2.3 minutes. All 20 independent playback runs passed the frozen thresholds and each direction recorded 119 changed intervals per run.

| CSS width | Runs | Forward p95 range | Reverse p95 range | Worst interval | Cold activation range | Warm seek p95 range | Opening images |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 390 × 844 | 5/5 | 18.0–18.7 ms | 18.0–18.8 ms | 23.5 ms | 90.6–157.3 ms | 64.9–81.8 ms | 74,658 B |
| 1280 × 768 | 5/5 | 18.0–18.6 ms | 18.3–18.5 ms | 23.2 ms | 108.5–151.5 ms | 82.5–99.5 ms | 252,856 B |
| 1366 × 768 | 5/5 | 18.3–19.0 ms | 18.0–18.5 ms | 24.6 ms | 99.4–132.8 ms | 66.8–83.7 ms | 252,856 B |
| 1280 × 768 confirmation | 5/5 | 17.9–18.7 ms | 17.8–18.7 ms | 24.6 ms | 103.3–176.9 ms | 82.0–100.8 ms | 252,856 B |

Every run transferred one poster and zero pre-activation scene resources. The six responsive opening profiles also passed in 7H.1. Timing runs peaked at four decoded sheets, with 32 source-frame slots in total. Browser routing disabled HTTP cache for these cold contexts. Across both sweeps and the jump sequence, the measured repeated wire transfer ranged from 7.9 to 12.1 MB. The underlying compressed assets total 3,421,218 B for portrait and 4,669,572 B for wide. Ordinary same-page use retains the bounded neighboring cache and the route permits private browser caching.

The final slow or blocked media case preserved the photo mode, retried the failed seek, and recovered after the deliberate long task. Twenty exit and revisit cycles left zero canvases and zero retained bitmaps with WebGL disabled. Studio requested its photograph after the section entered the viewport and fetched the second study only on selection.

The raw versioned evidence is under `.supabase-local/phase7fj/7h2-hybridProfile-20261230-162059-evidence`. Earlier invalid-preference and genuine failure runs remain in their dated directories.

## Final paired cold routes

| CSS width | Route | Median LCP before → after | p75 LCP before → after |
| --- | --- | ---: | ---: |
| 390 | Homepage | 368 → 328 ms | 412 → 336 ms |
| 390 | Search results | 232 → 240 ms | 252 → 244 ms |
| 390 | Listing | 120 → 132 ms | 132 → 136 ms |
| 390 | Buyer dashboard | 536 → 528 ms | 536 → 540 ms |
| 1366 | Homepage | 352 → 344 ms | 360 → 348 ms |
| 1366 | Search results | 248 → 236 ms | 256 → 244 ms |
| 1366 | Listing | 444 → 468 ms | 460 → 468 ms |
| 1366 | Buyer dashboard | 588 → 592 ms | 592 → 600 ms |

The final pair completed 80 measurements on the same 149 approved offers. Phone and desktop search action p75 each measured 197 ms against 234 ms. The phone homepage median CLS changed from 0.000365 to 0.000603 in the confirmation pair, while p75 improved from 0.000605 to 0.000603. The independent first baseline median was 0.000605. The small, variable median difference did not repeat across the independent baselines. The largest LCP increase was the 12 ms phone listing median difference, exactly 10%. The p75 listing increase was 4 ms. The final desktop buyer image transfer remained 822 B. Raw route metrics, requests and byte totals are in `.supabase-local/phase7h1/7h2-route-summary.json`.

TypeScript, ESLint, 214 unit tests and the isolated production build passed on the final seal.

Historical interactive WebGL and the Realistic 6R renderer remain failed on their original measures. Results from the current Canvas 2D hybrid are independent. [7H original timing](PHASE_7H.md) · [6R original timing](PHASE_6R.md)
