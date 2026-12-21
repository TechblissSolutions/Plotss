"use server";

import { clerkClient } from "@clerk/nextjs/server";
import { currentClerkSession } from "@/lib/identity/clerk-session";

export async function endClerkSession() {
  const session = await currentClerkSession();
  if (!session) return;
  const client = await clerkClient();
  await client.sessions.revokeSession(session.sessionId);
}
