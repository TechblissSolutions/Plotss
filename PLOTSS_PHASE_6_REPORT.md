# Plotss Phase 6A verification and staging handoff

Phase 6A mein existing Industrial Corridor, Smart Ask Details, role workflows aur Supabase Auth ko base rakha. Local tests ke liye Phase 5C review se alag Supabase stack use kiya. Phase 6B ki permission aur configuration ek change sheet mein hai. [Staging runbook](docs/PLOTSS-STAGING-RUNBOOK.md) · [Production security assessment](docs/PLOTSS-PRODUCTION-SECURITY.md)

## Source and environment

The starting branch was `master` at `f29eb157d95b7b24b02440fae000fd6773f66426`. The locally available `origin/internal-plotss-verified` ref pointed to the same commit. The earlier Back fix was `59af640239249f18492241ae5dda362c78808129`. Its two subsequent Git changes were the verification report and progress tracker. The checkout already had edits in both GitHub workflow files, `docs/13-deployment-and-operations.md` and `supabase/.temp/cli-latest`, plus pre-existing untracked materials. Those are outside the candidate scope. The 447 starting input hashes exactly matched the Phase 5C final manifest `dea422c08fb64ebaa4147465717846f80401ca3e23f199956a8bb3a8bfe3d2f0`. Phase 5C's broad run used `a8467b7f60cb70b66619b112f847582594183c767ccc9fddaeeb9a5c40fe9a54` and the Back fix changed the inspection panel entry and its browser test.

The final 447-input source manifest is `b4a7f02f844d1e787d6251272a647869b5bb11913029b0158bf3dbf54f83b634`. The build uses Node 24.14.1, Next 16.5.2, the original package lock and the guarded production Webpack configuration. Offline installation first hit `ENOTCACHED` for Three.js. A clean `npm ci` with the official registry and lifecycle scripts disabled installed 487 packages. The verification snapshots inherited their locked package files from the prior credential-free snapshot. The original, clean-install and candidate lockfile hashes match, and the two installed inventories match all 487 versions and integrity entries. [Baseline input manifest](docs/phase6-review/baseline-source.txt) · [Final input manifest](docs/phase6-review/final-source.txt) · [Locked install comparison](docs/phase6-review/locked-install.json)

The manifest records the source copy before tool output. Next regenerates the route declaration references for its selected output directory. The demo npm lifecycle regenerates the content registry from the checked source. It synchronized two existing homepage defaults with their component text. Those generation steps neither change migration contents nor create a different reviewed application source. A TypeScript run overlapped a move of the generated demo cache and hit missing `.next/dev/types` paths. The non-incremental rerun after the demo server exited passed.

The local implementation checkpoint is `0b38e37d92c5c6a56b65804949b97f0b2ca3efeb`. The staging checkout manifest with the original `AGENTS.md` is `1b2a5bd44f684e5d6d1641568151efa94133633db8d4f3168dbc748541fae1a7`. It differs from the runtime rehearsal manifest only in the project instructions file. Next added its own version block and reminder when starting the development snapshot. After the last demo run, the original instruction bytes were restored. All 447 checkout hashes then matched the staging review manifest. [Staging checkout input manifest](docs/phase6-review/checkout-source.txt) · [Checkout audit](docs/phase6-review/checkout-audit.json)

Docker Desktop used the `desktop-linux` context and the wrapper confirmed ownership and IPv4/IPv6 loopback binding on 56031–56034. The Phase 6 app uses 43237. The earlier review and data use 43236 and 56131–56134. This parallel mode uses the existing development issuer accepted by the historical migration. A synthetic disabled Clerk identifier exists solely for local SQL configuration. The GoTrue project runs Supabase Auth. The synthetic migration upgrade briefly enables the SQL fixture's identity link and resets its trust state in cleanup. The wrapper's Phase 6 command reads neither root environment file and binds app and database operations to the marked local project. Hosted state changes are zero.

The Docker inventory also showed two older local projects publishing their 55431–55434 and 55531–55534 ranges on wildcard interfaces. They were outside Phase 6 ownership. The binding observation establishes how Docker publishes those ports and leaves outside reachability unverified.

