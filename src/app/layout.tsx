import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getSeoGlobal, jsonLd, orgLd, websiteLd } from "@/lib/seo";
import { buildThemeCss, fontsHref } from "@/lib/theme/css";
import { DEFAULT_THEME } from "@/lib/theme/defaults";
import { getTheme } from "@/lib/theme/store";
import { bay04Presentation } from "@/lib/bay04-preview";
import { clerkRuntime } from "@/lib/identity/runtime";
import { PLOTSS_PRODUCTION_ORIGIN } from "@/lib/site-origin";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const g = await getSeoGlobal();
  const verification = g.siteUrl === PLOTSS_PRODUCTION_ORIGIN && !g.noindexAll && process.env.GOOGLE_SITE_VERIFICATION;
  return {
    metadataBase: new URL(g.siteUrl),
    applicationName: g.siteName,
    title: { default: g.siteName, template: g.titleTemplate },
    description: g.description,
    ...(verification ? { verification: { google: verification } } : {}),
    ...(g.noindexAll ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [theme, g] = await Promise.all([getTheme(), getSeoGlobal()]);
  const bay04 = bay04Presentation();
  const fonts = theme.typography;
  const defaults = DEFAULT_THEME.typography;
  const localFonts = bay04 && fonts.headingFont === defaults.headingFont && fonts.bodyFont === defaults.bodyFont && fonts.dataFont === defaults.dataFont;
  const fontOverrides = localFonts ? ':root{--t-font-heading:"Bay Fraunces",Georgia,serif;--t-font-body:"Bay Hanken",system-ui,sans-serif;--t-font-data:"Bay Hanken",system-ui,sans-serif}' : "";
  const clerk = clerkRuntime();
  let page = children;
  if (clerk) {
    const { PlotssAuthProvider } = await import("@/components/PlotssAuthProvider");
    page = <PlotssAuthProvider publishableKey={clerk.publishableKey}>{children}</PlotssAuthProvider>;
  }

  return (
    <html lang="en" className="antialiased" data-scroll-behavior="smooth">
      <head>
        {/* Mobile-native: notch-safe viewport + theme-color per scheme */}
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content="#f8fafc" />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0f172a" />
        <meta name="color-scheme" content="light" />
        {localFonts ? <link rel="preload" href="/tour/fraunces.woff2" as="font" type="font/woff2" crossOrigin="anonymous" /> : <>
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
          <link rel="stylesheet" href={fontsHref(theme)} />
        </>}
        <style id="site-theme" dangerouslySetInnerHTML={{ __html: buildThemeCss(theme) + fontOverrides }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd(orgLd(g)) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd(websiteLd(g)) }}
        />
      </head>
      <body className="min-h-screen flex flex-col">
        {page}
      </body>
    </html>
  );
}
