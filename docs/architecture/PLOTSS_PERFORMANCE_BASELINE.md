# Performance baseline

Phase 6 paired 30- and 300-offer Chromium measurements on guarded builds and used repeat navigation measurements. At 300 offers the Phase 6 first home LCP was 1,228 ms and warm median was 364 ms on the reported environment. Realistic inspection missed its timing target. Phase 7A's smaller preview has a different rendering surface and does not establish full app performance.

The cold readiness issue in the initial audit is independent of browser LCP. To measure the proposed change fairly, hold a single synthetic probe open and count launched reads across eight simultaneous callers, then test retry and fresh-cache expiry. Report actual query counts and any live timed samples separately. [Phase 6 timings](../../PLOTSS_PHASE_6_REPORT.md#matched-marketplace-performance)
