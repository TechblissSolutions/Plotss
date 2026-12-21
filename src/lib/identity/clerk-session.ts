import "server-only";
import { auth } from "@clerk/nextjs/server";
import { cache } from "react";
import { readClerkIdentity } from "./providers";
import { clerkRuntime } from "./runtime";

export const currentClerkSession = cache(async () => {
  const config = clerkRuntime();
  if (!config) return null;
  const verified = await auth({ acceptsToken: "session_token", treatPendingAsSignedOut: true });
  const identity = await readClerkIdentity({ enabled: true, issuer: config.issuer }, async () => verified);
  return identity && verified.sessionId ? { identity, sessionId: verified.sessionId, getToken: verified.getToken } : null;
});
