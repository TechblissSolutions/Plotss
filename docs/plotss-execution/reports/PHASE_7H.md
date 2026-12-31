# Phase 7H Bay 04 camera and performance

Status: FAIL after the verified 7G checkpoint `f5fb522`. The interactive camera did not meet 33.3 ms. Phase 7I and Phase 7J remain NOT RUN, and release stays on hold.

Bay 04 is the opt-in homepage scene. The technical inspection panel has its own Phase 6R acceptance gate. The homepage still opens with a responsive poster before either renderer or its textures load.

The historical Bay 04 software run recorded 133.3 ms camera p95 across 25 intervals and a 400 ms worst interval at 1366px. The current check retains the 33.3 ms threshold and records the phone and desktop profiles separately. [Historical Bay 04 run](PHASE_7B.md) · [Technical inspection timing](PHASE_6R.md)

The guarded 7E app served the baseline through its original scene and textures. A native desktop replay at 1280px repeated the historical forward scroll and recorded 116.7 ms p95 across 25 intervals while the canvas was active. A separate active renderer probe ran forward and back through the original camera path with 50 intervals per valid trial. The original phone UI offered discrete chapters, so the continuous phone baseline uses the actual drawn scene with its original canvas size. The first five 390px runs produced 450.1–683.3 ms p95 at 260 × 428, with p95 draw counts of 115. The first 1280px run reached 218 draws per p95 frame. The diagnostic runs retain their timings separately from the native scroll profile. [Baseline raw intervals and captures](../../../.supabase-local/phase7fj/7h-camera-baseline)

## Renderer experiments and applied changes

The original 1280px canvas used 853 × 437, a 1536 × 1536 shadow map and a 512 × 320 planar reflection. A lower-resolution experiment capped the buffer at 80,000 pixels and reduced the maps. Its continuous desktop p95 improved from the first baseline's 3,049.9 ms to 700 ms, while the phone p95 reached 583.3 ms. A second experiment used 55,000 pixels, static door shadows and no planar reflection. This cut p95 draws to 93 on the phone and 100 at 1280px. Its active probe still measured 349.9 ms and 483.3 ms p95. The screenshots showed visibly jagged roof details and softened shelf labels. The original 1366px baseline had one page-navigation timeout and four complete continuous runs. The native trace from the failed trial is retained. [Lower-resolution experiment](../../../.supabase-local/phase7fj/7h-camera-diagnostic) · [Static-shadow experiment](../../../.supabase-local/phase7fj/7h-camera-diagnostic-b)

The application uses a 360,000-pixel limit, caps device pixel ratio at 1, bounds shadow and reflection buffers at 1024 × 1024 and 320 × 200, and retains anti-aliasing, camera geometry, moving shadows and reflection. The browser now updates only the progress line during scrolling. Phone users can scrub the same camera path through an accessible slider after opting into WebGL. Reduced motion and failures still use the photo chapters. The original archive stays intact.

The production candidate uses 580 inputs at `17465f6a4fa6f05a5f451d3d490210fcf47bd3b2d4aeafd2ff1a63a95617b2a9`. TypeScript and 214 unit tests passed. The guarded browser tier rechecks camera intervals only while actual WebGL geometry is drawn, saves each trial and keeps the 33.3 ms requirement. The 7H comparison runs both Bay 04 versions against the same fresh owned database with the original 80-sample route methodology.

In the final application's 390px profile, all five runs reached the photo fallback. The observed active p95 range was 100.0–1,166.7 ms across 9–24 intervals per run. At 1280px, four runs recorded 2,799.9–2,899.9 ms p95 across 32–43 intervals, and one activation had no active intervals. At 1366px, two runs recorded 2,916.6 and 2,949.9 ms p95 across 52 and 39 intervals and three activations had no active intervals. The first screenshot timed out under load at each desktop width. The fallback operated as designed and does not satisfy the interactive timing gate. Neither the quiet still-photo opening nor the direct diagnostic geometry trials are counted as a substitute for this result.

The guarded suite passed nine cases and failed the three camera timing cases in 10.5 minutes. The independent Bay 04 lifecycle test created and released 20 WebGL contexts, recovered through Retry after forced context loss, and ended without a canvas after leaving the hero. The remaining browser passes verified the native form with JavaScript off, navigation and focus recovery, one responsive opening poster with zero initial scene downloads across six viewports, failed-chunk recovery, public search and comparison, and role-scoped workspaces. The desktop and mobile opening captures and the phone fallback were inspected. The mobile and desktop recordings show the usable photo and search interactions. TypeScript, lint, 214 unit tests and the production build passed. [Raw camera and browser evidence](../../../.supabase-local/phase7fj/7h-verify-20261230-131730-evidence) · [Desktop walkthrough](../../../.supabase-local/phase7fj/7h-cinematic-walkthrough.webm) · [Mobile walkthrough](../../../.supabase-local/phase7fj/7h-mobile-walkthrough.webm)

The flag-off build passed its public blog check. Both viewport checks served the incumbent homepage, returned HTTP 404 for the Bay 04 image and showed the noindex fallback without the Developer illustration. The streamed unavailable page returned HTTP 200. The first older technical-inspection run skipped its case because the runner omitted the required Phase 5C opt-in. The retry sets the existing opt-in without changing the test. [Flag-off browser checks](../../../.supabase-local/phase7fj/7h-flag-off.json) · [Initial technical run](../../../.supabase-local/phase7fj/7h-technical-20261230-133204.log)