## Changes reviewed

| Area | Change |
| --- | --- |
| Enquiry continuity | A failed hold or missing process-local handle now leads through the public listing pointer to editable re-entry. The authenticated flow still checks account, original session and listing. The tab holds only the public listing pointer and an optional opaque handle. Current terms and unchecked-by-default consent govern any new request. |
| Private documents | The admin listing-document route returns private attachment bytes after its existing current-reviewer RPC. Its 300-second Storage redirect is gone. Previously issued signed URLs and authorized direct Storage URLs follow their own expiry. |
| Rehearsal isolation | An opt-in Phase 6 launcher uses separate loopback ports and the locked migration mapping. The demo server checks an actual static resource on IPv4 loopback before bounded route preparation. Journey assertions and timeouts remain their own checks. |
| Rendering | The software renderer uses a lower-cost Low shadow filter with the same drawing-buffer and shadow-map budgets. High keeps PCF filtering. The lightweight illustrative view starts by default and Realistic still requires selection. An approved restricted QA build can omit the Realistic option with `NEXT_PUBLIC_PLOTSS_REALISTIC_INSPECTION=disabled`. |
| Browser policy | A loopback-only report-only CSP candidate adds measurable policy warnings alongside the existing frame, MIME, referrer and permissions headers. Enforcement requires a separate review. |

## Applied skill review

Ponytail was installed at `c01848810e995f356b91dfcf5d1d24fa8c5dda67` and Unslop at `7b01aa91a3f0074dadc00d6d4b3d098ab12dcbfd`. Every downloaded file was checked against its Git blob hash. The project copies retain the MIT and CC BY 4.0 licenses, respectively. Unslop retains Damir Sokolovsky's attribution and visual references. The project copies contain instructions and reference materials. Plotss uses its installed browser harness for captures. [Ponytail source](https://github.com/DietrichGebert/ponytail/tree/c01848810e995f356b91dfcf5d1d24fa8c5dda67/skills/ponytail) · [Unslop source](https://github.com/heydamir/unslop/tree/7b01aa91a3f0074dadc00d6d4b3d098ab12dcbfd/skills/unslop)

Ponytail led to reusing the existing authenticated action, tab pointer, after-login return route, private attachment pattern and guarded database lifecycle. The code adds zero runtime dependencies and zero migration changes. The Low shadow change targets filtering only. It leaves the benchmark resolution, fixture geometry and measured actions comparable.

Unslop was used in polish mode after inspecting the actual 390 and 1280 px pages. The product is a site-visit and decision workspace for industrial property. Its character is practical, site-literate and precise. Its visual world is the industrial corridor, with the panorama and model as the two detailed moments. Measured site annotations remain its interaction signature. The login audit found a generic greeting and a vague supporting sentence. Inspection also lacked guidance about the cost and purpose of the two rendering modes. The revised copy names actual tasks, mobile interior padding is on the existing spacing scale, and the selected mode stays distinct without adding a new visual accent. The existing type family, dark industrial accent, section order, real imagery and illustrations remain in the design.

## Database verification

The existing `fresh-migrations.json` replayed 48 ordered versions through 0047. Both empty replays produced schema, Storage and reference fingerprint `6ace89e3127c43bee70979862ae685a506efa53d451ac0dc1f077c8afd8a73d7`. The SQL tier exercised anonymous and ordinary role boundaries, agency and lead access, enquiries, quotes, visits, complaint staging, public projection, warehouse and industrial constraints, freshness and private match ownership. The Ghaziabad fixture retained 63 comparisons, with 10 meets, five confirmations and 48 outside. Seven of ten requirements found a qualifying offer.

The first synthetic existing-data upgrade stopped before its fixture rows completed because the Clerk link fixture requires an enabled synthetic SQL issuer. The corrected isolated upgrade verified the 44-version predecessor, linked the synthetic SQL identity with the provider disabled in GoTrue, and advanced to the same 48-version fingerprint. It preserved agency links, consent, historical prices, visits, legacy requirements, complaint evidence and the private listing document bytes. A clean pair of replays followed on that same isolated project.

## Cold development readiness

