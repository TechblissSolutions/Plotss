"use client";

import { useRouter } from "next/navigation";
import { isSupabaseBrowserConfigured, supabaseBrowser } from "@/lib/supabase/client";
import { useClerkBrowserSession } from "./PlotssAuthProvider";

export function SignOutButton() {
  const router = useRouter();
  const clerk = useClerkBrowserSession();
  async function out() {
    if (clerk) return clerk.signOut();
    if (isSupabaseBrowserConfigured) await supabaseBrowser().auth.signOut();
    else await fetch("/api/dev-login", { method: "DELETE" });
    router.push("/");
    router.refresh();
  }
  return <button disabled={clerk ? !clerk.ready : false} onClick={out} className="text-stone">Sign out</button>;
}
