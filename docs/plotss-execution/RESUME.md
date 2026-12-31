# Resume Plotss execution

1. Read `PLOTSS_PHASE_7_BAY04.md` and `PLOTSS_POST_8_CODEX.md` from the founder's checkout, [the scoped Bay 04 activation](FOUNDER_PHASE_7_REACTIVATION.md), [the founder override](FOUNDER_OVERRIDE.md), [Phase 8 acceptance and continuation](FOUNDER_PHASE_8_ACCEPTANCE.md), [the component reuse policy](COMPONENT_REUSE_POLICY.md), [the master workflow](../../PLOTSS_MASTER_PROMPT.md), [state](STATE.json), [roadmap](PLOTSS_MASTER_ROADMAP.md) and the applicable phase reports. Bay 04 is authorized locally. Phase 6B and production remain on hold.
2. Inspect `git status --ignore-submodules=all --short`. Keep prior founder edits. Run `node scripts/plotss-execution.mjs` to reconcile prompts, source inputs and the roadmap. Treat `RUNNING` on an interrupted attempt as stale and re-evaluate changed inputs before relying on PASS.
3. Phase 8A–8C are founder-accepted. The continuation adds account lifecycle and MFA, independent Supabase session organization choices, explicit private Studio preview grants, sandbox billing, CRM and a local leased outbox. Use current per-phase reports for actual acceptance scope. The founder authorized local Bay 04 refinement through 7J. Read `PLOTSS_PHASE_7F_TO_7J_MASTER.md` and [the companion checkpoint](BAY04_7F_7J_STATE.json), then resume the first incomplete phase. Advance after each verified local pass. External design projects remain on hold.
4. Continuation runners are under `.supabase-local/continuation`. Set `PLOTSS_PHASE8_LOCAL=1` and `PLOTSS_LOCAL_CONTINUATION=1` through the owned wrapper. The 66-migration upgraded runner uses 55831 and application port 43245. The freshly replayed runner adds `PLOTSS_CONTINUATION_FRESH=1` and uses 55731 and 43246. Read `runner.path`, `post8-fresh-66.path`, `post8-release.path` and `post8-release-manifest.txt` to select those owned projects and the sealed app. The earlier TOTP volume was retained when the port moved to the new project. Check ownership and current ports before restarting any rehearsal. [Migrations and recovery](continuation-migrations.md) · [Post-8 test evidence](post-8-evidence.md)
5. To run the read-only Studio and media proof, use `node --import tsx previews/execution/server.mjs` from the repository root. Its Studio page is at `http://127.0.0.1:43244/studio`, and `node previews/execution/verify.mjs` starts and stops a separate run of that same proof when 43244 is free. Stop a foreground proof with Ctrl+C. Leave unrelated previews and volumes alone.
6. Continue the remaining local integration and record partial checks honestly. Hosted identity, exact staging artifact recovery, public deployment, live billing, outgoing messages, paid ads, external DNS and client contact remain external holds. Hardware and full release regression remain distinct from local unit and loopback results.
7. The upgraded runner supports `continuation-drain` for one batch and `continuation-watch` for three bounded foreground rounds by default. Set `PLOTSS_CONTINUATION_WORKER_ROUNDS` from 1 through 20 to select a different limit. Use the owned `runner.path` and the Phase 4 wrapper with the continuation flags above. Check expired-lease and stale-worker behavior with `continuation-test`. [Outbox evidence](reports/PHASE_13.md)
8. Rehearse recovery with `backup-fixture` on the upgraded owned source and `restore-fixture` in a different disposable checkout. The restore command adds `PLOTSS_PHASE8_RESTORE=1`, uses the free allowlisted group on 55631 and requires `PLOTSS_LOCAL_PHASE4_BACKUP_SOURCE` to point to the owned source snapshot. For the expanded Studio, account, CRM and billing drill, give both commands the same new lowercase run label in `PLOTSS_CONTINUATION_RECOVERY_RUN`. Confirm the port is free before starting the target. Successful runs preserve the source and restore volumes. [Recovery evidence](continuation-migrations.md)
9. Keep the Realistic inspection release option off while the 6R frame gate fails. Approved alternate-language content, final Blender assets, physical devices, original incident telemetry and the protected staging approval sheet remain separate work. Phase 20 retains its responsive web direction and device evidence gate. [Timing evidence](reports/PHASE_6R.md) · [Staging approvals](../PLOTSS-STAGING-RUNBOOK.md#consolidated-approval-sheet) · [Mobile decision](reports/PHASE_20.md)
10. Set `PLOTSS_PHASE7_BAY04=1` only with the disposable continuation stack and sealed Bay 04 application. Read `bay04-candidate.path` and `bay04-candidate-manifest.txt`. The browser tiers use `PLOTSS_PHASE7_BAY04_CAPTURE=1` for focused interactions and `PLOTSS_PHASE7_BAY04_PROFILE=before` or `after` for matched cold runs. Disable the flag to return to the incumbent visual design. Bay 04 adds no migrations. [Route inventory](bay04-route-inventory.md) · [Homepage evidence](reports/PHASE_7B.md)
11. The 7G evidence and production-mode candidate are under `.supabase-local/phase7fj`. Read `7g-final-candidate.path`, the seven-role gallery and the 7G report before changing the shell. The interactive 7H camera and lifecycle results remain in their original report. [7G verification](reports/PHASE_7G.md) · [Interactive evidence](reports/PHASE_7H.md)
12. Read the founder's `PLOTSS_7H1_TO_7J_CODEX_MASTER.md` and resume at the first unfinished gate in [the companion checkpoint](BAY04_7F_7J_STATE.json). The default hybrid scope advances through 7H.1 and 7H.2 before 7I. Use the isolated production candidate referenced by `.supabase-local/phase7h1/candidate.path` with the owned 55731 stack and the guarded browser wrapper below. Phase 7H interactive WebGL and 6R retain their independent failed timing gates. Reproduce the original interactive result with its sealed candidate in `7h-candidate.path` and original `7h-browser.ps1` verify mode. [Interactive timing and recovery evidence](reports/PHASE_7H.md)
13. Phase 7H.1 and 7H.2 passed locally. Rerun the hybrid gate with `& ([scriptblock]::Create([IO.File]::ReadAllText((Resolve-Path '.supabase-local/phase7h1/profile.ps1').Path))) -Modes @('hybridProfile','before','after')` from the repository root when the owned browser runner is idle. The wrapper reads `.supabase-local/phase7h1/profile-candidate.path` and keeps the historical WebGL tests separate. Continue with 7I responsive and workflow verification before the 7J final seal. [Phase 7H.1 browser evidence](reports/PHASE_7H1.md) · [Phase 7H.2 timing evidence](reports/PHASE_7H2.md)
14. Phase 7I passed. Phase 7J updates the responsive test declarations, continuation SQL test fixture, buyer dashboard requirement lookup, local heading font loading and initial search grid image scheduling. Read `.supabase-local/phase7h1/amended-final.path` for the credential-free final seal. To rerun the matched route and affected workflow checks after the guarded browser runner exits, run the following from the repository root. Use `-Modes @('final')` for the full guarded browser matrix. [Phase 7I verification](reports/PHASE_7I.md) · [Phase 7J evidence](reports/PHASE_7J.md)

```powershell
& ([scriptblock]::Create([IO.File]::ReadAllText((Resolve-Path '.supabase-local/phase7h1/7j-amended.ps1').Path))) -Modes @('before','after','verifySearch')
```

Use the Phase 7J report to resume at the search paint budget. The two final matched pairs identify the results route at both widths. The next profiling run should record the LCP element, its request timings and the first-row photo state against one fixed local inventory. Compare both build orders on the same data. Keep the recorded threshold, synthetic fixtures and captured failures available for the recheck.

## Start the current local Bay 04 preview

The current **Plotss V2** founder homepage preview binds to `http://127.0.0.1:43248/`. The guarded browser suite has its own port, 43246. Both use the existing owned 55731 stack. The fresh stack keeps its original email confirmation and reset redirect configuration for the browser suite.

Run the verified preview launcher from the Plotss root in PowerShell.

```powershell
& ([scriptblock]::Create([IO.File]::ReadAllText((Resolve-Path '.supabase-local/phase7h1/phase1-preview.ps1').Path)))
```

The launcher reads `.supabase-local/phase7h1/phase1-ready.path`, verifies the disposable database and starts Next in production mode on loopback. Ctrl+C in its launching terminal stops that preview process. The separate database and browser runner remain available.

## Start the archived Bay 04 review on port 43245

Run from the Plotss root in PowerShell. The Docker Desktop Linux engine and the owned upgraded stack must be available. The wrapper verifies ownership and binds the app to `127.0.0.1:43245`.

```powershell
$plotssWork = (Resolve-Path '.supabase-local/continuation').Path
$plotssRunner = (Get-Content (Join-Path $plotssWork 'runner.path') -Raw).Trim()
$plotssCandidate = (Get-Content (Join-Path $plotssWork 'bay04-candidate.path') -Raw).Trim()
if ((Split-Path -LiteralPath $plotssRunner) -ne $plotssWork -or (Split-Path -LiteralPath $plotssCandidate) -ne $plotssWork) { throw 'Expected owned Plotss paths.' }
Copy-Item -LiteralPath 'scripts/supabase-local.mjs' -Destination (Join-Path $plotssRunner 'scripts/supabase-local.mjs')
$env:TEMP = $plotssWork
$env:TMP = $plotssWork
$env:PLOTSS_LOCAL_DB_PHASE = 'phase3'
$env:PLOTSS_PHASE8_LOCAL = '1'
$env:PLOTSS_LOCAL_CONTINUATION = '1'
$env:PLOTSS_AUTH_PROVIDER = 'supabase'
$env:PLOTSS_PHASE7_BAY04 = '1'
$env:PLOTSS_LOCAL_RELEASE_SNAPSHOT = $plotssCandidate
Push-Location $plotssRunner
try { npm.cmd run supabase:local -- preview } finally { Pop-Location }
```

Use Ctrl+C to stop the foreground application. Clear `PLOTSS_PHASE7_BAY04` and `PLOTSS_LOCAL_RELEASE_SNAPSHOT` in a new terminal to return to the regular guarded workflow. The optional cinematic assets and design switch are independent of database state.
