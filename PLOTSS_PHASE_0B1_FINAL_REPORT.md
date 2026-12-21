# PLOTSS Phase 0B.1 final Clerk verification

19 December 2026 · `master` · HEAD `22836e7`

**Real Clerk provider connection and sign-in UI verified. Authenticated flow blocked on the test account.** Normal Plotss login Supabase Auth par hai. Phase 0A database verification aur Phase 0B.2 linked-account work pending hain.

## Clerk connection and test account

| Check | Result | Actual evidence |
| --- | --- | --- |
| Local configuration | PASS for keys and issuer | Chaar required variables present. Publishable key development format mein thi aur approved HTTPS issuer ke saath matched. Backend API ne secret key accept ki, development instance confirm ki aur same primary Frontend API verify ki. |
| Approved synthetic test account | BLOCKED | `PLOTSS_CLERK_TEST_EMAIL` ek Clerk user ID contain karta hai aur email validation fail hui. Same verified development instance par exact read-only user lookup ne HTTP `404` return kiya. Zero email or OTP attempts. Clerk email-code automation ko existing `+clerk_test` address aur Test mode chahiye. [Clerk test emails and codes](https://clerk.com/docs/guides/development/testing/test-emails-and-phones) |

## Real browser and authentication results

| Check | Desktop | Mobile |
| --- | --- | --- |
| Real Clerk sign-in form | PASS. Page `200`, identifier field visible, 16 successful Clerk Frontend API responses and 0 error responses in the probe. | PASS. Page `200`, identifier field visible, 16 successful Clerk Frontend API responses and 0 error responses in the probe. |
| Fresh signed-out request | PASS. Session endpoint `401`, `Cache-Control: no-store` and zero Plotss access. | PASS. Session endpoint `401`, `Cache-Control: no-store` and zero Plotss access. |
| Email verification code and authenticated provider session | NOT RUN | NOT RUN |
| Authenticated server session and Plotss identity adapter | NOT RUN | NOT RUN |
| Same session after refresh and in a new tab | NOT RUN | NOT RUN |
| Sign-out followed by fresh `401` | NOT RUN | NOT RUN |
| No Plotss privileges for a signed-in, unlinked account | NOT RUN | NOT RUN |

**Counts:** 2 of 2 live signed-out browser probes passed. 0 of 2 authenticated Playwright cases entered execution. The requested `npm.cmd run clerk:check:test` command exited at the synthetic-email guard, before Playwright startup. The browser probes used the real Clerk widget and issuer. Mocked checks are excluded from authentication counts.

## Harness fixes and files

- [`scripts/clerk-check/proxy.ts`](scripts/clerk-check/proxy.ts) now uses the verified server environment for the single development instance. Passing the secret as a dynamic middleware option caused the initial HTTP `503` because Clerk requires an extra encryption key for that mode. The instance check and authorized origin are still enforced. [Clerk middleware for static and dynamic keys](https://clerk.com/docs/reference/nextjs/clerk-middleware#dynamic-keys)
- [`scripts/clerk-check/config.mjs`](scripts/clerk-check/config.mjs) aligns the listener, URL and host allowlist on `localhost:43221`. Next.js normalized the previous numeric loopback rewrite to `localhost`, which made the old host guard return `404`. The aligned listener was confirmed loopback-only. [`tests/clerk-dev-check.test.ts`](tests/clerk-dev-check.test.ts) now checks the canonical host, wrong port, other host and production rejection.
- 156 unit tests passed. Harness TypeScript and scoped lint checks passed. The progress tracker was updated. Existing SDK installation, normal Supabase middleware, provider selection, migrations and the private env files were preserved. No production data mutations or deployment operations were performed.

## Database and readiness

- **Phase 0A · BLOCKED.** Docker Desktop `EngineTypeWindows=docker-vmm`, active `desktop-linux`, local Windows named pipe, LinuxKit `7.0.14-linuxkit`, and 1.91 GiB engine RAM. WSL 2 backend switch confirm nahi hua. The existing gated sequence remains at 0 of 2 empty database replays, 0 SQL assertions and 0 of 3 database browser cases in this run. [Docker Desktop WSL 2 setup](https://docs.docker.com/desktop/features/wsl/#turn-on-docker-desktop-wsl-2)
- **Phase 0B.2 · BLOCKED.** Successful real Clerk sign-in and a working Phase 0A database baseline are both required before linking a Plotss account. Public launch remains blocked separately.

## Resume

Interactive harness is running at [http://localhost:43221/dev/clerk-check](http://localhost:43221/dev/clerk-check). Manual verification ke liye same Clerk Development instance ka approved existing `+clerk_test` account use karein. Automation ke liye us account ka **email address** private `.env.local` mein `PLOTSS_CLERK_TEST_EMAIL` ke liye set karein. Test mode aur email-code sign-in dev instance par available hon. Keys, email aur codes private rakhein. [Clerk Playwright email-code help](https://clerk.com/docs/guides/development/testing/playwright/test-helpers)

Interactive harness stop hone ke baad repo root se run karein. Automated command apna server start karegi.

```powershell
$env:PLOTSS_CLERK_DEV_CHECK = '1'
npm.cmd run clerk:check:test
```

Database ke liye Docker Desktop mein WSL 2 backend select karein. Phir [Phase 0B report ka bounded probe aur guarded sequence](PLOTSS_PHASE_0B_REPORT.md#safe-resume-on-windows) run karein.
