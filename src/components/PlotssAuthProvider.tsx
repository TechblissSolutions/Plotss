"use client";

import { ClerkProvider, useAuth, useClerk } from "@clerk/nextjs";
import { createContext, useContext, type ReactNode } from "react";
import { endClerkSession } from "@/app/(site)/auth/account/sign-out";

type ClerkBrowserSession = {
  getToken: () => Promise<string | null>;
  signOut: () => Promise<void>;
  ready: boolean;
};

const ClerkBrowserContext = createContext<ClerkBrowserSession | null>(null);

export function useClerkBrowserSession() {
  return useContext(ClerkBrowserContext);
}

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

export function PlotssAuthProvider({ publishableKey, children }: { publishableKey?: string; children: ReactNode }) {
  if (!publishableKey) return children;
  return <ClerkProvider publishableKey={publishableKey} signInUrl="/login" signUpUrl="/register"
    signInFallbackRedirectUrl="/auth/account" signUpFallbackRedirectUrl="/auth/account">
    <ClerkBrowserSessionProvider>{children}</ClerkBrowserSessionProvider>
  </ClerkProvider>;
}
