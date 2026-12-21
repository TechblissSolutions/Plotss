import { normalizeUuid } from "@/lib/identity/contract";
import { getSession } from "@/lib/session";
import { createSessionClient } from "@/lib/supabase/server";
import { COMPLAINT_EVIDENCE_TYPES } from "@/lib/complaint-evidence";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(_: Request, context: { params: Promise<{ id: string; evidenceId: string }> }) {
  const missing = () => new Response(null, { status: 404, headers });
  if (!(await getSession())?.isAdmin) return missing();
  const { id, evidenceId } = await context.params;
  if (!normalizeUuid(id) || !normalizeUuid(evidenceId)) return missing();
  const client = await createSessionClient();
  const { data } = await client.from("report_evidence")
    .select("file_path,file_type").eq("id", evidenceId).eq("report_id", id).eq("ready", true).maybeSingle();
  if (!data || !COMPLAINT_EVIDENCE_TYPES.some((type) => type === data.file_type)) return missing();
  const file = await client.storage.from("complaint-evidence").download(data.file_path);
  if (!file.data) return missing();

  return new Response(await file.data.arrayBuffer(), { headers: {
    ...headers, "Content-Type": "application/octet-stream", "Content-Disposition": 'attachment; filename="complaint-evidence"',
  } });
}
