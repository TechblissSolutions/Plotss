# Phase 16 | Advertising sandbox

**Local sponsorship decision verified. Durable campaign and page integration pending.** Fixture placement demands explicit approval, an eligible unexpired public offer, public context match, spending cap, per-session frequency and event deduplication. `organic` remains the exact original result array. The sponsorship has an explicit label. Tests preserve score and evidence with ads on and off, and exercise budget and expiry. The decision layer performs no paid delivery or private targeting. Persisted quotas and campaign owner review must be verified before a public pilot. [Assertions](../../../tests/local-business-sandboxes.test.ts)

## Continuation

Durable local campaign drafts, admin approval, separate sponsored results, event deduplication and budget and frequency caps now have actor-scoped SQL. The first viewer-scope test found a parameter collision after migration 0054. Forward migration 0056 corrected it. Organic Marketplace results do not consume the sponsorship decision.

Migration 0065 requires consent from the current listing owner and keeps the existing admin review. The owner and admin can read aggregate counts and decimal-string budget values. The local noindex preview identifies sponsored results by name and reads public city context. The 66-migration SQL run confirmed that an unapproved campaign and an exhausted campaign were excluded. Two viewer events spent exactly 200 synthetic minor units, and retry and outside consent attempts left the ledger intact.

Chromium confirmed that an admin-reviewed campaign appeared only after the actual listing owner consented. The placement displayed its Sponsored label. Two HTTP submissions sent concurrently with the same event ID yielded one applied and one duplicate result. The owner observed exactly one impression and a spend of 100 synthetic minor units. The buyer had no budget access. The entire organic query response was identical before activation, with the placement displayed and after the budget was exhausted.
