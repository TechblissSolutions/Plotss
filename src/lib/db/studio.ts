import "server-only";
import type { createSessionClient } from "@/lib/supabase/server";
import type { StudioProjectDetail } from "@/modules/studio/workspace-contract";

export async function getStudioProject(client: Awaited<ReturnType<typeof createSessionClient>>, target: string) {
  const { data, error } = await client.rpc("studio_get_project", { target });
  return { project: data as StudioProjectDetail | null, unavailable: Boolean(error) };
}
