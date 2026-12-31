import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicSupabaseConfig } from "@/lib/supabase/public-config";
import type { NextFetchEvent } from "next/server";
import { clerkRuntime } from "@/lib/identity/runtime";
import { visualReviewAllows, visualReviewOrigin, visualReviewRequested } from "@/lib/visual-review";

// Applies the admin-managed redirect table. Runs before routing; the table is cached in memory for 60s.
type Redirect = { from_path: string; to_path: string; status_code: number };
let cache: { at: number; map: Map<string, Redirect> } | null = null;

async function loadRedirects(): Promise<Map<string, Redirect>> {
  if (cache && Date.now() - cache.at < 60_000) return cache.map;
  const map = new Map<string, Redirect>();
  if (publicSupabaseConfig) {
    const { url, key } = publicSupabaseConfig;
    try {
      const res = await fetch(`${url}/rest/v1/redirects?select=from_path,to_path,status_code`, {
        headers: { apikey: key }, signal: AbortSignal.timeout(1500),
      });
      if (res.ok) for (const r of (await res.json()) as Redirect[]) map.set(r.from_path, r);
    } catch { /* table missing or network hiccup: no redirects this minute */ }
  }
  cache = { at: Date.now(), map };
  return map;
}

const legacyExcluded = /^\/(?:api|admin|listings\/)/;
let clerkInstanceVerified: Promise<boolean> | undefined;

export async function proxy(req: NextRequest, event?: NextFetchEvent) {
  if (visualReviewRequested()) {
    const headers = { "X-Robots-Tag": "noindex, nofollow, noarchive", "Cache-Control": "private, no-store" };
    if (!visualReviewAllows(req.method, req.headers.get("host"), req.nextUrl.pathname)) {
      return new NextResponse(null, { status: 404, headers });
    }
    if (req.nextUrl.pathname === "/post-listing" || req.nextUrl.pathname === "/report") {
      const path = req.nextUrl.pathname === "/post-listing" ? "/review/owner" : "/review/admin";
      return NextResponse.redirect(new URL(path, visualReviewOrigin()!), { headers });
    }
    return NextResponse.next({ headers });
  }
  const clerk = clerkRuntime();
  if (clerk && req.headers.get("host") !== new URL(clerk.origin).host) {
    return new NextResponse(null, { status: 404 });
  }
  const pathname = req.nextUrl.pathname;
  if (!clerk && (pathname === "/auth/account" || pathname === "/api/auth/session")) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  if (!clerk && legacyExcluded.test(pathname)) return NextResponse.next();
  // Check admin-managed redirect table first
  const hit = legacyExcluded.test(pathname) ? undefined : (await loadRedirects()).get(pathname);
  if (hit) {
    const target = hit.to_path.startsWith("http") ? new URL(hit.to_path) : new URL(hit.to_path, req.url);
    return NextResponse.redirect(target, hit.status_code === 302 ? 302 : 301);
  }

  if (clerk) {
    if (!event) throw new Error("Clerk requires the Next.js proxy event.");
    const { clerkMiddleware, createClerkClient } = await import("@clerk/nextjs/server");
    clerkInstanceVerified ??= (async () => {
      const client = createClerkClient({ secretKey: clerk.secretKey });
      const [instance, domains] = await Promise.all([client.instance.get(), client.domains.list()]);
      return instance.environmentType === "development" && domains.data.some((domain) =>
        !domain.isSatellite && domain.frontendApiUrl.replace(/\/$/, "") === clerk.issuer);
    })().catch(() => false);
    if (!(await clerkInstanceVerified)) return new NextResponse("Clerk development instance could not be verified.", { status: 503 });
    const response = await clerkMiddleware({ signInUrl: "/login", authorizedParties: [clerk.origin] })(req, event);
    if (pathname === "/api/auth/session" && response?.headers.has("location")) {
      return NextResponse.json({ signedIn: false, linked: false }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    return response ?? NextResponse.next();
  }

  // Refresh Supabase session cookie so SSR pages always see a valid session
  if (publicSupabaseConfig) {
    let response = NextResponse.next({ request: req });
    const supabase = createServerClient(publicSupabaseConfig.url, publicSupabaseConfig.key, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list, headers) => {
          for (const { name, value } of list) req.cookies.set(name, value);
          const changes = response.cookies.getAll();
          const next = NextResponse.next({ request: req });
          for (const cookie of changes) next.cookies.set(cookie);
          for (const { name, value, options } of list) next.cookies.set(name, value, options);
          for (const name of ["Cache-Control", "Expires", "Pragma"]) {
            const value = response.headers.get(name);
            if (value) next.headers.set(name, value);
          }
          for (const [name, value] of Object.entries(headers ?? {})) next.headers.set(name, value);
          response = next;
        },
      },
    });
    await supabase.auth.getUser();
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*", "/review/:path*", "/tour/:path*", "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico|css|js|txt|xml)$).*)"],
};
