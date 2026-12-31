import { getSession } from "@/lib/session";
import { normalizeUuid } from "@/lib/identity/contract";
import { createSessionClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = normalizeUuid((await params).id);
  const session = await getSession();
  if (!id || !isSupabaseConfigured || session?.role !== "admin") return new Response(null, { status: 404, headers });
  const { data: object, error } = await (await createSessionClient()).rpc("marketplace_review_document_access", { document: id });
  if (error || typeof object !== "string") return new Response(null, { status: 404, headers });
  const { data } = await createServiceClient().storage.from("listing-docs").download(object);
  if (!data) return new Response(null, { status: 404, headers });
  return new Response(data.stream(), { headers: {
    ...headers, "Content-Type": "application/octet-stream", "Content-Disposition": 'attachment; filename="listing-document"',
  } });
}
