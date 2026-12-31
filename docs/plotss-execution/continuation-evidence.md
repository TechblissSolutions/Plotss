# Plotss durable local continuation

## Sealed candidate and context

- Parent checkpoint was 8e876e6. The founder accepted Phase 8A–8C within the recorded local scope. [Founder decision](FOUNDER_PHASE_8_ACCEPTANCE.md)
- The first application and fresh runner sealed the same 504 input files, SHA-256 `7dc442bc3ee438ea058815f0734ea34e84fcdf895e8217013950dcf2e0453b8a`. The agency and journey retest candidate is `b619ae363906a390bdfc187028561b7ee0e7ca8c2b9d25581a37657bde49f073`. The latest candidate, `7ecb31264376cc279fb216d8d1a4cf0f067b5e776507051cf43fa73f8359b174`, adds the listing match hydration guard. These candidates use the verified clean dependency installation with the same lockfile.
- The first seal preceded the expanded verification-only SQL fixture and a Studio loader whitespace cleanup. The browser snapshots share the same nine continuation migration files. The latest browser seal differs from the agency and journey retest seal in `src/ui/matching/ListingMatch.tsx` only.
- The upgraded target reported 57 migrations and fingerprint d6fdd79cd861a86ae0a0eb3e56d4e5e0933d05e398ec8039788e4fb9ef72d68a. The separate fresh install with TOTP configured and its two empty replays reported the same fingerprint. Both targets were verified as owned and loopback-only.
- The 48 historical migration files remained unchanged. Supabase MFA flags applied only to the separate fresh test stack. Tests used synthetic identities and local delivery.

## Executed checks

| Check | Command and result |
| --- | --- |
| Existing-data upgrade | Seeded a synthetic profile, seller capability and draft on the 48-version baseline. Then applied the continuation forward migrations with the owned advance command. The synthetic data survived at 57 versions. |
| New workflow SQL | Owned continuation-test exited 0 at 57 versions with 88 assertions. This covered account export and closure, first and later Studio asset versions, approval and delivery, mini-site rollback, buyer isolation, exact sandbox billing, stale CRM assignments, outbox lease/retry, and sponsored impression scope. |
| Expanded SQL fixture | The same migrated database passed 102 assertions after adding duplicate mini-site slug denial, an exact USD invoice, recipient opt-out and quiet-time deferral. The expanded fixture changed only the verification SQL. |
| Final workflow SQL and worker recovery | All 104 assertions passed on the upgraded schema. The two added assertions confirmed that an expired worker claim is reclaimed under a fresh token and that the interrupted worker cannot commit with the old claim. The fixture rolled back. |
| Existing marketplace database | The guarded test command passed all eight applicable SQL suites through Phase 2 on the upgraded 57-version schema. |
| Latest-snapshot static checks | ESLint and TypeScript exited 0 directly in the `7ecb312` candidate. Vitest passed 212 checks across 31 files. |
| Actual earlier browser workflow | On the 50-version upgrade, private Studio upload/download and relogin passed. The MFA attempt stopped because the owned issuer had TOTP disabled. On the separately configured 54-version fresh stack the two targeted Chromium cases passed in 2.7 minutes, including real Supabase TOTP and independent-session admin protection. |
| Fresh-snapshot focused Chromium | 3 passed, 1 restart-specific skip, exit 0 in 2.1 minutes on the fresh 57-version candidate. Actual Supabase TOTP, stale session denial after account reactivation, exact private Studio file bytes, mini-site publication, currency-safe billing replay, editable requirement suggestions and narrow-viewport offline/reconnect were exercised. |
| Separate application process | The fresh Studio restart-only browser suite passed one test in 56.5 seconds. It signed in again, reopened the stored delivered project and loaded its locally published mini-site through a new Next.js process using the same owned database. |
| Fresh Firefox recovery and release | Fault recovery passed 7 cases in 26.7 seconds. Release checks passed 4 in 1.2 minutes, including actual local email confirmation and password recovery, private evidence and guarded indexing. |
| First broad guarded Chromium | 34 passed, 35 skipped and 3 failed in 18.2 minutes. The failures were the agency suspension notice, warehouse listing navigation and saved-requirement selection from a listing tab. |
| Corrected agency browser | 1 passed in 43.1 seconds on the corrected production browser candidate. The real invitation, enquiry handoff, revocation, private Storage and suspended sign-in notice all passed. |
| Corrected journey browser | 2 passed in 51.6 seconds on that candidate. The warehouse renter completed the lost-response visit workflow. The concurrent lead and visit assertions also passed. |
| Latest broad guarded Chromium | 37 passed, 35 skipped and zero failed in 6.5 minutes on `7ecb312`. All three preceding failures cleared, including saved-requirement comparison in the new listing tab and an exactly-once enquiry after stale terms and transport interruption. Production Webpack compiled successfully and ran against the owned 57-migration upgrade. |
| Latest isolated demo Chromium | 18 passed, 59 skipped and zero failed in 6.1 minutes on `7ecb312`, with one worker and a dedicated loopback port. The unchanged warm-up reached all required routes and completed the four role fixtures. The cold homepage compile took 2.1 minutes. |
| Latest fresh Chromium | 3 passed and one restart-only skip in 27.8 seconds on `7ecb312`. The exact application snapshot repeated actual TOTP, stale-session denial and private Studio asset, mini-site and billing flows on the active fresh issuer. |
| Latest fresh application restart | 1 passed in 5.3 seconds on `7ecb312` after the previous browser and server process ended. An independent session reopened the persistent Studio project and published mini-site. |
| Latest fresh Firefox release | 4 passed in 34.7 seconds on `7ecb312`. Real local confirmation and recovery, private evidence download permissions, public broker projection and noindex all passed. |
| Local outbox polling | The owned 57-migration runner exited 0 after a single drain. The recurring command completed three guarded empty-queue cycles and was stopped with Ctrl+C. It refused a launch without the owned continuation flags. The delivery, lease, retry and opt-out assertions are in the SQL suite. |
| 57-migration synthetic backup and restore | The upgraded API on 55831 exported one synthetic complaint. An independent owned target on 55631 verified the same schema fingerprint, exact report, evidence and review rows, and 57 private attachment bytes. Export, restore and target stop each exited 0. |

