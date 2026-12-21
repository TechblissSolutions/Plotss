import "server-only";

import type { User } from "@supabase/supabase-js";
import { normalizeUuid, type ProviderIdentity } from "./contract";

type VerifiedSupabaseUser = {
  data: { user: Pick<User, "id"> | null };
  error: unknown;
};

type VerifiedClerkAuth = {
  isAuthenticated: boolean;
  tokenType: string | null;
  userId: string | null;
  sessionId: string | null;
  sessionStatus: string | null;
  sessionClaims: { iss?: unknown; sub?: unknown; sid?: unknown; sts?: unknown } | null;
};

function configuredOrigin(value?: string | null, allowLoopbackHttp = false): string | null {
  if (!value || value.trim() !== value || !/^https?:\/\/[^/?#@\\\s]+\/?$/i.test(value)) return null;

  try {
    const url = new URL(value);
    if (url.protocol === "https:") return url.origin;
    if (allowLoopbackHttp && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
      return url.origin;
    }
    return null;
  } catch {
    return null;
  }
}

/** Read the verified getUser result from the cookie-bound client for this Supabase origin. */
export async function readSupabaseIdentity(
  apiUrl: string | null,
  getVerifiedUser: () => Promise<VerifiedSupabaseUser>,
): Promise<ProviderIdentity | null> {
  const origin = configuredOrigin(apiUrl, true);
  if (!origin) return null;

  const { data, error } = await getVerifiedUser();
  const subject = normalizeUuid(data.user?.id);
  return error || !subject ? null : { provider: "supabase", issuer: `${origin}/auth/v1`, subject };
}

function isOpaqueId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && !/[\s\p{Cc}]/u.test(value);
}

/** Consume Clerk's verified server auth() result after clerkMiddleware has run. */
export async function readClerkIdentity(
  config: { enabled: boolean; issuer?: string },
  readVerifiedAuth: () => Promise<VerifiedClerkAuth | null>,
): Promise<ProviderIdentity | null> {
  if (!config.enabled) return null;

  const issuer = configuredOrigin(config.issuer);
  if (!issuer) return null;

  const auth = await readVerifiedAuth();
  if (!auth || auth.isAuthenticated !== true || auth.tokenType !== "session_token" ||
      auth.sessionStatus !== "active" || !isOpaqueId(auth.userId) || !isOpaqueId(auth.sessionId)) {
    return null;
  }

  const claims = auth.sessionClaims;
  if (!claims || claims.iss !== issuer || claims.sub !== auth.userId || claims.sid !== auth.sessionId ||
      (claims.sts !== undefined && claims.sts !== "active")) {
    return null;
  }

  return { provider: "clerk", issuer, subject: auth.userId };
}
