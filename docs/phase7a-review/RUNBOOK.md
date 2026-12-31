# Run the Phase 7A preview

From the Plotss repository root in PowerShell:

```powershell
node previews/phase7a/server.mjs --with-phase6
```

Open `http://127.0.0.1:43240/` for C1 and `http://127.0.0.1:43240/?typeface=c2` for C2. Append `theme=night` using `?` or `&` as appropriate. `?account=review` shows an explicitly illustrative account-navigation variant. The isolated process binds to `127.0.0.1` and serves a fixed, non-indexable route and asset list.

The optional flag points to the existing guarded Phase 6 production-mode review on `127.0.0.1:43237`. It uses only the public marketplace search route and sends no authentication context. It displays only the three known synthetic review offers. The actual sign-in, match, listing and 3D links open that existing application for those actions. If it is unavailable, launch without the flag to use the labelled offline review catalogue. `?scenario=unavailable` on `/search` demonstrates error and retry. `?scenario=slow` adds an 800 ms review delay.

Press `Ctrl+C` in the terminal running the preview to stop it. If using the background review process, use the locally saved process ID and verify the command before stopping:

```powershell
$previewId = [int](Get-Content '.supabase-local/phase7a-work/preview.pid')
$listener = Get-NetTCPConnection -State Listen -LocalAddress 127.0.0.1 -LocalPort 43240 -ErrorAction SilentlyContinue
$previewProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $previewId"
if ($listener.OwningProcess -eq $previewId -and $previewProcess.CommandLine -match 'previews[\\/]phase7a[\\/]server\.mjs') {
    Stop-Process -Id $previewId
}
```

To roll back, stop this process and remove only the Phase 7A preview directory and its review artifacts if no longer needed. The existing application has no dependency or route pointing to this preview. Leave the Phase 6 and Phase 5C services and database volumes in place.

```powershell
node --test previews/phase7a/catalogue.test.mjs
node previews/phase7a/verify.mjs docs/phase7a-review
node previews/phase7a/measure.mjs docs/phase7a-review/performance.json
```

The browser and timing commands expect the `--with-phase6` mode and the seeded Phase 6 preview. [Preview input hashes](source-manifest.txt) · [Production source comparison](source-isolation.json)
