# Phase 8 execution evidence

The founder accepted this checkpoint within its recorded local scope. The later durable implementation and its 57-migration verification have their own evidence record. [Continuation verification](continuation-evidence.md)

- Prior checkpoint `16b464a`. The initial audit saw 256 application source files, 55 pages, nine route handlers, 24 server-action modules and 48 historical migrations.
- Architecture candidate 449 inputs, digest `34192080a5ee816833448f57c1e043091ca52dc779872f9bfe8d697b69f72254`. Its real guarded build passed 34 Chromium checks, skipped 33 and passed eight SQL suites. All 48 migrations matched fingerprint `6ace89e3127c43bee70979862ae685a506efa53d451ac0dc1f077c8afd8a73d7`.
- Later application candidate 474 inputs, digest `c5f42072e720fba146cd178ff59a26920ae9e9f8a09577030cabe7ff4ccb8917`. The production-mode Webpack build and four focused Firefox checks passed against the owned Supabase project. The targeted checks covered actual local confirmation and recovery, private evidence, the public broker projection and indexing controls. A direct start without the local DB settings returned HTTP 500. The guarded launcher supplied the matching local environment for the successful run.
- The later broad Chromium run completed 68 outcomes in 20 minutes and exited 1. There were 33 passes, 33 skips, one account-fixture setup error and one 150-second warehouse visit timeout. Both affected cases passed on the 477-input clean production snapshot during the focused retries. The agency spec passed one test in 54.4 seconds and the visit spec passed two in 44.2 seconds. [Release details](reports/PHASE_19A.md)
- The Phase 8 synthetic backup from API 55931 and restore into the separately owned API 55731 both exited 0. Both projects reported the same 48-version fingerprint. The source export and restored data matched the complaint, evidence metadata, review note and 57 private attachment bytes exactly. This rehearsed one scoped synthetic complaint.
- Studio contract SQL passed 13 state and privacy assertions and confirmed the test schema was absent after transaction rollback. Marketplace migration history was unchanged.
- The independent local preview recorded 31 HTTP/browser checks, including six responsive Studio route visits and measured bytes and actual decode behavior for the synthetic media fixtures. [Raw preview evidence](preview-verification.json)
- Current app, database and preview providers were loopback-only. The founder override tracks external design. Physical-device and hosted release gates remain separate from these results.

## Reproduction and scope

| Check | Command and context |
| --- | --- |
| Static | `npm.cmd test`, `npm.cmd run lint` and `node_modules/.bin/tsc.cmd --noEmit` in the repository root. The final run exited 0 with 212 unit checks across 31 files. |
| Clean install | `npm.cmd ci --offline --no-audit --no-fund` in an isolated fresh directory exited 0 with 487 installed versions matching the lockfile. The first attempt identified an uncached public Three.js archive, then retried after caching the pinned item. |
| Database | `node scripts/phase4-local.mjs test <owned snapshot>` with `PLOTSS_PHASE8_LOCAL=1` ran eight applicable SQL suites and exited 0. |
| Studio database contract | `node scripts/phase4-local.mjs studio-contract <owned snapshot>` exited 0 and confirmed the scratch schema disappeared after rollback. |
| Release browser | `npm.cmd run supabase:local -- release-browser` in the owned runner with Phase 8, Firefox, the production build switch and the sealed release app path selected. Exit 0. |
| Chromium reruns | `npm.cmd run supabase:local -- agency-browser` and `npm.cmd run supabase:local -- journey-browser` with the same owned runner, Chromium and the clean production build snapshot. Both exited 0. |
| Backup and restore | `node scripts/phase4-local.mjs backup-fixture <source snapshot>` followed by `node scripts/phase4-local.mjs restore-fixture <restore snapshot>`. The target used `PLOTSS_PHASE8_RESTORE=1` and the explicit synthetic source pointer. Both exited 0. |
| Preview and media | `node previews/execution/verify.mjs` exited 0 after 31 checks, including widths of 360 and 1,440 CSS pixels. The standalone review remained reachable on loopback. |

The browser tier uses synthetic accounts, localhost and delivery sinks. Dedicated visual captures, Clerk, fault injection and demo cases require their own fixtures and are counted as skips in the broad live suite when those fixtures are absent. This was a single-reviewer checkpoint. [Resume and ownership](RESUME.md)
