import "server-only";
import { cache } from "react";
import { createSessionClient } from "@/lib/supabase/server";

export type AgencyMember = { id: string; name: string | null; role: 'owner' | 'staff'; inventory: boolean; status: string };
export type AgencyInvitation = {
  id: string; agency_name?: string; inviter_name?: string | null; recipient_name?: string | null;
  inventory: boolean; status: string; expires_at: string;
};
export type AgencyWorkspace = {
  membership: { id: string; name: string; owner: boolean; inventory: boolean; status: string } | null;
  team: AgencyMember[]; invites: AgencyInvitation[]; sent: AgencyInvitation[];
};

export type AgencyContext = {
  supported: boolean;
  active: { id: string; owner: boolean; inventory: boolean } | null;
  choices: { id: string; name: string }[];
};

export const getAgencyContext = cache(async (): Promise<AgencyContext | null> => {
  const { data, error } = await (await createSessionClient()).rpc("agency_session_context");
  if (error) throw new Error("Could not load your agency context.");
  return data as AgencyContext | null;
});

export async function getAgencyWorkspace(): Promise<AgencyWorkspace> {
  const client = await createSessionClient();
  const { data, error } = await client.rpc("agency_workspace");
  if (error) throw new Error("Could not load your agency workspace.");
  return data as AgencyWorkspace;
}
