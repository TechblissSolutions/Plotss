"use client";

import { useEffect } from "react";
import { agencyContextMarker } from "@/lib/local-continuation";

export function AgencyContextRefresh({ renderedVersion }: { renderedVersion: string }) {
  useEffect(() => {
    function refreshIfChanged() {
      const prefix = `${agencyContextMarker}=`;
      const current = document.cookie.split("; ").find(cookie => cookie.startsWith(prefix))?.slice(prefix.length) ?? "";
      if (current !== renderedVersion) window.location.reload();
    }
    window.addEventListener("focus", refreshIfChanged);
    window.addEventListener("pageshow", refreshIfChanged);
    window.addEventListener("popstate", refreshIfChanged);
    return () => {
      window.removeEventListener("focus", refreshIfChanged);
      window.removeEventListener("pageshow", refreshIfChanged);
      window.removeEventListener("popstate", refreshIfChanged);
    };
  }, [renderedVersion]);
  return null;
}
