import "server-only";
import { currentUser } from "@clerk/nextjs/server";
import { createServiceClient } from "@/lib/supabase/service";
import { currentClerkSession } from "./clerk-session";

export async function refreshClerkInviteContact(accountId: string) {
  const clerk = await currentClerkSession();
  if (!clerk) return;
  const user = await currentUser();
  const email = user?.primaryEmailAddress;
  if (user?.id !== clerk.identity.subject || email?.verification?.status !== "verified") return;
  const { error } = await createServiceClient().rpc("agency_remember_clerk_email", {
    account: accountId, subject: clerk.identity.subject, address: email.emailAddress,
  });
  if (error) throw new Error("Could not refresh the verified agency invitation address.");
}
