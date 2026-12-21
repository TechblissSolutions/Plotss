import { describe, expect, it, vi } from "vitest";
import { resolveAccountLink, type AccountLink, type ProviderIdentity } from "@/lib/identity/contract";
import { readClerkIdentity, readSupabaseIdentity } from "@/lib/identity/providers";

vi.mock("server-only", () => ({}));

const accountId = "abcd0000-0000-4000-8000-000000000001";
const supabaseUrl = "http://127.0.0.1:55431";
const clerkIssuer = "https://clerk.example.test";

const supabaseIdentity = {
  provider: "supabase",
  issuer: `${supabaseUrl}/auth/v1`,
  subject: accountId,
} satisfies ProviderIdentity;

const clerkIdentity = {
  provider: "clerk",
  issuer: clerkIssuer,
  subject: "user_CaseSensitive",
} satisfies ProviderIdentity;

const verifiedClerkAuth = {
  isAuthenticated: true,
  tokenType: "session_token",
  userId: clerkIdentity.subject,
  sessionId: "sess_Synthetic",
  sessionStatus: "active",
  sessionClaims: { iss: clerkIssuer, sub: clerkIdentity.subject, sid: "sess_Synthetic" },
};

describe("Supabase identity adapter", () => {
  it("derives only the project issuer and verified Auth UUID", async () => {
    const getVerifiedUser = vi.fn(async () => ({
      data: { user: { id: accountId.toUpperCase(), user_metadata: { role: "admin" } } },
      error: null,
    }));

    await expect(readSupabaseIdentity(`${supabaseUrl}/`, getVerifiedUser)).resolves.toEqual(supabaseIdentity);
    expect(getVerifiedUser).toHaveBeenCalledOnce();
  });

  it.each([null, "http://api.example.test", `${supabaseUrl}/path`])("does not read auth for %s", async (url) => {
    const getVerifiedUser = vi.fn();
    await expect(readSupabaseIdentity(url, getVerifiedUser)).resolves.toBeNull();
    expect(getVerifiedUser).not.toHaveBeenCalled();
  });

  it.each([
    { data: { user: null }, error: null },
    { data: { user: { id: "user_opaque" } }, error: null },
    { data: { user: { id: `${accountId}\n` } }, error: null },
    { data: { user: { id: accountId } }, error: new Error("Auth rejected the request") },
  ])("denies missing or unusable verified users %#", async (result) => {
    await expect(readSupabaseIdentity(supabaseUrl, async () => result)).resolves.toBeNull();
  });
});

describe("Clerk identity adapter", () => {
  it.each([
    { enabled: false, issuer: clerkIssuer },
    { enabled: true },
    { enabled: true, issuer: "http://clerk.example.test" },
    { enabled: true, issuer: `${clerkIssuer}/different` },
    { enabled: true, issuer: `${clerkIssuer}?` },
    { enabled: true, issuer: "https://user@clerk.example.test" },
  ])("never reads Clerk auth while disabled or misconfigured %#", async (config) => {
    const readVerifiedAuth = vi.fn();
    await expect(readClerkIdentity(config, readVerifiedAuth)).resolves.toBeNull();
    expect(readVerifiedAuth).not.toHaveBeenCalled();
  });

  it("canonicalizes the configured origin and preserves the opaque subject", async () => {
    const auth = {
      ...verifiedClerkAuth,
      orgRole: "org:admin",
      sessionClaims: { ...verifiedClerkAuth.sessionClaims, role: "authenticated", email: "synthetic@example.test" },
    };

    await expect(readClerkIdentity({ enabled: true, issuer: "https://CLERK.example.test/" }, async () => auth))
      .resolves.toEqual(clerkIdentity);
  });

  it.each([
    null,
    { ...verifiedClerkAuth, isAuthenticated: false },
    { ...verifiedClerkAuth, tokenType: "oauth_token" },
    { ...verifiedClerkAuth, userId: null },
    { ...verifiedClerkAuth, sessionId: null },
    { ...verifiedClerkAuth, sessionClaims: null },
    { ...verifiedClerkAuth, sessionStatus: "pending" },
    { ...verifiedClerkAuth, sessionStatus: "revoked" },
    { ...verifiedClerkAuth, sessionClaims: { ...verifiedClerkAuth.sessionClaims, sts: "pending" } },
    { ...verifiedClerkAuth, sessionClaims: { ...verifiedClerkAuth.sessionClaims, iss: "https://other.example.test" } },
    { ...verifiedClerkAuth, sessionClaims: { ...verifiedClerkAuth.sessionClaims, iss: `${clerkIssuer}/` } },
    { ...verifiedClerkAuth, sessionClaims: { ...verifiedClerkAuth.sessionClaims, sub: "user_casesensitive" } },
    { ...verifiedClerkAuth, sessionClaims: { ...verifiedClerkAuth.sessionClaims, sid: "sess_Other" } },
    { ...verifiedClerkAuth, userId: " user_Invalid", sessionClaims: { ...verifiedClerkAuth.sessionClaims, sub: " user_Invalid" } },
  ])("denies missing or contradictory server auth %#", async (auth) => {
    await expect(readClerkIdentity({ enabled: true, issuer: clerkIssuer }, async () => auth)).resolves.toBeNull();
  });

  it("propagates unexpected SDK failures to the server caller", async () => {
    const readVerifiedAuth = vi.fn().mockRejectedValue(new Error("Provider unavailable"));
    await expect(readClerkIdentity({ enabled: true, issuer: clerkIssuer }, readVerifiedAuth))
      .rejects.toThrow("Provider unavailable");
  });
});

describe("Plotss account identity contract", () => {
  const link = { identity: clerkIdentity, accountId, active: true } satisfies AccountLink;

  it("can resolve different providers to the same existing internal UUID", () => {
    expect(resolveAccountLink(clerkIdentity, [link])).toEqual({ status: "linked", accountId });
    expect(resolveAccountLink(supabaseIdentity, [{ ...link, identity: supabaseIdentity, accountId: accountId.toUpperCase() }]))
      .toEqual({ status: "linked", accountId });
  });

  it("distinguishes an unlinked or inactive account", () => {
    expect(resolveAccountLink(clerkIdentity, [])).toEqual({ status: "unlinked" });
    expect(resolveAccountLink(clerkIdentity, [{ ...link, active: false }])).toEqual({ status: "inactive" });
  });

  it("rejects multiple rows even when they reference the same UUID", () => {
    expect(resolveAccountLink(clerkIdentity, [link, link])).toEqual({ status: "ambiguous" });
    expect(resolveAccountLink(clerkIdentity, [link, { ...link, active: false }])).toEqual({ status: "ambiguous" });
  });

  it.each([
    { ...link, identity: { ...clerkIdentity, provider: "supabase" as const } },
    { ...link, identity: { ...clerkIdentity, issuer: "https://other.example.test" } },
    { ...link, identity: { ...clerkIdentity, subject: "user_casesensitive" } },
    { ...link, accountId: clerkIdentity.subject },
  ])("rejects a mismatched identity or malformed account UUID %#", (invalidLink) => {
    expect(resolveAccountLink(clerkIdentity, [invalidLink])).toEqual({ status: "invalid" });
  });
});
