import { currentClerkSession } from "@/lib/identity/clerk-session";
import { getSession } from "@/lib/session";

export async function GET() {
  const provider = await currentClerkSession();
  const account = provider ? await getSession() : null;
  return Response.json({ signedIn: Boolean(provider), linked: Boolean(account) }, {
    status: account ? 200 : 401,
    headers: { "Cache-Control": "no-store" },
  });
}
