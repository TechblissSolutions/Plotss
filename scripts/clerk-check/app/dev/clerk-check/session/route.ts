import { getClerkCheckConfig } from "../../../../config.mjs";
import { devCheckAllowed, getDevClerkIdentity } from "../../../../session";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  if (!await devCheckAllowed()) return new Response(null, { status: 404, headers });

  const config = getClerkCheckConfig();
  try {
    const identity = config ? await getDevClerkIdentity(config.issuer) : null;
    if (identity) {
      return Response.json({ signedIn: true, accountLinked: false, plotssAccess: false }, { headers });
    }
    return Response.json({ signedIn: false, accountLinked: false, plotssAccess: false }, { status: 401, headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
