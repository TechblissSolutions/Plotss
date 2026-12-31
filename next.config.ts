import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];
if (process.env.VERCEL_ENV === "preview" || process.env.PLOTSS_NOINDEX === "1") {
  securityHeaders.push({ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" });
}
if (process.env.PLOTSS_PHASE6_LOCAL === "1" && process.env.PLOTSS_LOCAL_CSP_REPORT_ONLY === "1" &&
    process.env.NEXT_PUBLIC_SITE_URL === "http://127.0.0.1:43237") {
  securityHeaders.push({ key: "Content-Security-Policy-Report-Only", value: [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'self'",
    "script-src 'self'", "style-src 'self' 'unsafe-inline'", "font-src 'self'",
    "img-src 'self' data: blob:", "connect-src 'self' http://127.0.0.1:56031", "worker-src 'self' blob:",
  ].join("; ") });
}
const localBuildPhase = process.env.PLOTSS_LOCAL_DB_PHASE === 'phase3' ? 'phase3'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase2' ? 'phase2'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase1c' ? 'phase1c'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase1b' ? 'phase1b'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase1b-baseline' ? 'phase1b-baseline'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase1a' ? 'phase1a'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase0e' ? 'phase0e'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase0d' ? 'phase0d'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase0c' ? 'phase0c'
  : process.env.PLOTSS_LOCAL_DB_PHASE === 'phase0b2' ? 'phase0b2' : 'phase0a';
const localWebOutput = process.env.PLOTSS_LOCAL_BROWSER_BUILD === '1' ? 'web-build'
  : process.env.PLOTSS_LOCAL_WEB_DEV === '1' ? process.env.PLOTSS_CLERK_LOCAL_TURBOPACK === '1' ? 'web-clerk-dev' : 'web-dev' : null;

const nextConfig: NextConfig = {
  ...(localWebOutput && {
    distDir: `.supabase-local/${localBuildPhase}/${localWebOutput}`,
    typescript: { tsconfigPath: `.supabase-local/${localBuildPhase}/${localWebOutput}-tsconfig.json` },
  }),
  poweredByHeader: false,
  outputFileTracingIncludes: { '/tour/\\[asset\\]': ['./src/ui/bay04/reference/**/*'] },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
  async redirects() {
    return [
      { source: "/listings", destination: "/search", permanent: true },
      { source: "/listings/industrial-plots", destination: "/search?category=Industrial&landOnly=1&filtered=1", permanent: true },
      { source: "/listings/warehouse-land", destination: "/category/warehousing", permanent: true },
      { source: "/privacy-policy", destination: "/privacy", permanent: true },
      { source: "/property/:slug", destination: "/listing/:slug", permanent: true },
      { source: "/post-property", destination: "/post-listing", permanent: true },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
