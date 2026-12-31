# Phase 9A | Local account lifecycle

**Durable account controls implemented. Multiple-organization switching remains open.** Existing Supabase Auth and the provider-independent Plotss UUID remain the identity boundary. Account settings now link to an actor-scoped private export and Supabase authenticator enrollment, verification and removal. Existing enrolled administrators require AAL2 for admin grants and writes. Accounts without enrolled factors retain their existing access policy.

The new lifecycle RPC serializes seller disable and account closure against active inventory and agency ownership. Account closure uses the existing soft-deletion model. The profile trigger records existing Supabase sessions when an account is blocked, so Reactivation allows a new session without granting the previous session access. The export includes the actor's profile, saved listing IDs, authored enquiries, buyer requirements and own independent listing summaries. The existing stable account ID survives.

The first Chromium enrollment stopped on local Auth 422, which reported disabled TOTP enrollment. The newly enabled synthetic issuer passed the actual MFA browser case, including independent AAL1 denial and AAL2 re-entry. Prior provider-link and callback tests retain their existing scope. Hosted Clerk and Google, multi-organization switching, complete erasure, and enforced enrollment for administrators remain separate. [Migration and evidence](../continuation-migrations.md)

The 57-version sealed browser candidate passed real TOTP step-up and confirmed that a session existing before suspension still receives HTTP 401 after reactivation. A new sign-in returns the same internal account ID and can download its own export. [Evidence](../continuation-evidence.md)

The first continuation Chromium matrix found that revoked sessions lost the existing suspension sign-in notice. The correction uses the verified Supabase identity to read that account's lifecycle flags for the sign-in redirect. The focused agency Chromium regression passed in 43.1 seconds on the corrected production build.

The final application snapshot repeated the actual Supabase TOTP step-up, AAL1 denial, old-session denial and stable identity checks through the owned fresh 57-migration issuer.

## Post-8 founder continuation

The security screen lists recent sessions for the verified Supabase identity, marks the current device and allows scoped revocation. The browser passed an unrelated account's revoke denial, keyboard operation, a 401 on the revoked device's next protected request and local sign-out. The first test hit a locator timeout because it included the outer region in a relative form selector. The test now resolves the selected button's own form. The new database functions preserve the existing AAL check for enrolled users.

Authorized local Supabase sessions can select an agency independently. The primary administrative seat stays on the account, accepted extra staff seats keep their separate inventory grants, and a revoked selection falls back to personal access. Browser Back, independent-session selection, assigned-only inventory denial and final-seat removal have a dedicated regression. Permanent erasure policy and hosted provider tests remain separately held.

The exact 535-input application snapshot passed 10 cases on the separate 66-migration freshly replayed issuer. It completed real TOTP setup, AAL2 re-entry and rejection of independent AAL1 privileged access. Suspension, revocation on the next protected request, the stable account identifier, export isolation and per-sign-in agency switching also passed. Worker delivery and application restart use separate fixtures. Historical provider continuity remains recorded in the earlier Phase 0B.2 checkpoint. [Current browser evidence](../post-8-evidence.md)
