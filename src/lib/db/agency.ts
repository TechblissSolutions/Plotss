import "server-only";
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

export async function getAgencyWorkspace(): Promise<AgencyWorkspace> {
  const client = await createSessionClient();
  const { data, error } = await client.rpc("agency_workspace");
  if (error) throw new Error("Could not load your agency workspace.");
  return data as AgencyWorkspace;
}
