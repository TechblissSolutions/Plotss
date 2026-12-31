import { NextRequest, NextResponse } from "next/server";
import { createLegacySessionClient } from "@/lib/supabase/server";
import { clerkRuntime } from "@/lib/identity/runtime";
import { dashboardPath, getSession } from "@/lib/session";
import { verifiedCallbackDestination } from "@/lib/identity/callback";

function redirectPrivate(path: string) {
  return new NextResponse(null, { status: 303, headers: {
    Location: path,
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
  } });
}

/**
 * Supabase email-confirmation / OAuth callback.
 * After a user confirms their email or completes OAuth, Supabase redirects here with a `code` param.
 * If the user has already completed onboarding, send them to their dashboard.
 * Otherwise, send them to /onboarding.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const next = verifiedCallbackDestination(searchParams.get("next"), code !== "already-set");

  if (code) {
    const supabase = await createLegacySessionClient();
    // "already-set" sentinel: session was set client-side by /auth/confirm (implicit flow).
    // Skip code exchange and just read the existing session.
    const { data: { session }, error } = code === "already-set"
      ? await supabase.auth.getSession()
      : await supabase.auth.exchangeCodeForSession(code);
    if (!error && session) {
      if (clerkRuntime()) return redirectPrivate("/auth/account");
      if (next) return redirectPrivate(next);

      // Default: send to onboarding or dashboard based on whether the user has onboarded.
      const account = await getSession();
      const dest = account?.isOnboarded ? dashboardPath(account.role) : "/onboarding";
      return redirectPrivate(dest);
    }
  }

  // If code exchange fails, send to login with an error hint
  return redirectPrivate("/login?error=confirmation_failed");
}