In Phase 5C the cold two-worker demo run produced 13 passes, 17 failures and 106 skips. The exact Phase 5C baseline tried here reached Next's listener startup but the Playwright route-readiness probe timed out after 120 seconds before any case ran. The initial Phase 6 candidate with Webpack hit the same probe timeout. An explicit IPv4 binding served the real demo homepage when checked directly. The final setup checks a local static asset first, then verifies guarded application routes in the separate preparation case. Under shared compilation load it reached and served the last route, `/post-listing`, at the five-minute preparation deadline. This identifies a development startup and route preparation bottleneck separately from marketplace assertions. The test records retain each first attempt.

The final quiet demo run started with a fresh development output directory and one worker. It passed 31 cases in 4.9 minutes after the integrated route readiness case, with 108 expected skips. That consists of five preparation cases and 13 Chromium and 13 Firefox demo cases. Each browser skipped 36 database-mode cases and 18 dedicated fault, visual and focus cases. The cold retry keeps all existing journey assertions and timeouts. The result establishes a working cold run on this Windows host once competing compilation and graphics work is separated. [Cold-run and retry summaries](docs/phase6-review/verification-results.txt)

## Marketplace regression

The first production-mode Chromium run passed 34 cases in 5.7 minutes and Firefox passed 34 in 6.3 minutes. Each reported 33 expected skips for demo, fault, capture and other opt-in cases. Coverage includes real local signup confirmation and password reset, Storage isolation, enquiry retry, listing correction, complaints, agency reassignment, matching and saved requirements. The listing-document case verified an authorized attachment's exact bytes, `no-store`, absence of a redirect, denial to ordinary actors and denial after reviewer revocation. The existing short-lived Storage fixture separately verifies expiry. [Verification summaries](docs/phase6-review/verification-results.txt)

All nine focused journeys passed in 2.4 minutes, including the added missing-continuation re-entry test. It verified that the form starts without old draft text, requires fresh consent and writes the buyer's newly entered message exactly once. The suite retained the guided and free-text combination, the exact onboarding draft, a new-tab boundary, account switching and Back focus. The renderer exercised both modes, roof, lighting, separate parcels, a failed chunk retry, a deliberate context loss and 20 mount/unmount cycles. Both visual regressions passed, including alternate theme restoration. [Recovered draft](docs/phase6-review/synthetic-workflows/restored-draft-390.jpg) · [Back focus](docs/phase6-review/synthetic-workflows/inspection-back-restored.jpg) · [Night inspection](docs/phase6-review/synthetic-workflows/realistic-night-1280.jpg)

The first browser checkpoint `b298c9f62c1ced6f9656a317ed2b10dc2740c54638f1e964381cc80fd12e0b92` covered the same runtime files. Its fault adapter still pointed to 56131, while the new stack is on 56031. In addition, a fault case expected empty results after the normal suites had populated data. The manifests differ only in the local fault adapter. The corrected empty-replay run passed all seven recovery cases in Chromium and seven in Firefox. Visible assertions covered optional editorial failure, temporarily unavailable counts, required search failure with retry, native search and production dev-route denial. Incident `44564995` still lacks a correlated origin, route, build and log. [Verification summaries](docs/phase6-review/verification-results.txt)

On the resealed source, the full production reruns again passed 34 Chromium cases and 34 Firefox cases. Chromium took 5.2 minutes and Firefox took 5.8 minutes. Each skipped 13 demo-only cases, nine focus and capture cases, two visual cases, seven fault cases and two legacy or provider-specific rollback cases. Three buyer-dashboard demo skips are evaluated at runtime. The separate focus and visual reruns passed nine and two respectively. Both TypeScript projects, lint and all 181 Vitest tests passed on this same source. [Verification summaries](docs/phase6-review/verification-results.txt) · [Collected browser case inventory](docs/phase6-review/expected-browser-cases.json)

## Draft continuity and defensive runtime checks

Two distinct Next.js processes served the same production artifact and used the same guarded Supabase project. A real password login held a synthetic draft on the first process. The browser routed three authenticated search and listing actions to the second process. That process had no saved text. The form opened on the same listing with an editable empty note, unchecked consent and zero enquiry writes. The first diagnostic run reached these assertions and then failed a harness assumption that exactly two actions would be forwarded. The rerun verified both action paths and recorded the actual count of three.

