"use client";

import { createContext, useContext } from "react";

type ClerkBrowserSession = {
  getToken: () => Promise<string | null>;
  signOut: () => Promise<void>;
  ready: boolean;
};

export const ClerkBrowserContext = createContext<ClerkBrowserSession | null>(null);

export function useClerkBrowserSession() {
  return useContext(ClerkBrowserContext);
}
