# PLOTSS E2E tests

Demo browser tests exercise the app with synthetic fixtures. Use the guarded Phase 0A stack for database checks.

## Default tier — no secrets, runs everywhere

`npm run test:e2e` (or `npx playwright test`). `playwright.config.ts` starts `next dev` with the
Supabase env vars blanked out, which puts the app in **demo mode**:

- `/api/dev-login` becomes reachable (it 404s whenever Supabase is configured or `NODE_ENV=production`)
  — `e2e/auth.setup.ts` uses it to generate `e2e/.auth/{buyer,seller,broker,admin}.json` storageState
  files before the real specs run, so they don't click through login every time.
- `getLiveListings()` falls back to the 10 built-in NCR demo listings, so buyer-dashboard flows (save,
  enquiry) have real cards to click.
- Anything that needs `isDbReady()` (seller listings, admin queues, broker leads, clients) returns empty —
  those specs assert the correct **empty state**, not fabricated data.

This tier is what runs in CI on every push/PR (`.github/workflows/playwright.yml`, the `test` job) and
never touches any real database.

## Database checks

Run `npm run supabase:local -- test` after the two fresh replays in the [local setup guide](../supabase/README.md). It checks database role assertions using transactional fixtures in the owned local container. The desktop/mobile demo command is `npm run test:e2e -- phase0a-smoke.spec.ts --project=chromium`.

Run `npm run supabase:local -- browser` for the Phase 0A database browser suite. It needs the owned project marker, local Docker endpoint, verified Postgres and API ports, and the matching app and fixture configuration passed by the wrapper. It runs `phase0a-database.spec.ts` with real local Auth, Storage and API requests. The older live scenarios remain outside this command. CI runs the demo suite.

## Known gaps, found while writing these specs (not test bugs — product gaps)

- **No delete capability for a seller's own listing** anywhere in the app (only "Mark as sold", which
  hides rather than removes). `seller-dashboard.spec.ts` has a `test.fixme` documenting this instead of
  testing a feature that doesn't exist.
- **No buyer-facing "view request status" screen.** An enquiry's status (open/contacted/visit/closed) is
  only ever shown to the seller/broker in their "Lead pipeline" — a buyer who submits one has no way to
  check on it. Noted in `buyer-dashboard.spec.ts`.
- **Fixed while building these tests:** three server actions used the service-role client to bypass RLS
  and only checked `owner_id === session.id`, never `broker_id` — `dashboard/edit/[id]/page.tsx`,
  `edit-actions.ts`'s `updateListingAction`, and `(app)/actions.ts`'s `markListingSold` (the last one even
  explicitly revalidated `/dashboard/broker`, implying it was meant to work for brokers already). Net
  effect: a client's own staff could never edit or mark sold a teammate's listing, even one correctly
  attributed to their shared business via `broker_id` — only the specific person who originally posted it
  (whose `owner_id` matches) could touch it. Not a cross-tenant leak (`owner_id` is unique per user, so it
  never accidentally matched a *different* business), but exactly the "service role + incomplete manual
  authorization" pattern step 4 asks to flag — the RLS policies in `0004_multi_client.sql` already
  supported this correctly; the hand-written checks in these three places just hadn't caught up. All three
  now also allow `session.brokerId === property.broker_id`. See `broker-dashboard.spec.ts`'s second test,
  which locks in the corrected boundary in both directions.
