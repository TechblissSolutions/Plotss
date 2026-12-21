import { clerkMiddleware, createClerkClient } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { allowsClerkCheck, clerkCheckOrigin, clerkCheckPath, getClerkCheckConfig } from "./config.mjs";

type ClerkCheckConfig = NonNullable<ReturnType<typeof getClerkCheckConfig>>;

let verifiedInstance: Promise<boolean> | undefined;

async function matchesDevelopmentInstance({ issuer, secretKey }: ClerkCheckConfig) {
  const client = createClerkClient({ secretKey });
  const [instance, domains] = await Promise.all([client.instance.get(), client.domains.list()]);
  return instance.environmentType === "development" && domains.data.some((domain) =>
    !domain.isSatellite && domain.frontendApiUrl.replace(/\/$/, "") === issuer,
  );
}

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  if (!allowsClerkCheck(request.headers.get("host"))) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const setup = getClerkCheckConfig();
  if (!setup) return NextResponse.next();

  verifiedInstance ??= matchesDevelopmentInstance(setup).catch(() => false);
  try {
    if (await verifiedInstance) {
      // Clerk reads the verified process credentials for this single-instance harness.
      const response = await clerkMiddleware({
        signInUrl: clerkCheckPath,
        authorizedParties: [clerkCheckOrigin],
      })(request, event);
      if (request.nextUrl.pathname === `${clerkCheckPath}/session` && response?.headers.has("location")) {
        return NextResponse.json({ signedIn: false, accountLinked: false, plotssAccess: false }, {
          status: 401,
          headers: { "Cache-Control": "no-store" },
        });
      }
      return response;
    }
  } catch {
    // Keep provider errors and identifiers out of local HTTP responses and logs.
  }
  return new NextResponse("Clerk development setup could not be verified. Check the instance and restart the check.", {
    status: 503,
    headers: { "Cache-Control": "no-store" },
  });
}

export const config = { matcher: "/dev/clerk-check/:path*" };
