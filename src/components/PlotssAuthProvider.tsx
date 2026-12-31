"use client";

import { ClerkProvider, useAuth, useClerk } from "@clerk/nextjs";
import type { ReactNode } from "react";
import { endClerkSession } from "@/app/(site)/auth/account/sign-out";
import { ClerkBrowserContext } from "./ClerkBrowserSession";

function ClerkBrowserSessionProvider({ children }: { children: ReactNode }) {
  const { getToken, isLoaded } = useAuth();
  const { signOut } = useClerk();
  async function logout() {
    let revoked = false;
    try {
      await endClerkSession();
      revoked = true;
    } finally {
      try { await signOut({ redirectUrl: "/" }); }
      catch (error) { if (!revoked) throw error; }
    }
    window.location.replace("/");
  }
  return <ClerkBrowserContext.Provider value={{ getToken, signOut: logout, ready: isLoaded }}>
    {children}
  </ClerkBrowserContext.Provider>;
}

export function PlotssAuthProvider({ publishableKey, children }: { publishableKey: string; children: ReactNode }) {
  return <ClerkProvider publishableKey={publishableKey} signInUrl="/login" signUpUrl="/register"
    signInFallbackRedirectUrl="/auth/account" signUpFallbackRedirectUrl="/auth/account">
    <ClerkBrowserSessionProvider>{children}</ClerkBrowserSessionProvider>
  </ClerkProvider>;
}
