# Phase 6R | Realistic inspection timing

The release build defaults to the illustrative inspection. The Realistic control requires the explicit `NEXT_PUBLIC_PLOTSS_REALISTIC_INSPECTION=enabled` build setting. The guarded inspection capture supplies that setting for private local testing. The light modes, camera controls, geometry, materials and renderer agree byte for byte with the previously profiled Phase 6 implementation. The added opt-in is in the existing inspection panel.

The historical paired Chromium SwiftShader test measured candidate camera p95 at 66.6 ms at 390 CSS px and 183.3 ms at 1280 CSS px. Five confirmation runs measured 183.4 ms at 1280 px. The target remains 33.3 ms for every primary action. The Phase 6 trace records shader setup, draw calls, shadow treatment, long tasks and buffer sizes. The existing renderer schedules frames only while the inspection is visible and active, stops on disposal and reuses scene geometry. The trace leaves the remaining tail attributable to more than one possible rendering cost. [Historical paired measurements](../../../PLOTSS_PHASE_6_REPORT.md)

The continuation smoke booted both archived application snapshots on unused loopback ports, verified each project's Docker marker and completed both viewports with the same inspection scene and SwiftShader renderer. The smoke ran while other verification was active. It verifies the harness and records no timing acceptance.

The quiet primary profile completed five alternating runs per version and width on Chromium 153.0.8010.12 with ANGLE SwiftShader. Both versions execute the same camera, lighting, fixture and scene-transition sequence. The 390 px canvas uses a 322 × 214 drawing buffer and the 1280 px canvas uses 541 × 360 for the shared Low-quality camera. All durations below are milliseconds between successive active draw submissions within the same action.

| Width | Action | Baseline p95 | Candidate p95 | Candidate worst | Candidate intervals |
| --- | --- | ---: | ---: | ---: | ---: |
| 390 | Camera | 66.7 | 50.1 | 166.5 | 1,642 |
| 390 | Time of day | 50.1 | 50.1 | 566.6 | 273 |
| 390 | Fixtures | 66.6 | 50.1 | 116.7 | 241 |
| 390 | Roof | 50.1 | 50.1 | 66.7 | 63 |
| 390 | Interior | 66.8 | 66.7 | 83.3 | 50 |
| 390 | Parcel | 166.6 | 166.5 | 183.4 | 72 |
| 1280 | Camera | 200.0 | 183.4 | 633.4 | 1,213 |
| 1280 | Time of day | 199.9 | 199.9 | 533.3 | 181 |
| 1280 | Fixtures | 166.7 | 150.0 | 250.0 | 124 |
| 1280 | Roof | 133.4 | 166.6 | 166.7 | 31 |
| 1280 | Interior | 266.6 | 133.4 | 200.0 | 29 |
| 1280 | Parcel | 599.9 | 833.4 | 850.0 | 39 |

Candidate Realistic activation took 643–807 ms at 390 px and 839–1,125 ms at 1280 px. The comparable baseline ranges were 676–1,857 ms and 839–1,093 ms. Desktop camera p95 improved and the worst camera interval increased. The desktop parcel transition also regressed.

The first primary attempt stopped with 17 finished runs when a historical desktop baseline click failed to open the inspection within five seconds. Its accessibility snapshot still showed the pre-hydration consent controls despite the browser's seeded opt-out. The original sample and failure log were retained under `.supabase-local/continuation`. The remaining three primary runs completed after the harness waited for the existing consent controls to settle. The frame thresholds, action sequence and recorded successful trials were preserved.

The five additional alternating desktop runs measured baseline and candidate camera p95 at 200.0 and 183.3 ms across 1,198 and 1,199 intervals. Candidate camera worst gap was 383.3 ms. Candidate time-of-day p95 was 183.3 ms, fixture p95 was 150.0 ms and parcel p95 was 333.4 ms. Activation was 737–1,149 ms. The parcel tail varied across the two measured groups. The renderer fails the gate even when the candidate improves on the baseline. Raw primary draws, confirmation draws and the aggregate are in `.supabase-local/continuation/post8-6r`.

The current opt-in app separately passed the 20-cycle Chromium lifecycle case. It recovered from a lost WebGL context, kept the chosen Night preset on retry and ended with 21 created and 21 disposed contexts and zero mounted canvases. [Lifecycle verification](PHASE_18.md)

Keep the 6R gate failed until a matched primary and confirmation profile meets the threshold. Final Blender hardware validation is separate. [Media evidence](PHASE_18.md)
