# PLOTSS Phase 0A final verification report

19 December 2026 · `master` · HEAD `22836e7`

## Seedha result

**SQL replay unverified.** Docker Desktop ka daemon jawab de raha hai, lekin Docker VMM par container process start atak raha hai. Cached Postgres aur Kong dono images `created` state mein reh gayin. Verified Desktop restart, detached startup aur 8 GiB VM memory trial ke baad bhi wahi result mila. Failure Docker ke container-start stage par confirm hai. Us stage ke andar ka exact trigger diagnostics se establish nahi hua.

## Docker diagnostics

| Check | Result | Evidence |
| --- | --- | --- |
| CLI, context and daemon | PASS | Process PATH mein existing Docker Desktop binary add ki. Client aur server `29.10.2`, context `desktop-linux`, local Windows named pipe, Linux kernel `7.0.14-linuxkit`, default runtime `runc`. |
| Backend and WSL | VERIFIED | Desktop setting `EngineTypeWindows` mein `docker-vmm` tha. WSL `3.0.5`, default version 2, registered distributions zero. |
| Host and VM resources | VERIFIED | Host `31.84 GiB` RAM, check ke waqt `11.24 GiB` free. C: `33.64 GiB` aur D: `1,438.27 GiB` free. Docker 20 CPUs, `overlayfs`, default allocation par engine-reported `1.91 GiB` RAM. |
| Two cached image probes | FAIL | Postgres `17.6.1.075` aur Kong `2.8.1` ka `/bin/true`, networking aur published ports ke bina, dono 25 seconds mein timeout. Final state `created`. |
| Controlled Docker Desktop restart | PASS for restart, FAIL for startup | Koi container running nahi tha. Restart complete hua aur backend ka naya start time `13:03:11` verify hua. Restart ke baad dono probes phir 25 seconds mein timeout hue. |
| Detached Kong probe | FAIL | Default container security profile aur no networking ke saath `docker start` bhi 25 seconds mein timeout. Lifecycle events mein sirf `create` tha. State `created`, `OOMKilled=false`, daemon state error empty. |
| Docker VM memory trial | FAIL, rolled back | VM limit `8192 MiB` ki. Engine memory `1.91` se `7.81 GiB` hui. Kong probe phir 25 seconds mein timeout hua. Original memory setting restore ki aur engine par `1.91 GiB` dobara verify hui. |
| Recent logs and local diagnostics | REVIEWED | Daemon initialization aur backend deadline messages mile. `oom-kill` text kernel ki SysRq help listing mein tha. Actual OOM event ya container-start error message scoped logs mein establish nahi hua. Local diagnostics archive review aur cleanup complete hua. |

Current machine par same result do images, detached startup, restarted daemon aur larger VM allocation par reproduce hua. PostgreSQL ya Supabase migration execution tak koi attempt nahi pahuncha. Docker Desktop `desktop-linux` par running hai. Probe containers, Phase 0A containers, Phase 0A volumes aur reserved-port listeners ka final count zero tha.

## Database and test status

| Check | Result | Evidence |
| --- | --- | --- |
| Static migration inventory | PASS | Saare 18 mapped sources present hain. Version IDs unique aur ordered hain. Source mapping review hui. |
| Guarded Supabase command sequence | BLOCKED | Is follow-up mein Docker startup gate ke kaaran `check`, `start`, `replay`, `test` aur `browser` invoke nahi kiye. Previous startup failure ka record preserved hai. |
| Two empty replays and schema fingerprints | BLOCKED | 0 replays ran. Applied migration order aur dono fingerprints compare karna pending hai. |
| RLS, Storage, signup and agency boundaries | BLOCKED | 0 database assertions ran. Unke expected checks existing guarded fixtures mein hain. |
| Listing approval, enquiry persistence and browser journeys | BLOCKED | 3 planned database scenarios. 0 ran, 0 failed aur 0 runtime skips because suite startup gate tak nahi pahuncha. |
| Wrapper syntax and TypeScript | PASS | `node --check scripts/supabase-local.mjs` aur `tsc --noEmit --incremental false`. |
| Unit and lint checks | PASS | 114/114 unit tests across 10 files. Scoped ESLint mein 0 errors aur 7 existing warnings. |

Is follow-up mein application aur migration files mein koi edit nahi hua. Ye report aur progress tracker update hue. Existing Phase 0A working-tree changes preserve kiye gaye.

## Specific manual recovery

1. Docker Desktop **Settings → General → Virtual Machine Manager** mein **WSL 2** select karke **Apply & restart** karein, agar option available ho. Ye current Docker VMM se alag local backend ka test hai. Docker ke backend-specific image aur volume stores preserve rakhein. [Docker VMM and backend storage](https://docs.docker.com/desktop/features/vmm/#switch-to-docker-vmm) · [Docker Desktop WSL 2 setup](https://docs.docker.com/desktop/features/wsl/#turn-on-docker-desktop-wsl-2)
2. Fresh PowerShell mein local engine aur minimal startup verify karein. Naye backend ke cache mein Kong image absent ho to pehle `docker pull public.ecr.aws/supabase/kong:2.8.1` chalayein. Probe 25 seconds se zyada atke to `Ctrl+C` karein aur sirf is command ka named probe `docker container rm $probe` se clear karein. [Docker Desktop troubleshooting](https://docs.docker.com/desktop/troubleshoot-and-support/troubleshoot/)

```powershell
$env:Path = "$(Join-Path $env:LOCALAPPDATA 'Programs/DockerDesktop/resources/bin');$env:Path"
docker context show
docker info --format '{{.OSType}} {{.KernelVersion}}'
$probe = 'plotss-phase0a-manual-' + [guid]::NewGuid().ToString('N')
docker run --rm --pull never --name $probe --network none --entrypoint /bin/true public.ecr.aws/supabase/kong:2.8.1
```

3. Probe exit code `0` de to app root mein ye commands order mein chalayein. Har command pass hone par hi agla command chalayein. Full Supabase stack ke liye CLI kam se kam 7 GB RAM recommend karti hai. [Supabase CLI start reference](https://supabase.com/docs/reference/cli/introduction#supabase-start)

```powershell
npm.cmd run supabase:local -- check
npm.cmd run supabase:local -- start
npm.cmd run supabase:local -- replay
npm.cmd run supabase:local -- test
npm.cmd run supabase:local -- browser
```

## Readiness

- **Clerk Phase 0B · BLOCKED.** Dono empty replays, matching fingerprints, SQL access checks aur teeno real browser journeys pass honi baaki hain.
- **Public release · BLOCKED.** Database verification ke saath actual confirmation link, complaint evidence workflow aur existing-data migration rehearsal bhi pending hain.
