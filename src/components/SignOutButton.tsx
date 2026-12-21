"use client";

import { useState } from "react";
import { isSupabaseBrowserConfigured, supabaseBrowser } from "@/lib/supabase/client";
import { useHydrated } from "@/lib/use-hydrated";
import { useClerkBrowserSession } from "./PlotssAuthProvider";

export function SignOutButton() {
  const clerk = useClerkBrowserSession();
  const hydrated = useHydrated();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  async function out() {
    setPending(true);
    setFailed(false);
    try {
      if (clerk) { await clerk.signOut(); return; }
      if (isSupabaseBrowserConfigured) {
        const { error } = await supabaseBrowser().auth.signOut();
        if (error) throw error;
      } else if (!(await fetch("/api/dev-login", { method: "DELETE" })).ok) {
        throw new Error("Sign-out failed.");
      }
      // Discard the previous account's in-memory route state after clearing its session.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } catch {
      setPending(false);
      setFailed(true);
    }
  }
  return <>
    <button type="button" disabled={!hydrated || pending || Boolean(clerk && !clerk.ready)} onClick={out} className="text-stone">Sign out</button>
    {failed && <span role="alert">Could not sign out. Try again.</span>}
  </>;
}
