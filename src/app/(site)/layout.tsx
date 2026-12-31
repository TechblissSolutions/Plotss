import { AuthModal } from "@/components/AuthModal";
import { ExitIntent } from "@/components/ExitIntent";
import { getContent } from "@/lib/content/store";
import { getSession } from "@/lib/session";
import { getSiteData } from "@/lib/site-data";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { AppShell } from "@/ui/AppProvider";
import { ContentProvider } from "@/ui/content";
import { DataProvider } from "@/ui/data/DataProvider";
import { bay04Presentation } from "@/lib/bay04-preview";
import { visualReviewOrigin } from "@/lib/visual-review";
import Link from "next/link";
import "@/ui/bay04/bay04.css";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const visualReview = Boolean(visualReviewOrigin());
  const [session, data, content] = await Promise.all([getSession(), getSiteData(), getContent()]);
  return (
    <ContentProvider value={content}>
      <DataProvider value={data}>
        <AppShell key={session?.id ?? "guest"} session={session} bay04={bay04Presentation()} visualReview={visualReview}>
          {visualReview && <p className="bg-sand px-4 py-2 text-center text-sm text-graphite">
            Visual review · Illustrative listings and workspaces. <Link className="underline" href="/review">Browse workspaces</Link>
          </p>}
          {!visualReview && !isSupabaseConfigured && process.env.NODE_ENV === "production" && (
            <p className="bg-sand px-4 py-2 text-center text-sm text-graphite">Preview only. Listing and broker examples are sample data.</p>
          )}
          {children}
          {!visualReview && <><AuthModal /><ExitIntent /></>}
        </AppShell>
      </DataProvider>
    </ContentProvider>
  );
}
