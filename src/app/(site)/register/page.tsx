import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthModal } from "@/components/AuthModal";
import { dashboardPath, getSession } from "@/lib/session";
import { adminHome } from "@/lib/bay04-preview";
import { visualReviewOrigin } from "@/lib/visual-review";

export const metadata: Metadata = { title: "Create your free account", description: "Join PLOTSS free to buy or sell land in Ghaziabad, Noida and New Delhi.", robots: { index: false, follow: true } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const visual = Boolean(visualReviewOrigin());
  const s = await getSession();
  if (s) redirect(s.isAdmin ? adminHome() : dashboardPath(s.role));
  return (
    <main className="flex min-h-[70svh] items-start justify-center bg-ivory px-3 py-7 sm:px-6 sm:py-12">
      <div className="relative z-10 w-full">
        {visual && <p className="mb-3 text-center text-sm text-stone">Registration is disabled in visual review.</p>}
        <div inert={visual}><AuthModal inline="register" /></div>
      </div>
    </main>
  );
}