## First-run failures retained

- Pre-upgrade fixture attempted to save a draft and the existing database rejected it. The fixture now checks the persisted profile, capability and draft directly.
- The initial CRM SQL parsed the CASE expression inside a PL/pgSQL IF incorrectly. The first statement never applied. The corrected unapplied SQL retains the exact intended transition rule.
- MFA enrollment returned 422 with TOTP enrollment disabled. The fresh loopback configuration explicitly enabled TOTP enrollment and verification.
- An advertising cap assertion caught an ambiguous SQL argument. Migration 0056 corrected the affected function without modifying the applied 0054 migration.
- The preceding Phase 8 broad run had an account-fixture failure and warehouse visit timeout. That evidence remains recorded. The continuation serializes that agency test's synthetic account creation, emits only sanitized failure categories and closes the warehouse search page after its last assertion.
- The first continuation Chromium matrix reached the agency suspension assertion and returned a generic sign-in redirect instead of the existing suspension notice. The corrected app reads only lifecycle flags from the verified legacy identity when revocation prevents the profile read. Private data APIs continue to return unauthorized rather than redirecting.
- The warehouse case in that matrix reached the property-detail assertion before the listing was visible. The corrected test waits for navigation to the exact synthetic listing URL and retains the same assertions and overall timeout. The corrected 504-input candidate digest is b619ae363906a390bdfc187028561b7ee0e7ca8c2b9d25581a37657bde49f073. Focused TypeScript, ESLint and identity unit checks exited 0 on the application correction.
- The matching case reached its 150-second limit after clicking **Show my requirements** in a listing tab. The browser never located the requirement combobox. The rendered button allowed interaction before hydration, unlike the adjacent listing controls. The latest candidate reuses the existing hydration guard so the action becomes available when its handler can run. The queued broad build for the intermediate candidate was superseded before any browser fixtures started.
- The demo tier on the first sealed app timed out after 300 seconds warming the isolated sign-in route. It ended with one setup failure and 76 cases that did not run. The isolated rerun used one worker and passed without changes to the demo setup or assertions.
- The first repeat of the fresh browser checks selected an earlier runner pointer. Ownership validation rejected it before any browser fixtures ran. The repeat used the active 57-migration runner recorded in `fresh-final.path`.
- The first 57-version restore start chose port 56331 and the existing identity issuer allowlist refused it. The retry used the free, already allowlisted 55631 group. The failed target was stopped with its volume retained. Both migrations and the issuer allowlist stayed intact.

The live matrix skips cases that require demo mode, dedicated visual or fault fixtures, a separate TOTP-enabled issuer, or the restart-only invocation. The focused rows record the separate TOTP, restart and fault results.

The operational follow-up adds only the local runner scripts and the verification SQL. Application source, E2E spec files and schema migrations match the final application checkpoint. Local implementation history is recorded in `c46c4fd`, browser stabilization in `cd83463` and recurring notification processing in `273cbd8`.

## Remaining work

| Local implementation and verification | Held work |
| --- | --- |
| Active organization switching, complete erasure policy and full session management. | Hosted Clerk and Google provider tests, legal approval for retention and erasure policy, and staged recovery. |
| Rendering the stored mini-site revision in a mobile browser, CRM pipeline and saved filters, service-level outbox supervision and integrating editable assistance into the existing requirement editor. | Lovable visual rollout, external DNS, external communications and live billing. |
| Full-catalogue geometry and map/list parity, placement presentation, active-market editorial metadata, media failure and lifecycle coverage, and mobile workflow integration. | Release of final licensed or Blender media, physical-device acceptance, public ads and deployment. |

The continuation is a single-reviewer local checkpoint. [Migration and recovery record](continuation-migrations.md) · [Separate Phase 8 evidence](verification-summary.md)
