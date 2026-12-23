# Plotss Phase 5C verification

## Scope and baseline

The Phase 5C work keeps the Industrial Corridor layouts, marketplace listing and matching rules, existing enquiry writer, agency permission model and default Supabase authentication. The checked source matched the 444-input Phase 5B.1 review manifest `c016ecda44ce4c087aafac3d02dfb2b565b005662aa69719460cddea487648ac` before editing. That match allowed a new baseline run on the original 30- and 300-offer synthetic catalogues. The earlier 5B.1 timing run used a different source hash and serves as historical context. [Baseline benchmark](docs/phase5c-review/benchmark-before.jsonl)

The guarded workflow used isolated source and database projects under `.supabase-local/phase5c-work`, with independently copied locked dependencies whose lockfile was verified byte-for-byte. All database work used the project-owned Docker Linux engine with ports `56131` through `56134` bound to loopback. Browser acceptance used `127.0.0.1:43236`. Previous evidence and database volumes were retained. GitHub confirmed source checkpoint `28fc493` and the Back viewport fix `59af640` on `internal-plotss-verified`. The checkpoint includes the earlier uncommitted marketplace source needed by the verified app. Vercel Git deployments are disabled for that branch. Browser evidence and credentials remain in the local workspace. [GitHub checkpoint](https://github.com/TechblissSolutions/Plotss/commit/28fc49315a5cfaa35a73b55be044b63dda893b7b) · [Back viewport fix](https://github.com/TechblissSolutions/Plotss/commit/59af640239249f18492241ae5dda362c78808129) · [Vercel Git configuration](https://vercel.com/docs/project-configuration/git-configuration#gitdeploymentenabled)

The corrected authentication snapshot includes 447 inputs with manifest hash `a8467b7f60cb70b66619b112f847582594183c767ccc9fddaeeb9a5c40fe9a54`. Reviewing its actual Back recording showed that the saved page offset could leave the chosen element outside the viewport after the property picker disappeared. The final two-file delta clamps the restored scroll to keep the focused element in view and adds a viewport assertion and real screenshot. The final manifest is `dea422c08fb64ebaa4147465717846f80401ca3e23f199956a8bb3a8bfe3d2f0`. The migration files and mapping match the baseline byte-for-byte. The guarded database verified 48 versions and schema, Storage and reference fingerprint `6ace89e3127c43bee70979862ae685a506efa53d451ac0dc1f077c8afd8a73d7`. [Final source manifest](docs/phase5c-review/final-source.txt) · [Sanitized verification log](docs/phase5c-review/verification-results.txt)

## Implementation

| Area | Result |
| --- | --- |
| Rendering | Static box transforms and scene changes are separated from camera movement. Software WebGL uses a bounded drawing buffer and reduced MSAA and Low shadow work. Camera and fixture updates share one scheduled render loop. Resize and annotation updates are deduplicated. |
| Lighting | Morning, Daylight, Evening and Night retain scene-specific exposure and light positions. Interior and exterior fixtures are independent. Off, Low and High remain explicit choices. Shadow depth is refreshed when the model needs it and settles after a transition. |
| Inspection | Warehouse and land retain both modes. Two subparcels can be selected individually. Ground and interior views accept bounded forward and backward movement. The HTML diagrams and facts remain usable with reduced motion, data saver, missing WebGL or a lost context. |
| Navigation | Back from a deliberately chosen listing restores the sample subtype, chapter, camera, lighting, roof, selection, focus and scroll. The history entry holds public sample state only. The inspection module loads when opened. Its Retry action reloads the current document and reopens the section if a cached chunk failure prevents an in-place retry. A listing asks before reloading an open enquiry. |
| Enquiry | After authenticating the buyer, Supabase password sign-in can hold a limited draft through the same-listing reload or first-time onboarding. The original session and listing must match, and the listing must still be public. The browser tab holds an opaque one-use handle for up to ten minutes. Current terms and recipient come from the listing. Contact consent must be selected again. If editing starts before recovery completes, the buyer chooses which draft to keep. |
| Privacy | Private draft text stays in bounded server memory after authentication. The continuation excludes phone, recipient, quoted price and consent. Sign-out, discard, identity mismatch and expiry clear access to the draft. Redirect-based Clerk, Google and email-confirmation flows warn before leaving an open draft because those paths cannot yet bind it to an authenticated buyer. |

## Test environment and account delivery

The review preview uses synthetic data on the guarded local Supabase stack. Buyer, seller and broker were created as confirmed local-only accounts and authenticated through the real Plotss login page to their corresponding dashboards. Credentials were shared separately from these artifacts. A disposable stack replay clears those accounts, so the handoff uses the same three fixtures re-seeded on its final dataset.

The local Google authorization endpoint returned `HTTP 400` and `validation_failed`, with `Unsupported provider: provider is not enabled`. The guarded stack has no Google OAuth configuration. Hosted Google authorization depends on the Google provider in the Supabase project, the Supabase callback registered in Google Cloud, and the Plotss callback in Supabase’s redirect allowlist. Hosted Google sign-in was not verified. [Supabase Google provider guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Supabase redirect settings](https://supabase.com/docs/guides/auth/redirect-urls)

Plotss registration calls Supabase Auth. The application’s ZeptoMail provider sends separate transactional notifications. The real local registration form produced exactly one confirmation message in Mailpit on `127.0.0.1:56134` for a synthetic address. Hosted registration delivery requires an enabled Supabase Auth SMTP configuration or email hook. For ZeptoMail SMTP, check the Mail Agent’s SMTP credentials and verified sender, then correlate Supabase Auth delivery errors with ZeptoMail logs. Hosted mail delivery was not verified. [Supabase custom SMTP guide](https://supabase.com/docs/guides/auth/auth-smtp) · [ZeptoMail SMTP settings](https://help.zoho.com/portal/en/kb/zoho-cpaas/faqs/sending-emails/articles/how-to-configure-smtp)

## Source changes

- Draft continuation and expiry live in `src/app/(site)/enquiry-continuation-actions.ts` and `src/lib/enquiry-continuation.ts`. Search return and signup handoff touch `src/app/(site)/search/page.tsx`, `src/ui/components/EnquiryReturn.tsx`, `src/ui/components/VisitRequestForm.tsx`, `src/ui/screens/PropertyDetailScreen.tsx`, and `src/components/AuthModal.tsx`. Both browser sign-out controls discard the held draft through `src/ui/AppProvider.tsx` and `src/components/SignOutButton.tsx`.
- Inspection changes are scoped to `src/ui/inspection/SiteInspection.tsx`, `InspectionPanel.tsx`, `model-types.ts`, `realistic.ts`, and `illustrative.mjs`.
- `e2e/phase5b-corridor.spec.ts` exercises real continuation, isolation, Back and renderer remounts. `scripts/phase0e-benchmark.mjs` records unique media transfers, initiators and search visibility. The architecture notes and tracker record the flow and the evidence.

## Verification notes

The first Phase 5C Chromium capture passed six of eight tests, including exact password-to-onboarding draft recovery, Back restoration, personal delivery after a lost response and agency delivery. It exposed a cached lazy-chunk failure and an account-switch test that exhausted its 30-second budget after reaching the second dashboard. The retry uses a fresh document, and the account-switch test waits for navigation commit and makes separate assertions for the second session and lack of writes. The production-mode final snapshot was resealed after those changes. An independent browser smoke test then aborted the actual inspection chunk on that build and confirmed that Retry opened the renderer.

A second focused cycle passed five of eight. It showed that the provisioned user's marketplace shell replaces its guest subtree after sign-in. Discarding a draft during that refresh could reintroduce the hotspot suggestion. The corrected source saves the draft after password authentication and reloads the exact listing with the same session. The account-switch case now clears the original browser cookies before signing in as the other approved synthetic account. The 20-cycle case explicitly opts into motion so the default reduced-motion fallback cannot stand in for active WebGL. The assertions for no writes, exact draft content, fresh consent, context loss and release remain in place.

All eight focused cases passed on the corrected source. The account-switch test rejected the first buyer's stored handle after the actual second login. The renderer test blocked the control chunk once, recovered through Retry, forced a context loss during lighting, verified the retained Night setting and completed 20 open, switch and close cycles. The WebGL2 probe saw 21 contexts created and 21 lost, with zero mounted canvases after the test. The illustrative WebGL1 canvases were counted in the mounted-canvas assertion. [Context lifecycle evidence](docs/phase5c-review/context-cycles.json)

The complete production Chromium and Firefox suites each passed 34 checks with 32 expected skips on the corrected authentication snapshot. Chromium took 5.4 minutes and Firefox took 5.6 minutes. Each started on its own clean migration replay. The browser suites covered the real signup, Mailpit confirmation, password reset, saved listings across tabs, marketplace listing and review, appointment, agency privacy and matching flows. The skips are the separate demo, provider, visual, fault and capture tiers that their environment flags exclude from the full marketplace run. Both TypeScript projects, full lint and 181 unit tests also passed on the final Back scroll source. [Full regression source manifest](docs/phase5c-review/full-regression-source.txt)

The two controlled recovery suites each passed seven checks on the full-regression source. They covered unavailable counts and editorial reads, native search without hydrated handlers, real login rendering and a search that recovered from a deliberately injected essential failure. A boundary returned HTTP 200 during fault injection, so the tests asserted the actual content before and after retry. After the two-file Back scroll adjustment, the final build passed all eight focused journeys again, including the selected parcel's focus and visible position. Both visual tests passed again on that build, including the alternate-theme restore. The Back change lives entirely in the inspection flow and its regression test. [Final Back screenshot](docs/phase5c-review/inspection-back-restored.jpg)

The final source also passed all 30 applicable Chromium and Firefox demo checks in two minutes, with 106 expected skips. An initial demo attempt inherited the live-build configuration and failed to resolve path aliases. After clearing those flags, the cold two-worker run passed 13 checks and failed 17 while development routes compiled. The first home request took 34.2 seconds and several dashboard routes took more than 20 seconds. The clean rerun prewarmed routes on the owned localhost development server and used one worker with the existing assertions and timeouts. This tier covers demo routing and fallback behavior. The independent Supabase suites cover real authentication and persistence. [Sanitized verification log](docs/phase5c-review/verification-results.txt)

The approval review rejected the live Clerk Development agency and Clerk-to-Supabase-to-Clerk commands because those operations may authenticate to or mutate an external development instance. The local SQL identity tests exercise the database contracts in both modes. A fresh live provider-continuity result requires authorization to run those hosted development operations. Prior Phase 5B.1 results remain historical evidence only.

## Matched catalogue performance

The guarded candidate benchmark ran on 390 × 844 Chromium over loopback. Each route used one first navigation plus five repeats. A first browser navigation may also start a cold server route. The direct HTML and RSC checks use separate HTTP probes, which explains their lower TTFB. Values below are milliseconds.

| Route | Offers | Before first LCP | After first LCP | Before repeat median | After repeat median |
| --- | ---: | ---: | ---: | ---: | ---: |
| Home | 30 | 1,564 | 1,200 | 444 | 368 |
| Home | 300 | 1,720 | 1,604 | 416 | 368 |
| Search | 30 | 452 | 388 | 384 | 368 |
| Search | 300 | 432 | 352 | 392 | 360 |

At 300 offers, the homepage reached its heading at 1,612 ms versus 1,730 ms, and search reached its heading at 390 ms versus 441 ms. The search submit was above the fold in every final home sample. The small panorama transferred once per home navigation as a responsive `link` preload of 34,068 bytes. At 300 offers, total unique image transfer including preloads was 97,262 bytes on the final home. Both matching catalogues retained three homepage previews, zero full-catalogue follow-ups and 24 initial search cards. The 300-offer search scanned 300 unique offers over 13 pages and the private matching route returned 100 eligible matches over five pages. The Ghaziabad pilot passed 63 offer–requirement pairs with 10 meets, five needing confirmation and 48 outside. Seven of ten requirements found a qualifying offer. [Final raw benchmark](docs/phase5c-review/benchmark-after.jsonl) · [Pilot results](docs/phase5c-review/ghaziabad-pilot.jsonl)

At 300 offers, home transferred 383,888 JS bytes versus 383,211 and issued 37 first-sample requests versus 38. Its repeats used 37 to 43 requests, and the matched baseline used 38 to 41. The preceding candidate used 41 to 45, depending on when supporting lazy requests completed. Home HTML was 79,786 bytes and RSC was 18,197 bytes. Warm direct HTTP home TTFB was 15 ms in both runs. The final cold browser home TTFB was 1,153 ms. Search at 300 transferred 384,506 JS bytes and rendered 187,512 HTML bytes plus 53,340 RSC bytes. Final CLS stayed zero on search and the 300-offer homepage. The maximum on the 30-offer homepage was 0.040. Earlier Phase 5C candidates returned first home LCP from 644 to 1,344 ms at 300 offers, so a single first navigation is sensitive to cold-start conditions. [Matched comparison](docs/phase5c-review/comparison-summary.json)

Native Chromium tab zoom was set to 200 percent on the exact final production build. The CSS viewport narrowed from 1,424 px to 712 px, DPR rose from 1 to 2, and home, search and sign-in all had zero horizontal overflow. A temporary loopback-only test extension applied real browser zoom. [Zoom measurements](docs/phase5c-review/native-zoom.json) · [200 percent screenshot](docs/phase5c-review/search-200-percent.jpg) · [Chromium tab zoom API](https://developer.chrome.com/docs/extensions/reference/api/tabs#setZoom)

## 3D measurement and diagnosis

The 390 × 844 emulation used DPR 2, and the 1280 × 844 emulation used DPR 1. Both ran on the same Windows host and Playwright Chromium with the ANGLE SwiftShader backend. Each timing repeat got a fresh browser context and disabled HTTP caching through request interception. Each followed the same warehouse, easing duration, roof and interior actions, four lighting presets, four Night fixture combinations, sustained orbit, pan, keyboard zoom and parcel transition. The primary timing excludes deliberate idle and gaps across separate tagged interactions. It retains delays within each action and measures WebGL draw submissions at unique animation-frame timestamps. Those intervals do not establish displayed frame rate. Recording and heavy tracing ran separately. [Baseline raw observations](docs/phase5c-review/before-profile.json)

The baseline trace showed slow work around initial renderer activation and camera and lighting changes. The inclusive desktop trace reported maximum `FunctionCall` of 489 ms, `GPUTask` of 111 ms, layout update of 121 ms, paint of 289 ms and raster task of 1,190 ms. These events overlap and include browser work outside shader compilation. Inspection also found a redundant initial 300 × 150 canvas resize and scene updates during camera-only changes. The fixes limit software fill to 115,000 mobile or 195,000 desktop pixels, avoid redundant resize and scene work, and refresh Low shadows at 256 px in the compact profile. High shadows remain an explicit 1,024 px choice. [Baseline trace summary](docs/phase5c-review/before-desktop-trace-summary.json)

The primary results below are from five runs per viewport on each source, with browser recording off. Intervals are in milliseconds. Counts above the thresholds use the unrounded timestamps.

| Viewport | Action | Intervals before → after | Median before → after | p95 before → after | Worst before → after | Over 33.3 ms before → after | Over 50 ms before → after |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 390 px | Time of day | 285 → 268 | 16.7 → 33.3 | 66.7 → 50.1 | 516.7 → 616.6 | 87 → 134 | 70 → 21 |
| 390 px | Camera | 1,104 → 1,589 | 50.0 → 33.4 | 83.4 → 66.7 | 233.3 → 166.7 | 851 → 1,114 | 477 → 230 |
| 390 px | Fixtures | 234 → 227 | 16.8 → 33.4 | 66.7 → 66.7 | 116.6 → 133.3 | 112 → 169 | 86 → 31 |
| 1280 px | Time of day | 411 → 189 | 16.7 → 16.7 | 50.0 → 199.9 | 100.0 → 666.7 | 61 → 61 | 15 → 51 |
| 1280 px | Camera | 422 → 1,184 | 49.9 → 100.0 | 50.1 → 199.9 | 116.6 → 566.6 | 289 → 1,045 | 48 → 1,018 |
| 1280 px | Fixtures | 355 → 119 | 16.7 → 100.0 | 50.0 → 133.2 | 116.7 → 333.4 | 92 → 99 | 11 → 94 |

The 33.3 ms p95 target was missed in both primary profiles. Mobile camera and roof motion improved, while some Mobile Night and parcel stalls stayed visible. The first measured Realistic activation ranged from 367 to 1,678 ms before and 697 to 1,712 ms after at 390 px. At 1280 px, it ranged from 338 to 382 ms before and 725 to 821 ms after. The final canvas sizes were 322 × 214 and 541 × 360. The earlier desktop canvas rendered at 725 × 483 after its initial resize. Detailed roof, interior, parcel and per-repeat timings are in the raw files. [Final raw profile](docs/phase5c-review/after-profile.json) · [Frame comparison](docs/phase5c-review/comparison-summary.json)

The separate traced desktop sample produced 11 long tasks on the final build compared with 186 on the baseline traced sample. Maximum raster task fell from 1,190 to 70 ms, and maximum layout update fell from 121 to 19 ms. The primary final desktop runs had 190 to 217 long tasks per run, versus three per run in the unrecorded baseline. The trace and primary timing results show substantial system variance, and the underlying desktop stalls are unresolved. Recording runs had camera p95 of 100.0 → 83.4 ms at 390 px and 566.6 → 266.7 ms at 1280 px. The recordings retain their actual playback speeds. [Final trace summary](docs/phase5c-review/after-desktop-trace-summary.json) · [Recording metadata](docs/phase5c-review/recordings.json)

Five additional desktop runs on the same app with recording and tracing off reproduced the slowdowns. Lighting p95 was 199.9 ms across 180 intervals, camera was 200.0 ms across 1,195 intervals, and fixtures were 150.0 ms across 115 intervals. The worst camera gap was 950 ms, and 1,000 camera gaps exceeded 50 ms. Median WebGL calls per active camera timestamp held at 106 across the baseline and both final desktop samples. The smaller framebuffer, stable draw count and lighter trace work did not account for the persistent software-rendered delay. This leaves the desktop regression open. [Desktop recheck measurements](docs/phase5c-review/after-desktop-recheck.json)

## Rendered controls and accessibility checks

- At 360 × 640 with the panorama held back, the native search button ended at y=499 px and was visible by 226 ms. The native filtered search reached its result heading 151 ms after activation. Layout checks measured zero horizontal overflow at 360, 390, 768, 954, 1280 and 1440 px. Ten unrecorded home profiles each loaded one correct responsive panorama with zero initial inspection chunks. [Responsive and search timings](docs/phase5c-review/mobile-and-zoom.json) · [Initial chunk evidence](docs/phase5c-review/initial-inspection-chunks.json)
- Chromium exercised native page scrolling before orbit opt-in, pinch to 2.16×, focused wheel zoom, keyboard pan, Escape, fullscreen exit and focus return. Low and High shadow maps measured 256 px and 1,024 px on SwiftShader, and Off reported zero. All six camera presets worked with bounded walking in Ground and Interior. Both settled and offscreen states submitted zero measured draw calls and the canvas resumed when visible. [Touch and camera results](docs/phase5c-review/camera-controls.json) · [Idle and offscreen evidence](docs/phase5c-review/idle-render.json) · [Touch recording](docs/phase5c-review/gesture-controls.webm)
- Actual settled canvas pixels changed under all four time presets. Switching interior or exterior fixtures independently at Night changed pixel values even when the other fixture set was enabled. The test used the lifted roof and fixed camera, and measured the canvas pixels without including the HTML checkboxes or text labels. [Lighting pixel results](docs/phase5c-review/lighting-pixels.json)
- The keyboard-only comparison opened two separate enquiry destinations and Escape returned focus to the comparison trigger. Chromium confirmed HTML inspection facts with no WebGL, reduced motion and Data Saver. Playwright WebKit in iPhone 13 emulation verified actual search navigation and the reduced-motion diagram separately. [Keyboard evidence](docs/phase5c-review/keyboard-comparison.json) · [Browser and capability matrix](docs/phase5c-review/supplemental-controls.json)

## Scope still requiring device or hosted verification

- On physical iOS Safari and Android Chrome, check page scroll before touch opt-in, pinch, exit from orbit, keyboard opening in the enquiry, portrait and landscape, fullscreen or its inline fallback, camera thermal slowdown and registration interruption. With a screen reader, check marker names, status announcements, exact recipient and consent. Physical devices, native Safari and a dedicated screen reader are **NOT RUN**.
- The ten-minute draft recovery is process-local. A server restart, a different application process or redirect-based authentication can require the buyer to re-enter the draft. The synthetic account records stay in the isolated database until its next replay.
- Incident `44564995` remains open. Available local verification cannot tie it to an affected origin, route or correlated server log.

## Readiness decisions

| Scope | Decision | Evidence or remaining work |
| --- | --- | --- |
| Local marketplace | **PASS** | Corrected authentication snapshot passed 34 Chromium and 34 Firefox checks. The final Back change passed all eight focused and both visual checks. The populated production-mode localhost preview returned real listings and all three role logins landed on their dashboards. |
| Demo fallback | **PASS** | All 30 applicable checks passed on the final source with prewarmed development routes. The 106 skips belong to separate verification tiers. |
| 3D controls | **PASS** | Lighting pixels, independent fixtures, Off/Low/High shadows, camera movement, gestures, fullscreen, separate parcels and WebGL recovery were exercised. The model submitted zero measured draws while settled or offscreen. |
| Desktop 3D timing | **FAIL** | Both SwiftShader samples missed the 33.3 ms goal. The desktop recheck reproduced a 200 ms camera p95 versus the 50.1 ms baseline. |
| Mobile 3D timing | **FAIL** | Camera and time-of-day p95 improved, but the measured p95 remained above 33.3 ms. These are software-rendered emulation results. |
| Draft privacy and consent | **PASS** | The exercised password, onboarding, account switch, Back and send flows preserved the buyer and intended listing, denied a different session, required fresh consent and wrote only the intended enquiry. Redirect-based continuation remains limited. |
| Local accessibility | **PASS** | Browser zoom, narrow layouts, keyboard navigation, focus return, gesture opt-in and non-WebGL facts passed. Dedicated screen-reader testing remains open. |
| Physical devices and native Safari | **NOT RUN** | Chromium touch emulation and Playwright WebKit ran separately. |
| Clerk Development continuity | **BLOCKED** | Automatic approval review blocked external development-provider operations. The local SQL suites for both identity modes passed. |
| Hosted Google and ZeptoMail | **NOT RUN** | Local Google authorization is disabled, and local signup messages reached Mailpit again on the final build. Hosted provider configuration and delivery were outside the guarded verification. |
| Public release | **BLOCKED** | Desktop and mobile software timing missed the target. Physical devices, native Safari, hosted provider readiness and the affected environment for incident `44564995` remain open. |

## Review evidence

- [Founder review PDF](docs/phase5c-review/PLOTSS_PHASE_5C_REVIEW.pdf) includes actual before-and-after mobile home, desktop lighting, camera, parcels, restored Back state, draft, consent and role screens.
- [Desktop before](docs/phase5c-review/before-1280-inspection.webm) and [desktop after](docs/phase5c-review/after-1280-inspection.webm) are actual-speed captures. [Mobile before](docs/phase5c-review/before-390-inspection.webm) and [mobile after](docs/phase5c-review/after-390-inspection.webm) show the same interaction sequence at the narrower viewport.
- [Back restoration](docs/phase5c-review/inspection-back.webm), [draft return and consent](docs/phase5c-review/draft-return-consent.webm) and [touch controls](docs/phase5c-review/gesture-controls.webm) show the working browser interactions. [Recording metadata and decode results](docs/phase5c-review/recordings.json)

## Local handoff and scoped rollback

The local signup inbox is `http://127.0.0.1:56134/`. Use `http://127.0.0.1:43236/login` with the three synthetic accounts shared separately. The guarded preview and benchmark use the same source snapshot and the same expected schema fingerprint.

Run the existing PowerShell wrapper from the repository root. Keep the same process-scoped temporary path so the wrapper recognizes the owned snapshot.

```powershell
$reviewWork = (Resolve-Path '.supabase-local/phase5c-work').Path
$env:TEMP = $reviewWork
$env:TMP = $reviewWork
$env:Path = 'C:\Users\OS\AppData\Local\Programs\DockerDesktop\resources\bin;' + $env:Path
$env:PLOTSS_AUTH_PROVIDER = 'supabase'
$reviewSnapshot = (Get-Content (Join-Path $reviewWork 'final.path')).Trim()
node scripts/phase4-local.mjs start $reviewSnapshot
node scripts/phase4-local.mjs preview $reviewSnapshot
```

For that foreground process, press Ctrl+C and then run `node scripts/phase4-local.mjs stop $reviewSnapshot`. For the background handoff process, run the scoped stop helper below from the repository root. It checks ownership and keeps database volumes.

```powershell
& ([ScriptBlock]::Create((Get-Content -Raw '.supabase-local/phase5c-work/stop-preview.ps1')))
```

If a rollback is needed, compare the final and before source manifests and restore only the paths listed under Source changes from `baseline.path`. Check working file hashes first to preserve edits made after verification. The three new draft-continuation files can be removed individually if they still match the final manifest. A whole Git checkpoint revert would also remove earlier marketplace changes included in the verified handoff. The database needs no migration rollback. The previous Phase 5B.1 snapshot and its stopped database volume are available for a local comparison. [Baseline manifest](docs/phase5c-review/baseline-source.txt) · [Final manifest](docs/phase5c-review/final-source.txt)
