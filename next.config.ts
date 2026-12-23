import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];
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
      { source: "/property/:slug", destination: "/listing/:slug", permanent: true },
      { source: "/post-property", destination: "/post-listing", permanent: true },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