The technical lifecycle retry passed in 15.8 seconds. It exercised 20 cycles and one retry, recovered the Night preset, and released all 21 created contexts with zero remaining canvases. Phase 6R's separate timing gate remains failed. [Technical retry](../../../.supabase-local/phase7fj/7h-retry-technical-20261230-134142.log) · [Context counters](../../../.supabase-local/phase7fj/7h-technical-context-cycles.json)

The flag-off run logged the Supabase SDK's invalid chunked-cookie warning during shared synthetic setup. The installed SDK treats an invalid decoded value as absent. The four 7G flag-off cases and the 7H smoke completed, and the 7H source diff has no auth-provider or cookie changes. The exact request behind the intermittent warning remains uncorrelated.

## Matched route benchmark

Both 40-sample runs used Chromium `153.0.8010.12`, the same owned fixture and 135 published synthetic properties. The earlier 7B study used 261 properties and compared the incumbent presentation with Bay 04. The new before tier uses pre-7F Bay 04, so the historical results are separate. The profiles reuse cold browser contexts, disabled cache, the four routes and five samples per width and route. Together they made zero initial requests for 3D modules or textures.

| Width and route | Median LCP, ms | p75 LCP, ms | Median image transfer, bytes |
| --- | ---: | ---: | ---: |
| 390 home | 340 → 324 | 372 → 336 | 75,865 → 75,865 |
| 390 results | 228 → 236 | 236 → 244 | 10,856 → 10,856 |
| 390 listing | 132 → 144 | 132 → 144 | 12,063 → 12,063 |
| 390 buyer | 540 → 544 | 544 → 544 | 10,856 → 0 |
| 1366 home | 340 → 348 | 356 → 356 | 363,935 → 254,063 |
| 1366 results | 244 → 248 | 252 → 248 | 10,856 → 10,856 |
| 1366 listing | 456 → 448 | 468 → 452 | 12,063 → 12,063 |
| 1366 buyer | 588 → 596 | 592 → 604 | 10,856 → 10,856 |

The historically increased desktop home image transfer fell 30.2%. The current search LCP changes were within 4% at both widths. The biggest rise among the reported LCP measures was 9.1% on the mobile listing. The homepage form-to-results median moved from 198 to 183 ms on phone and from 213 to 199 ms on desktop. The p75 values moved from 201 to 200 ms and from 231 to 223 ms, so the desktop tail still exceeds 200 ms. Highest candidate p75 CLS was 0.00085. These local interaction samples include navigation to the results heading. Production field INP remains unmeasured. [Raw before](../../../.supabase-local/phase7fj/7h-before-20261230-133505-evidence) · [Raw after](../../../.supabase-local/phase7fj/7h-after-20261230-133915-evidence) · [Matched summary](../../../.supabase-local/phase7fj/7h-matched-summary.json)

The baseline rebuild briefly reused the output directory of the old review app on `127.0.0.1:43245`. The original preview was restored on its original loopback database. Browser verification returned HTTP 200 with all seven scripts available and no asset or runtime error. The benchmark runner now points to a separate build directory containing all 574 verified historical inputs. [Restored preview check](../../../.supabase-local/phase7fj/7h-restored-preview-verification.json)

The timed-out 1366px baseline attempt was repeated on the restored original preview with no other measurement running. The retry collected 50 continuous camera intervals with p95 of 3,133.2 ms, giving five completed trials at that width while retaining the original failed attempt. [1366px baseline retry](../../../.supabase-local/phase7fj/7h-camera-baseline-retry/runs.json)

## Resume and rollback

The changed runtime files are the Bay 04 tour, its scoped styles and content entry, and the guarded renderer asset. Browser tests cover matched cold routes, actual camera timing, responsive fallback and independent context cleanup. Both owned projects still applied 66 migrations with schema, Storage and reference fingerprint `98aadf39e571e89090295576890d147634dec71095f4daebb62fbb416f29fb3c`. No schema migration or permission changed. The verified test runner inputs hash is `5e50e801dfb87212d4b3f039a8d9a0456c2e3391986bccda4533364de8438f98`.

The next bounded experiment is to isolate the remaining per-frame shader and geometry cost during the real viewport scroll and mobile input. Compare it on the same SwiftShader path before accepting additional visual simplification. After an evidenced change, rerun `& '.supabase-local/phase7fj/7h-browser.ps1' -Modes @('verify')` from the root with the new sealed candidate, then repeat the paired route comparison. Use the known photo default for local review and remove `PLOTSS_PHASE7_BAY04` to restore the incumbent experience. Physical hardware validation, the original incident 44564995 and release approvals remain open.

In the final application's 390px profile, all five runs reached the photo fallback. The observed active p95 range was 100.0–1,166.7 ms across 9–24 intervals per run. At 1280px, four runs recorded 2,799.9–2,899.9 ms p95 across 32–43 intervals, and one activation had no active intervals. The fallback operated as designed and does not satisfy the interactive timing gate. Neither the quiet still-photo opening nor the direct diagnostic geometry trials are counted as a substitute for this result.
