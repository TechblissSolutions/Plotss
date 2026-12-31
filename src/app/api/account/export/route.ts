import { getSession } from "@/lib/session";
import { createSessionClient, isSupabaseConfigured } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!isSupabaseConfigured || !(await getSession(false))) {
    return Response.json({ error: "Sign in to download your account data." }, { status: 401, headers });
  }
  const { data, error } = await (await createSessionClient()).rpc("plotss_export_own_account");
  if (error) return Response.json({ error: "Export is temporarily unavailable." }, { status: 503, headers });
  if (!data) return Response.json({ error: "Verify your account security before downloading." }, { status: 403, headers });
  return Response.json(data, { headers: { ...headers, "Content-Disposition": 'attachment; filename="plotss-account.json"' } });
}