The same visible recovery passed after stopping and restarting the original process with the authenticated browser and tab retained. Additional checks passed when advancing the server clock by 11 minutes, discarding the draft, opening a different listing, and attempting to consume the same handle twice. The right session could still recover the text once after the wrong-listing attempt. The completed suite distinguishes safe re-entry **PASS** from seamless cross-worker restoration, which remains a storage proposal. The app does not carry over phone consent, quoted terms, recipient authority or a visit confirmation. [Worker and runtime evidence](docs/phase6-review/worker-and-browser-protections.json) · [Shared draft storage proposal](docs/PLOTSS-PRODUCTION-SECURITY.md#shared-draft-storage-proposal)

The production artifact returned 404 for the development login route and `no-store` for the session response. The authenticated callback used the buyer dashboard for an allowlisted destination and for an outside destination request that fell back to the dashboard. The local elevated key was absent from all 131 inspected client JavaScript chunks and no client source-map files were found. This scan covers the guarded artifact and its configured key. The browser confirmed framing, MIME sniffing, referrer and permissions headers. The report-only CSP recorded inline script, Google Fonts stylesheet and OpenStreetMap tile violations while home, login, search, map and listing navigation remained usable. The probe blocked outgoing asset requests and recorded only directive, origin and disposition. The findings are input to a later enforcement policy. [Browser and policy evidence](docs/phase6-review/worker-and-browser-protections.json)

## Matched marketplace performance

The identical guarded fixture compared the Phase 5C measurements to the Phase 6 candidate on 390 px Chromium with 30 and 300 public offers. Each route used one first browser navigation and five repeats. First samples can include route startup. Values for LCP and TTFB are milliseconds.

| Route | Offers | First LCP | Repeat median LCP | First browser TTFB | First requests | First JS bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Home | 30 | 1,200 → 1,240 | 368 → 376 | 671 → 725 | 36 → 31 | 383,888 → 383,875 |
| Home | 300 | 1,604 → 1,228 | 368 → 364 | 1,153 → 773 | 37 → 41 | 383,888 → 383,875 |
| Search | 30 | 388 → 376 | 368 → 376 | 19 → 20 | 35 → 33 | 384,506 → 384,447 |
| Search | 300 | 352 → 356 | 360 → 376 | 20 → 20 | 36 → 36 | 384,506 → 384,447 |

At 300 offers, the direct warm home request was 14 ms and the full home HTML and RSC sizes were 79,787 and 18,197 bytes. Search used 187,514 HTML bytes and 53,341 RSC bytes. Initial search retained 24 cards and 13 pages returned 300 unique offers. The private matching fixture returned 100 valid offers across five pages. Home retained three previews and zero full-catalogue follow-up requests. All first samples and repeat CLS medians in the table were zero. Individual repeated samples remain in the raw evidence. The 300-offer cold home improved, while repeat times remained close and the first 30-offer home was slower. A single first navigation does not establish a sustained improvement. [Candidate raw catalogue run](docs/phase6-review/benchmark-candidate.jsonl) · [Phase 5C comparison run](docs/phase5c-review/benchmark-after.jsonl) · [Measurement summary](docs/phase6-review/measurement-summary.json)

After the benchmark cleaned up its matched catalogue, the review used three separate synthetic offers. The initial seed process wrote all three and logged a Windows libuv assertion during forced shutdown. The idempotent check removed the forced shutdown and the unnecessary build precondition for seed-only operation, then confirmed all three offers with a clean exit. [Review fixtures](docs/phase6-review/review-seed.json)

## Realistic inspection performance

**FAIL against the 33.3 ms p95 primary-action gate.** The controlled primary run alternated the verified Phase 5C review app and the candidate, with five fresh Chromium contexts on each source at each width. The browser used ANGLE SwiftShader at 390 px/DPR 2 and 1280 px/DPR 1. Both ran the same camera and lighting paths at Low quality. The camera drawing buffers were `322 × 214` at 390 px and `541 × 360` at 1280 px on both sources. The primary timing ran without recording, screenshots or tracing. The separate screenshot and trace runs observe the same scene without contributing to the primary timing. The candidate review emits a local report-only CSP. Both profiles intercepted non-loopback requests.

Both primary and replay profiles used Playwright Chromium `153.0.8010.12` with ANGLE Vulkan SwiftShader. The separate emulation and native browser zoom checks used the same local review build.

Intervals are milliseconds between successive active draw timestamps within the same tagged action. The raw records retain each sample and repeated run. Changes across separately tagged actions are excluded from the interval calculation. These measurements describe draw-submission intervals rather than physical display frame rate. [Primary raw profile](docs/phase6-review/primary-profile.json) · [Per-repeat counts and statistics](docs/phase6-review/measurement-summary.json)

| Width | Action | Intervals | Median | p95 | Worst | Gaps above 50 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 390 | Camera | 1,404 → 1,637 | 33.4 → 33.4 | 66.7 → 66.6 | 133.3 → 133.3 | 180 → 152 |
| 390 | Time of day | 254 → 237 | 33.3 → 33.3 | 50.1 → 50.1 | 700.0 → 316.7 | 19 → 24 |
| 390 | Fixtures | 227 → 240 | 33.4 → 33.3 | 50.1 → 50.1 | 83.4 → 116.7 | 27 → 25 |
| 1280 | Camera | 1,161 → 1,173 | 99.9 → 83.4 | 200.0 → 183.3 | 866.7 → 516.6 | 967 → 995 |
| 1280 | Time of day | 177 → 179 | 16.7 → 16.7 | 200.0 → 216.6 | 433.4 → 483.3 | 53 → 69 |
| 1280 | Fixtures | 122 → 119 | 99.9 → 83.4 | 166.6 → 166.8 | 300.0 → 200.0 | 89 → 89 |

The 390 px roof, interior and parcel p95 values were 83.3 → 50.1, 66.7 → 50.1 and 166.7 → 166.6 ms. The 1280 px results for those same actions were 200.0 → 133.3, 266.6 → 133.4 and 483.3 → 183.3 ms. These transition samples have fewer intervals than the sustained camera sample. The latter passed 300 measured intervals per source and width. The Night preset and each fixture combination have their own tagged draws in the raw file.

First Realistic activation measured 664–1,238 → 914–1,122 ms at mobile width and 804–1,344 → 849–922 ms at desktop width. This includes import, renderer setup and the first settled frame. Desktop camera tail timing and several transitions improved. Desktop lighting p95 increased and the counts above 50 ms show why the candidate does not meet the frame stability target. Mobile camera p95 stayed close to its baseline. Keep the illustrative view as the default and use the restricted graphics flag for private QA if approved. The measurements do not establish a single cause for the remaining desktop stalls.

Five additional alternating desktop runs yielded 1,212 baseline and 1,202 candidate camera intervals. Camera p95 was 200.0 → 183.4 ms and its worst interval was 533.3 → 466.6 ms. Time-of-day p95 was 216.8 → 166.7 ms and fixture p95 was 183.2 → 133.4 ms. The lighting improvement in this confirmation differs from the primary desktop sample. Parcel p95 improved from 616.6 to 183.3 ms, while its worst interval grew from 1,033.2 to 1,233.2 ms. The repeated camera improvement and the remaining long tail both matter to release readiness. [Desktop confirmation raw data](docs/phase6-review/confirm-profile.json)

The separate traced desktop activation logged 20 shader compile calls, 10 program links, 10 `texImage2D` calls and 19 viewport calls on each source. The wrapped compile and link calls returned quickly. Their JavaScript call durations omit driver work after submission. The traced first activation was 1,734 → 835 ms. The same traces recorded `GPUTask` maximum 1,448.7 → 96.7 ms, raster maximum 99.4 → 24.8 ms, layout-tree maximum 2.6 → 113.2 ms and long tasks 212 → 241. The longest wrapped camera `drawElements` call was 133.1 → 124.5 ms. The instrumented interaction groups reported zero `readPixels` calls. These overlapping observations show where stalls appeared and leave the underlying cause of the remaining desktop and mobile delays open. [Trace observations](docs/phase6-review/trace-profile.json) · [Baseline trace events](docs/phase6-review/baseline-desktop-trace-summary.json) · [Candidate trace events](docs/phase6-review/candidate-desktop-trace-summary.json)

## Layout, interaction and accessibility

- Chromium reported zero horizontal overflow at 360, 390, 768, 954, 1280 and 1440 px. At 360 px the search submit ended at y=499 and was usable with the panorama held back. It became visible in 504 ms and native submission reached the filtered result in 292 ms. Native browser zoom at 200% narrowed the viewport from 1,424 to 712 CSS px. Home, search and sign-in had zero horizontal overflow. [Responsive verification](docs/phase6-review/mobile-and-zoom.json) · [Native zoom evidence](docs/phase6-review/native-zoom.json) · [200% screenshot](docs/phase6-review/search-200-percent.jpg)
- Chromium exercised page scrolling before touch-orbit opt-in, pinch to 2.16×, focused wheel zoom, keyboard pan, fullscreen with focus return, close and reopen, and cost arithmetic. The additional inspection checks verified Off/Low/High shadow sizes of 0, 256 and 1,024 px on software rendering, all camera viewpoints, forward/back walking, touch Escape, and the HTML fallback with WebGL disabled, Data Saver and reduced motion. Keyboard comparison issued two distinct enquiries and Escape restored focus. [Touch and camera results](docs/phase6-review/camera-controls.json) · [Touch recording](docs/phase6-review/gesture-controls.webm) · [Supplemental browser matrix](docs/phase6-review/supplemental-controls.json) · [Comparison keyboard evidence](docs/phase6-review/keyboard-comparison.json)
- The mounted renderer submitted zero measured draw calls when settled or offscreen and resumed with 210 draw calls after returning to view. Actual settled pixels changed across all four time presets and independent Night fixture toggles. The production focused check forced a context loss and released its canvases in 20 cycles. [Idle and offscreen evidence](docs/phase6-review/idle-render.json) · [Lighting pixel evidence](docs/phase6-review/lighting-pixels.json) · [Verification summaries](docs/phase6-review/verification-results.txt)
- Ten initial home profiles and two initial search viewports loaded zero inspection controls, model or renderer chunks. Each home profile requested one responsive panorama. The dedicated capture opened the lightweight WebGL 1 model before Realistic WebGL 2. [Initial chunk evidence](docs/phase6-review/initial-inspection-chunks.json)
- Playwright WebKit 26.6 with iPhone 13 emulation verified search and the reduced-motion diagram. Two supplemental scripts initially inherited Windows text decoding and matched corrupted currency and area characters. Loading those harness files with UTF-8 preserved their original assertions and both reruns passed. Physical iOS Safari, physical Android Chrome, native device rotation and a dedicated screen reader are **NOT RUN**. The manual device procedure is in the security assessment. [Emulated WebKit capture](docs/phase6-review/webkit-inspection.jpg) · [Physical-device checklist](docs/PLOTSS-PRODUCTION-SECURITY.md#physical-device-checklist)

## Rendered before and after

The six paired captures use the real Phase 5C and Phase 6 review apps at matching 390 px and 1280 px viewport widths. The mobile sign-in title and content measure are visible near the top of the form. The same level of detail, labels and controls remain in Realistic inspection. Software Low shadows have sharper edges, visible near the trees in the desktop comparison. The mode guidance explains how to opt in on mobile and desktop. Both pages retain the existing navigation, color and typography.

| Page | 390 px before and after | 1280 px before and after |
| --- | --- | --- |
| Home | [Before](docs/phase6-review/before-home-390.jpg) · [After](docs/phase6-review/after-home-390.jpg) | [Before](docs/phase6-review/before-home-1280.jpg) · [After](docs/phase6-review/after-home-1280.jpg) |
| Sign-in | [Before](docs/phase6-review/before-login-390.jpg) · [After](docs/phase6-review/after-login-390.jpg) | [Before](docs/phase6-review/before-login-1280.jpg) · [After](docs/phase6-review/after-login-1280.jpg) |
| Inspection | [Before](docs/phase6-review/before-inspection-390.jpg) · [After](docs/phase6-review/after-inspection-390.jpg) | [Before](docs/phase6-review/before-inspection-1280.jpg) · [After](docs/phase6-review/after-inspection-1280.jpg) |

The paired homepage image hashes matched at both widths. The inspection and login images show the intended local changes. [Visual regression captures](docs/phase6-review/visual-regression)

## Readiness decisions

| Gate | Decision | Evidence and next authorization |
| --- | --- | --- |
| Local marketplace, migrations and defensive checks | **PASS** | Same-source regression suites, exact migration mapping, fresh replays, existing-data upgrade, document revocation, consent and retry checks. Safe draft re-entry passed across actual workers. |
| Isolated demo | **PASS** | Quiet cold start passed all 31 applicable cases with the integrated readiness case. Earlier readiness failures remain in the evidence. |
| Local inspection controls and fallback | **PASS** | Browser gestures, keyboard focus and Back, shadow controls, fixture pixel changes, context recovery and disposal, reduced motion and no-WebGL fallback. |
| 3D performance | **FAIL** | Both software-rendered widths exceeded the 33.3 ms p95 target. Desktop confirmation retained an improvement in camera timing and a significant long tail. |
| Restricted protected QA | **HOLD pending approval** | Review the synthetic QA candidate with the illustrative view and the Realistic build flag disabled. Require the dedicated protected origin, isolated project, approved identities, retention and rollback. |
| Actual staging verification | **NOT RUN** | The named staging targets, budget, scope and permissions remain to be approved in one change sheet. |
| Production readiness | **HOLD** | Protected staging, restore evidence, physical devices and assistive technology, hosted provider verification and the unresolved incident are open. |

All Phase 6B approvals and configuration are in the consolidated change sheet. It covers Vercel team, project, protection and aliases, the isolated Supabase and restore projects, backup ownership, auth and delivery settings, reviewers, approved recipients, budget, teardown and rollback. [Consolidated Phase 6B approvals](docs/PLOTSS-STAGING-RUNBOOK.md#consolidated-approval-sheet)

The prior live Clerk Development approval denial remains applicable. Hosted Google, Clerk, SMTP and ZeptoMail behavior was outside this local run. Local confirmation and reset used the guarded Mailpit inbox. [Provider and recovery risks](docs/PLOTSS-PRODUCTION-SECURITY.md#findings-and-retests)

## Reproduce local verification

Use the same PowerShell process and the recorded owned snapshot path. The flags select the Phase 6 ports. Source, benchmark and screenshot records are independent of the regular app on port 3000.

```powershell
$work = (Resolve-Path '.supabase-local/phase6-work').Path
$env:TEMP = $work
$env:TMP = $work
$env:Path = 'C:\Users\OS\AppData\Local\Programs\DockerDesktop\resources\bin;' + $env:Path
$env:PLOTSS_PHASE6_LOCAL = '1'
$env:PLOTSS_AUTH_PROVIDER = 'supabase'
$env:PLOTSS_LOCAL_BROWSER_BUILD = '1'
$snapshot = (Get-Content (Join-Path $work 'candidate.path')).Trim()
node scripts/phase4-local.mjs check $snapshot
node scripts/phase4-local.mjs start $snapshot
node scripts/phase4-local.mjs replay $snapshot
node scripts/phase4-local.mjs test $snapshot
$env:PLOTSS_LOCAL_BROWSER = 'chromium'
$env:PLOTSS_LOCAL_BROWSER_ALL = '1'
node scripts/phase4-local.mjs browser $snapshot
```

For visual, fault, Firefox and benchmark runs, use the separate invocations in the runbook. Replays replace data in this disposable Phase 6 project. The `stop` command checks ownership and retains the project volumes. [Staging runbook](docs/PLOTSS-STAGING-RUNBOOK.md)

The populated Phase 6 review is available on `http://127.0.0.1:43237/`. The Phase 5C review remains available on `http://127.0.0.1:43236/`. The homepage and sign-in page on each preview returned HTTP 200 after verification.
