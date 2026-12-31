import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthModal } from "@/components/AuthModal";
import { dashboardPath, getSession } from "@/lib/session";
import { adminHome } from "@/lib/bay04-preview";

export const metadata: Metadata = { title: "Sign in", description: "Sign in to PLOTSS to unlock owner contacts, save listings and manage your land.", robots: { index: false, follow: true } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const s = await getSession();
  if (s) redirect(s.isAdmin ? adminHome() : dashboardPath(s.role));
  return (
    <main className="flex min-h-[70svh] items-start justify-center bg-ivory px-3 py-7 sm:px-6 sm:py-12">
      <div className="relative z-10 w-full">
        <AuthModal inline="login" />
      </div>
    </main>
  );
}
