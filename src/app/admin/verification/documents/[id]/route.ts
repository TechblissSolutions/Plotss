import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { normalizeUuid } from "@/lib/identity/contract";
import { createSessionClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = normalizeUuid((await params).id);
  const session = await getSession();
  if (!id || !isSupabaseConfigured || session?.role !== "admin") return new Response(null, { status: 404, headers });
  const { data: object, error } = await (await createSessionClient()).rpc("marketplace_review_document_access", { document: id });
  if (error || typeof object !== "string") return new Response(null, { status: 404, headers });
  const { data } = await createServiceClient().storage.from("listing-docs").createSignedUrl(object, 300);
  return data?.signedUrl ? NextResponse.redirect(data.signedUrl, { headers }) : new Response(null, { status: 404, headers });
}
